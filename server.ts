import express from 'express';
import http from 'http';
import path from 'path';
import { randomBytes } from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createCustomMatchState, emptyInput, stepMatch, WINS_NEEDED } from './src/game/engine.ts';
import { FIGHTER_ROSTER } from './src/game/roster.ts';
import { isValidSkinId } from './src/game/skins.ts';
import type {
  ClientMessage,
  FighterId,
  InputState,
  MatchEvent,
  MatchState,
  RoomPlayerInfo,
  RoomSnapshot,
  ServerMessage,
  SkinId,
} from './src/game/types.ts';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from './src/shared/roomLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_FIGHTERS = new Set<string>(FIGHTER_ROSTER.map((f) => f.id));

interface InputEdges {
  jump: boolean;
  dash: boolean;
  attack: boolean;
  skill1: boolean;
  skill2: boolean;
  ult: boolean;
}

const emptyEdges = (): InputEdges => ({
  jump: false,
  dash: false,
  attack: false,
  skill1: false,
  skill2: false,
  ult: false,
});

interface ConnectedPlayer {
  ws: WebSocket | null;
  slot: number;
  team: 0 | 1;
  seat: number;
  name: string;
  fighterId: FighterId;
  skinId: SkinId;
  ready: boolean;
  input: InputState;
  pendingEdges: InputEdges;
  /** Secret stored by the client so it can reclaim this exact slot after a refresh / 4G drop. */
  token: string;
  disconnectedAt: number | null;
}

interface GameRoom {
  code: string;
  status: 'waiting' | 'selecting' | 'playing' | 'finished';
  hostSlot: number;
  teamSize: 1 | 2;
  customMode: boolean;
  hpMultiplier: number;
  stageTheme: 'sunset' | 'neon' | 'pasture' | 'karaoke' | 'wc' | 'traffic';
  pickTimer: number;
  pickTickAccum: number;
  players: (ConnectedPlayer | null)[];
  match: MatchState | null;
  pendingEvents: MatchEvent[];
  rematchVotes: Set<number>;
  lastActivity: number;
  broadcastCounter: number;
}

const rooms = new Map<string, GameRoom>();
const socketRoomMap = new Map<WebSocket, { room: GameRoom; slot: number }>();

const RECONNECT_GRACE_MS = 30_000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS || 500);
const WS_MAX_PAYLOAD_BYTES = 8 * 1024;
const TICK_HZ = 60;
const TICK_DT = 1 / TICK_HZ;

const newSessionToken = (): string => randomBytes(18).toString('base64url');
const isConnected = (p: ConnectedPlayer | null | undefined): boolean =>
  Boolean(p && p.ws && p.ws.readyState === WebSocket.OPEN);

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function slimFighter(f: MatchState['fighters'][0]) {
  // Sparse wire object: omits prevInput & all zero/false/'none' defaults (client hydrates them)!
  const out: Record<string, unknown> = {
    slot: f.slot,
    fighterId: f.fighterId,
    x: Math.round(f.x),
    y: Math.round(f.y),
    facing: f.facing,
    hp: Math.round(f.hp),
    maxHp: f.maxHp,
    energy: Math.round(f.energy),
  };
  if (f.skinId && f.skinId !== 'default') out.skinId = f.skinId;
  if (f.team !== undefined) out.team = f.team;
  if (Math.abs(f.vx) >= 1) out.vx = Math.round(f.vx);
  if (Math.abs(f.vy) >= 1) out.vy = Math.round(f.vy);
  if (!f.grounded) out.grounded = false;
  if (f.maxEnergy !== 100) out.maxEnergy = f.maxEnergy;
  if (f.action !== 'idle') out.action = f.action;
  if (f.actionTimer > 0) out.actionTimer = r2(f.actionTimer);
  if (f.actionDuration > 0) out.actionDuration = r2(f.actionDuration);
  if (f.comboStep > 0) out.comboStep = f.comboStep;
  if (f.comboCount > 0) out.comboCount = f.comboCount;
  if (f.cdSkill1 > 0) out.cdSkill1 = r2(f.cdSkill1);
  if (f.cdSkill2 > 0) out.cdSkill2 = r2(f.cdSkill2);
  if (f.cdDash > 0) out.cdDash = r2(f.cdDash);
  if (f.hitFlashTimer > 0) out.hitFlashTimer = r2(f.hitFlashTimer);
  if (f.armorTimer > 0) out.armorTimer = r2(f.armorTimer);
  if (f.reflectTimer > 0) out.reflectTimer = r2(f.reflectTimer);
  if (f.speedBuffTimer > 0) out.speedBuffTimer = r2(f.speedBuffTimer);
  if (f.slowTimer > 0) out.slowTimer = r2(f.slowTimer);
  if (f.confuseTimer > 0) out.confuseTimer = r2(f.confuseTimer);
  if ((f.hypnotizeTimer ?? 0) > 0) out.hypnotizeTimer = r2(f.hypnotizeTimer ?? 0);
  if (f.specialForm !== 'none') out.specialForm = f.specialForm;
  if (f.formTimer > 0) out.formTimer = r2(f.formTimer);
  if (f.walkCycle > 0.05) out.walkCycle = r1(f.walkCycle);
  if (Math.abs(f.squashX - 1) > 0.02) out.squashX = r2(f.squashX);
  if (Math.abs(f.squashY - 1) > 0.02) out.squashY = r2(f.squashY);
  if (f.doubleJumpUsed) out.doubleJumpUsed = true;
  if ((f.flipTimer ?? 0) > 0) out.flipTimer = r2(f.flipTimer ?? 0);
  return out;
}

function slimMatchState(state: MatchState): MatchState {
  // Sparse wire snapshot: omits zero/empty fields so 1v1 stays well under 1KB TCP MTU!
  const out: Record<string, unknown> = {
    tick: state.tick,
    round: state.round,
    wins: state.wins,
    phase: state.phase,
    roundTimer: r1(state.roundTimer),
    damageDealt: state.damageDealt,
    maxCombo: state.maxCombo,
    fighters: state.fighters.map(slimFighter),
  };
  if (state.phaseTimer > 0) out.phaseTimer = r2(state.phaseTimer);
  if (state.hitstopTimer > 0) out.hitstopTimer = r2(state.hitstopTimer);
  if (state.shakeTrauma > 0.01) out.shakeTrauma = r2(state.shakeTrauma);
  if (state.ultFlashTimer > 0) {
    out.ultFlashTimer = r2(state.ultFlashTimer);
    out.ultFlashColor = state.ultFlashColor;
    out.ultBannerText = state.ultBannerText;
    out.ultBannerSlot = state.ultBannerSlot;
  }
  if ((state.ultIntroTimer ?? 0) > 0) {
    out.ultIntroTimer = r2(state.ultIntroTimer ?? 0);
    out.ultIntroMax = state.ultIntroMax;
    out.ultIntroSlot = state.ultIntroSlot;
  }
  if (state.winnerSlot !== null) out.winnerSlot = state.winnerSlot;
  if (state.roundWinnerSlot !== null) out.roundWinnerSlot = state.roundWinnerSlot;
  if (state.stageTheme) out.stageTheme = state.stageTheme;
  if (state.items && state.items.length > 0) {
    out.items = state.items.map((it) => ({
      id: it.id,
      kind: it.kind,
      x: Math.round(it.x),
      y: Math.round(it.y),
      vy: Math.round(it.vy),
      ttl: r1(it.ttl),
    }));
  }
  if (state.hazard) {
    out.hazard = {
      ...state.hazard,
      x: Math.round(state.hazard.x),
      y: Math.round(state.hazard.y),
      warnTimer: r2(state.hazard.warnTimer),
      ttl: r2(state.hazard.ttl),
      hitSlots: [],
    };
  }
  if ((state.crowdExcitement ?? 0) > 0.05) out.crowdExcitement = r2(state.crowdExcitement ?? 0);
  if ((state.lastHitZoomTimer ?? 0) > 0) {
    out.lastHitZoomTimer = r2(state.lastHitZoomTimer ?? 0);
    if (state.lastHitFocusX !== undefined) out.lastHitFocusX = Math.round(state.lastHitFocusX);
  }
  if (state.callouts.length > 0) {
    out.callouts = state.callouts.map((c) => ({
      ...c,
      x: Math.round(c.x),
      y: Math.round(c.y),
      ttl: r2(c.ttl),
    }));
  }
  if (state.projectiles.length > 0) {
    out.projectiles = state.projectiles.map((p) => ({
      ...p,
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      ttl: r2(p.ttl),
      hitSlots: [],
    }));
  }
  return out as unknown as MatchState;
}

function sendMsg(ws: WebSocket | null | undefined, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function toRoomSnapshot(room: GameRoom): RoomSnapshot {
  const mapPlayer = (p: ConnectedPlayer | null): RoomPlayerInfo | null => {
    if (!p) return null;
    return {
      slot: p.slot,
      team: p.team,
      seat: p.seat,
      name: p.name,
      fighterId: p.fighterId,
      skinId: p.skinId,
      ready: p.ready,
      connected: Boolean(p.ws && p.ws.readyState === WebSocket.OPEN),
    };
  };
  return {
    code: room.code,
    status: room.status,
    hostSlot: room.hostSlot,
    teamSize: room.teamSize,
    maxPlayers: room.players.length,
    customMode: room.customMode,
    hpMultiplier: room.hpMultiplier,
    stageTheme: room.stageTheme,
    pickTimer: Math.max(0, Math.ceil(room.pickTimer)),
    players: room.players.map(mapPlayer),
  };
}

function broadcastRoomUpdate(room: GameRoom): void {
  const snapshot = toRoomSnapshot(room);
  for (const p of room.players) {
    if (p) sendMsg(p.ws, { type: 'room_update', room: snapshot });
  }
}

function sanitizeName(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeInput(raw: unknown): InputState {
  if (!raw || typeof raw !== 'object') return emptyInput();
  const r = raw as Record<string, unknown>;
  return {
    left: Boolean(r.left),
    right: Boolean(r.right),
    jump: Boolean(r.jump),
    block: Boolean(r.block),
    dash: Boolean(r.dash),
    attack: Boolean(r.attack),
    skill1: Boolean(r.skill1),
    skill2: Boolean(r.skill2),
    ult: Boolean(r.ult),
  };
}

function promoteHost(room: GameRoom): void {
  const current = room.players[room.hostSlot];
  if (isConnected(current)) return;
  const next = room.players.find((p) => isConnected(p));
  if (next) room.hostSlot = next.slot;
}

function removePlayerFromRoom(room: GameRoom, slot: number): void {
  const player = room.players[slot];
  if (!player) return;
  if (player.ws) socketRoomMap.delete(player.ws);
  room.players[slot] = null;
  player.ws = null;

  const remaining = room.players.filter((p): p is ConnectedPlayer => p !== null);
  if (remaining.length === 0) {
    rooms.delete(room.code);
    return;
  }

  if (room.hostSlot === slot) room.hostSlot = remaining[0].slot;
  promoteHost(room);
  room.lastActivity = Date.now();

  // Resilient 5v5 mid-match disconnect: keep the match running as long as both teams still have players!
  if (room.customMode && room.status === 'playing' && room.match && hasBothTeams(room)) {
    const departedFighter = room.match.fighters.find((f) => f.slot === slot);
    if (departedFighter) {
      departedFighter.hp = 0;
      departedFighter.action = 'ko';
      departedFighter.specialForm = 'none';
      departedFighter.vx = 0;
      departedFighter.vy = 0;
      departedFighter.armorTimer = 0;
      departedFighter.reflectTimer = 0;

      const departedTeam: 0 | 1 = (departedFighter.team ?? (departedFighter.slot % 2 === 0 ? 0 : 1)) as 0 | 1;
      const oppTeam: 0 | 1 = departedTeam === 0 ? 1 : 0;
      const anyLivingOnDepartedTeam = room.match.fighters.some(
        (f) => (f.team ?? (f.slot % 2 === 0 ? 0 : 1)) === departedTeam && f.action !== 'ko' && f.hp > 0
      );
      if (room.match.phase === 'fighting' && !anyLivingOnDepartedTeam) {
        room.match.wins[oppTeam] += 1;
        room.match.roundWinnerSlot = oppTeam;
        for (const f of room.match.fighters) {
          if ((f.team ?? (f.slot % 2 === 0 ? 0 : 1)) === oppTeam && f.action !== 'ko') {
            f.action = 'victory';
          }
        }
        room.match.phase = 'round_end';
        room.match.phaseTimer = room.match.wins[oppTeam] >= WINS_NEEDED ? 1.4 : 1.8;
      }
    }

    const slim = slimMatchState(room.match);
    for (const p of remaining) {
      sendMsg(p.ws, {
        type: 'room_notice',
        tone: 'warn',
        message: `${player.name} đã rời trận.`,
      });
      sendMsg(p.ws, { type: 'match_state', state: slim, events: [] });
    }
    broadcastRoomUpdate(room);
    return;
  }

  room.match = null;
  room.pendingEvents = [];
  room.rematchVotes.clear();
  if (room.status === 'waiting') {
    room.status = 'waiting';
  } else if (!hasBothTeams(room) || (!room.customMode && remaining.length < room.teamSize * 2)) {
    room.status = 'waiting';
  } else {
    room.status = 'selecting';
  }
  if (room.status === 'selecting') {
    room.pickTimer = 30;
    room.pickTickAccum = 0;
  }
  for (const p of remaining) {
    p.ready = false;
    p.input = emptyInput();
    p.pendingEdges = emptyEdges();
  }

  for (const p of remaining) {
    sendMsg(p.ws, {
      type: 'opponent_disconnected',
      message: `${player.name} đã rời phòng. Chờ người khác vào đủ để chiến tiếp nhé!`,
    });
  }
  broadcastRoomUpdate(room);
}

/** Explicit leave / switching rooms: remove immediately. */
function leaveCurrentRoom(ws: WebSocket): void {
  const entry = socketRoomMap.get(ws);
  if (!entry) return;
  socketRoomMap.delete(ws);
  const { room, slot } = entry;
  if (room.players[slot]?.ws !== ws) return;
  removePlayerFromRoom(room, slot);
}

/**
 * Unexpected socket close: park the slot for RECONNECT_GRACE_MS instead of
 * nuking the whole match for everyone. A refresh / mobile network handoff can
 * now resume with the same session token, including mid-battle.
 */
function handleSocketClosed(ws: WebSocket): void {
  const entry = socketRoomMap.get(ws);
  if (!entry) return;
  socketRoomMap.delete(ws);
  const { room, slot } = entry;
  const player = room.players[slot];
  if (!player || player.ws !== ws) return;

  player.ws = null;
  player.disconnectedAt = Date.now();
  player.input = emptyInput();
  player.pendingEdges = emptyEdges();
  promoteHost(room);

  for (const p of room.players) {
    if (!p?.ws || p.ws.readyState !== WebSocket.OPEN) continue;
    sendMsg(p.ws, {
      type: 'room_notice',
      tone: 'warn',
      message: `${player.name} đang mất kết nối – đang chờ kết nối lại (tối đa ${RECONNECT_GRACE_MS / 1000} giây)…`,
    });
  }
  broadcastRoomUpdate(room);
}

function sweepDisconnectedPlayers(now: number): void {
  for (const room of Array.from(rooms.values())) {
    if (!rooms.has(room.code)) continue;
    for (let slot = 0; slot < room.players.length; slot++) {
      const p = room.players[slot];
      if (p && p.ws === null && p.disconnectedAt !== null && now - p.disconnectedAt >= RECONNECT_GRACE_MS) {
        removePlayerFromRoom(room, slot);
        if (!rooms.has(room.code)) break;
      }
    }
  }
}

function disposeRoom(room: GameRoom, message: string): void {
  for (const p of room.players) {
    if (!p?.ws) continue;
    sendMsg(p.ws, { type: 'room_error', message });
    socketRoomMap.delete(p.ws);
    try {
      p.ws.close(4001, 'room_expired');
    } catch {
      // ignore close races
    }
  }
  rooms.delete(room.code);
}

function hasBothTeams(room: GameRoom): boolean {
  let hasBlue = false;
  let hasRed = false;
  for (const p of room.players) {
    if (!p) continue;
    if (p.team === 0) hasBlue = true;
    else hasRed = true;
  }
  return hasBlue && hasRed;
}

function startRoomMatch(room: GameRoom): void {
  const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
  if (!hasBothTeams(room)) return;
  if (!room.customMode && active.length < room.teamSize * 2) return;
  for (const p of active) {
    p.input = emptyInput();
    p.pendingEdges = emptyEdges();
  }
  const entries = active.map((p) => ({
    slot: p.slot,
    fighterId: p.fighterId,
    team: p.team,
    skinId: p.skinId,
  }));
  room.match = createCustomMatchState(entries, room.hpMultiplier);
  for (const f of room.match.fighters) {
    const p = room.players[f.slot];
    if (p) f.skinId = p.skinId;
  }
  room.match.stageTheme = room.stageTheme;
  room.pendingEvents = [];
  room.rematchVotes.clear();
  room.status = 'playing';
  room.broadcastCounter = 0;
  broadcastRoomUpdate(room);
  const slim = slimMatchState(room.match);
  for (const p of room.players) {
    if (p) sendMsg(p.ws, { type: 'match_state', state: slim, events: [] });
  }
}

function isOriginAllowed(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients / health probes
  try {
    const parsed = new URL(origin);
    if (req.headers.host && parsed.host === req.headers.host) return true;
    const extra = (process.env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (extra.includes(origin)) return true;
    // Vite dev server runs on another localhost port and proxies /ws here.
    if (process.env.NODE_ENV !== 'production' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
  } catch {
    // malformed Origin header -> reject below
  }
  return false;
}

interface SocketRate {
  tokens: number;
  updatedAt: number;
}
const socketRates = new WeakMap<WebSocket, SocketRate>();

/** Token bucket per socket: ~120 messages/s sustained, burst 240. Lobby actions cost 10. */
function takeMessageToken(ws: WebSocket, cost: number): boolean {
  const now = Date.now();
  let bucket = socketRates.get(ws);
  if (!bucket) {
    bucket = { tokens: 240, updatedAt: now };
    socketRates.set(ws, bucket);
  }
  const elapsed = Math.max(0, now - bucket.updatedAt) / 1000;
  bucket.tokens = Math.min(240, bucket.tokens + elapsed * 120);
  bucket.updatedAt = now;
  if (bucket.tokens < cost) return false;
  bucket.tokens -= cost;
  return true;
}

function sendRoomJoined(ws: WebSocket, room: GameRoom, slot: number): void {
  const player = room.players[slot];
  if (!player) return;
  sendMsg(ws, {
    type: 'room_joined',
    code: room.code,
    slot,
    room: toRoomSnapshot(room),
    sessionToken: player.token,
  });
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: WS_MAX_PAYLOAD_BYTES,
  });
  const aliveSockets = new WeakSet<WebSocket>();

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
        if (!isOriginAllowed(req)) {
          socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
        if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') {
          socket.setNoDelay(true);
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  app.get('/api/room/:code', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    const playerCount = room.players.filter(Boolean).length;
    res.json({ exists: true, code: room.code, status: room.status, playerCount, maxPlayers: room.players.length });
  });

  wss.on('connection', (ws) => {
    const rawSock = (ws as unknown as { _socket?: { setNoDelay?: (on: boolean) => void } })._socket;
    rawSock?.setNoDelay?.(true);
    aliveSockets.add(ws);
    socketRates.set(ws, { tokens: 240, updatedAt: Date.now() });
    ws.on('pong', () => {
      aliveSockets.add(ws);
    });

    ws.on('message', (rawBuf) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(rawBuf.toString()) as ClientMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      const lobbyAction = msg.type === 'create_room' || msg.type === 'join_room';
      if (!takeMessageToken(ws, lobbyAction ? 10 : 1)) return;

      if (msg.type === 'client_ping') {
        sendMsg(ws, { type: 'server_pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      if (msg.type === 'resume_session') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        if (token.length < 16) {
          sendMsg(ws, { type: 'room_error', message: 'Phiên chơi không hợp lệ. Hãy vào phòng lại nhé!' });
          return;
        }
        let foundRoom: GameRoom | null = null;
        let foundSlot = -1;
        for (const room of rooms.values()) {
          const idx = room.players.findIndex((p) => p && p.token === token);
          if (idx !== -1) {
            foundRoom = room;
            foundSlot = idx;
            break;
          }
        }
        if (!foundRoom || foundSlot === -1) {
          sendMsg(ws, { type: 'room_error', message: 'Phiên chơi đã hết hạn (phòng đã đóng hoặc quá 30 giây mất kết nối). Hãy tạo / vào phòng mới nhé!' });
          return;
        }
        if (socketRoomMap.has(ws)) leaveCurrentRoom(ws);
        const player = foundRoom.players[foundSlot]!;
        const oldWs = player.ws;
        if (oldWs && oldWs !== ws) {
          socketRoomMap.delete(oldWs);
          try {
            oldWs.close(4000, 'session_resumed_elsewhere');
          } catch {
            // already closing
          }
        }
        player.ws = ws;
        player.disconnectedAt = null;
        foundRoom.lastActivity = Date.now();
        socketRoomMap.set(ws, { room: foundRoom, slot: foundSlot });
        promoteHost(foundRoom);
        sendRoomJoined(ws, foundRoom, foundSlot);
        if ((foundRoom.status === 'playing' || foundRoom.status === 'finished') && foundRoom.match) {
          sendMsg(ws, { type: 'match_state', state: slimMatchState(foundRoom.match), events: foundRoom.pendingEvents });
        }
        for (const p of foundRoom.players) {
          if (p && p.ws === ws) continue;
          if (p?.ws && p.ws.readyState === WebSocket.OPEN) {
            sendMsg(p.ws, { type: 'room_notice', message: `${player.name} đã kết nối lại!`, tone: 'info' });
          }
        }
        broadcastRoomUpdate(foundRoom);
        return;
      }

      if (msg.type === 'create_room') {
        if (rooms.size >= MAX_ROOMS) {
          sendMsg(ws, { type: 'room_error', message: 'Máy chủ đang đông phòng quá, bạn thử lại sau ít phút nhé!' });
          return;
        }
        leaveCurrentRoom(ws);
        const existing = new Set(rooms.keys());
        const code = generateRoomCode(existing);
        const customMode = Boolean(msg.customMode);
        const teamSize: 1 | 2 = customMode ? 2 : msg.teamSize === 2 ? 2 : 1;
        const maxSlots = customMode ? 10 : teamSize * 2;
        const player: ConnectedPlayer = {
          ws,
          slot: 0,
          team: 0,
          seat: customMode ? 2 : 0, // Host starts right in the center seat (like Arena of Valor!)
          name: sanitizeName(msg.playerName, 'Chiến thần 1'),
          fighterId: 'bo_khang',
          skinId: 'default',
          ready: false,
          input: emptyInput(),
          pendingEdges: emptyEdges(),
          token: newSessionToken(),
          disconnectedAt: null,
        };
        const slots: (ConnectedPlayer | null)[] = new Array(maxSlots).fill(null);
        slots[0] = player;
        const room: GameRoom = {
          code,
          status: 'waiting',
          hostSlot: 0,
          teamSize,
          customMode,
          hpMultiplier: 1,
          stageTheme: 'sunset',
          pickTimer: 30,
          pickTickAccum: 0,
          players: slots,
          match: null,
          pendingEvents: [],
          rematchVotes: new Set(),
          lastActivity: Date.now(),
          broadcastCounter: 0,
        };
        rooms.set(code, room);
        socketRoomMap.set(ws, { room, slot: 0 });
        sendRoomJoined(ws, room, 0);
        return;
      }

      if (msg.type === 'join_room') {
        leaveCurrentRoom(ws);
        const code = normalizeRoomCode(msg.code);
        if (!isValidRoomCode(code)) {
          sendMsg(ws, { type: 'room_error', message: 'Mã phòng không hợp lệ (gồm 4–6 ký tự chữ và số).' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room_error', message: `Không tìm thấy phòng "${code}". Hãy kiểm tra lại mã phòng.` });
          return;
        }
        const openSlot = room.players.findIndex((p) => p === null);
        if (openSlot === -1) {
          sendMsg(ws, { type: 'room_error', message: `Phòng "${code}" đã đủ ${room.players.length} người chơi.` });
          return;
        }

        const defaultFighters: FighterId[] = ['bo_khang', 'chi_nho', 'thu_nginh', 'james_jesp', 'chanh_tho', 'bu_ngao', 'dat_mit', 'than_lan', 'o_chan', 'lay'];
        const t0Count = room.players.filter((p) => p && p.team === 0).length;
        const t1Count = room.players.filter((p) => p && p.team === 1).length;
        const assignedTeam: 0 | 1 = room.customMode
          ? (t0Count <= t1Count && t0Count < 5 ? 0 : 1)
          : (t0Count === 0 ? 0 : 1);
        const occupiedSeats = new Set(room.players.filter(Boolean).map((p) => p!.seat));
        const seatOrder = room.customMode
          ? assignedTeam === 0 ? [2, 1, 3, 0, 4] : [7, 6, 8, 5, 9]
          : assignedTeam === 0 ? [0] : [1];
        const openSeat = seatOrder.find((s) => !occupiedSeats.has(s)) ?? seatOrder[0];
        const player: ConnectedPlayer = {
          ws,
          slot: openSlot,
          team: assignedTeam,
          seat: openSeat,
          name: sanitizeName(msg.playerName, `Chiến thần ${openSlot + 1}`),
          fighterId: defaultFighters[openSlot % defaultFighters.length],
          skinId: 'default',
          ready: false,
          input: emptyInput(),
          pendingEdges: emptyEdges(),
          token: newSessionToken(),
          disconnectedAt: null,
        };
        room.players[openSlot] = player;
        // Always stay in 'waiting' (Team Selection Lobby) until players pick sides & confirm!
        if (room.status === 'finished') {
          room.status = 'waiting';
        }
        room.lastActivity = Date.now();
        socketRoomMap.set(ws, { room, slot: openSlot });

        sendRoomJoined(ws, room, openSlot);
        broadcastRoomUpdate(room);
        return;
      }

      const entry = socketRoomMap.get(ws);
      if (!entry) return;
      const { room, slot } = entry;
      const player = room.players[slot];
      if (!player) return;
      room.lastActivity = Date.now();

      if (msg.type === 'select_fighter') {
        if (room.status === 'playing') return;
        if (VALID_FIGHTERS.has(msg.fighterId)) {
          player.fighterId = msg.fighterId;
          player.skinId = isValidSkinId(msg.skinId) ? msg.skinId : 'default';
          player.ready = false;
          broadcastRoomUpdate(room);
        }
        return;
      }

      if (msg.type === 'select_skin') {
        if (room.status === 'playing') return;
        if (isValidSkinId(msg.skinId)) {
          player.skinId = msg.skinId;
          player.ready = false;
          broadcastRoomUpdate(room);
        }
        return;
      }

      if (msg.type === 'set_hp_multiplier') {
        if (room.status === 'playing' || slot !== room.hostSlot) return;
        const allowed = [1, 1.5, 2, 3, 5];
        const nextMult = allowed.includes(Number(msg.hpMultiplier)) ? Number(msg.hpMultiplier) : 1;
        room.hpMultiplier = nextMult;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'set_stage_theme') {
        // Host only selects the arena map!
        if (room.status === 'playing' || slot !== room.hostSlot) return;
        const allowed = new Set(['sunset', 'neon', 'pasture', 'karaoke', 'wc', 'traffic']);
        if (allowed.has(msg.stageTheme)) {
          room.stageTheme = msg.stageTheme;
          broadcastRoomUpdate(room);
        }
        return;
      }

      if (msg.type === 'move_seat') {
        if (room.status === 'playing' || (!room.customMode && room.status !== 'waiting')) return;
        const targetSeat = Math.floor(Number(msg.seat));
        const maxSeat = room.customMode ? 9 : 1;
        if (!Number.isFinite(targetSeat) || targetSeat < 0 || targetSeat > maxSeat) return;
        const taken = room.players.some((p) => p && p.slot !== slot && p.seat === targetSeat);
        if (taken) {
          sendMsg(ws, { type: 'room_error', message: 'Ô này đã có người ngồi rồi!' });
          return;
        }
        player.seat = targetSeat;
        player.team = room.customMode ? (targetSeat < 5 ? 0 : 1) : (targetSeat === 0 ? 0 : 1);
        player.ready = false;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'set_team') {
        if (room.status === 'playing' || (!room.customMode && room.status !== 'waiting')) return;
        const nextTeam: 0 | 1 = msg.team === 1 ? 1 : 0;
        const maxPerTeam = room.customMode ? 5 : 1;
        const countOnTeam = room.players.filter((p) => p && p.team === nextTeam && p.slot !== slot).length;
        if (countOnTeam >= maxPerTeam) {
          sendMsg(ws, { type: 'room_error', message: `Team ${nextTeam === 0 ? 'Xanh' : 'Đỏ'} đã đủ ${maxPerTeam}/${maxPerTeam} người!` });
          return;
        }
        const occupiedSeats = new Set(room.players.filter((p) => p && p.slot !== slot).map((p) => p!.seat));
        const seatOrder = room.customMode
          ? nextTeam === 0 ? [2, 1, 3, 0, 4] : [7, 6, 8, 5, 9]
          : nextTeam === 0 ? [0] : [1];
        player.team = nextTeam;
        player.seat = seatOrder.find((s) => !occupiedSeats.has(s)) ?? seatOrder[0];
        player.ready = false;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'start_pick_phase') {
        if (room.status !== 'waiting' || slot !== room.hostSlot) return;
        const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
        if (!hasBothTeams(room)) {
          sendMsg(ws, { type: 'room_error', message: 'Mỗi bên (Team Xanh & Team Đỏ) phải có ít nhất 1 người!' });
          return;
        }
        if (!room.customMode && active.length < room.teamSize * 2) return;
        if (!active.every((p) => p.ready)) {
          sendMsg(ws, { type: 'room_error', message: 'Bên kia chưa sẵn sàng xác nhận!' });
          return;
        }
        for (const p of active) p.ready = false;
        room.status = 'selecting';
        room.pickTimer = 30;
        room.pickTickAccum = 0;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'start_custom_match') {
        if (room.status !== 'selecting' || !room.customMode || slot !== room.hostSlot) return;
        if (!hasBothTeams(room)) {
          sendMsg(ws, { type: 'room_error', message: 'Mỗi bên (Team Xanh & Team Đỏ) phải có ít nhất 1 người!' });
          return;
        }
        const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
        if (!active.every((p) => p.ready)) {
          sendMsg(ws, { type: 'room_error', message: 'Chờ tất cả người chơi khóa tướng trước khi bắt đầu!' });
          return;
        }
        room.pickTimer = Math.min(room.pickTimer, 5);
        room.pickTickAccum = 0;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'toggle_ready') {
        if (room.status === 'waiting') {
          player.ready = Boolean(msg.ready);
          const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
          const enough = room.customMode ? hasBothTeams(room) : (hasBothTeams(room) && active.length >= room.teamSize * 2);
          if (enough && active.every((p) => p.ready)) {
            // Both sides have players AND everyone confirmed -> enter Pick Phase and start 30s countdown!
            for (const p of active) p.ready = false;
            room.status = 'selecting';
            room.pickTimer = 30;
            room.pickTickAccum = 0;
          }
          broadcastRoomUpdate(room);
          return;
        }
        if (room.status !== 'selecting') return;
        player.ready = Boolean(msg.ready);
        if (room.customMode) {
          const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
          if (hasBothTeams(room) && active.every((p) => p.ready)) {
            room.pickTimer = Math.min(room.pickTimer, 5);
            room.pickTickAccum = 0;
          }
          broadcastRoomUpdate(room);
          return;
        }
        const allFullAndReady =
          hasBothTeams(room) &&
          room.players.length === room.teamSize * 2 &&
          room.players.every((p) => p !== null && p.ready);
        if (allFullAndReady) {
          room.pickTimer = Math.min(room.pickTimer, 5);
          room.pickTickAccum = 0;
        }
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'input') {
        if (room.status === 'playing') {
          const next = sanitizeInput(msg.input);
          // Edge-latch quick mobile 4G taps so a fast press+release arriving in one burst is never dropped between ticks!
          if (next.jump && !player.input.jump) player.pendingEdges.jump = true;
          if (next.dash && !player.input.dash) player.pendingEdges.dash = true;
          if (next.attack && !player.input.attack) player.pendingEdges.attack = true;
          if (next.skill1 && !player.input.skill1) player.pendingEdges.skill1 = true;
          if (next.skill2 && !player.input.skill2) player.pendingEdges.skill2 = true;
          if (next.ult && !player.input.ult) player.pendingEdges.ult = true;
          player.input = next;
        }
        return;
      }

      if (msg.type === 'request_rematch') {
        if (room.status !== 'finished') return;
        room.rematchVotes.add(slot);
        if (room.customMode) {
          const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
          if (hasBothTeams(room) && active.every((p) => room.rematchVotes.has(p.slot))) {
            startRoomMatch(room);
            return;
          }
          room.status = 'selecting';
          room.pickTimer = 30;
          room.pickTickAccum = 0;
          active.forEach((p) => { p.ready = room.rematchVotes.has(p.slot); });
          broadcastRoomUpdate(room);
          return;
        }
        const needed = room.teamSize * 2;
        if (room.rematchVotes.size >= needed && room.players.every(Boolean)) {
          startRoomMatch(room);
        } else {
          room.status = 'selecting';
          room.pickTimer = 30;
          room.pickTickAccum = 0;
          room.players.forEach((p, idx) => {
            if (p) p.ready = room.rematchVotes.has(idx);
          });
          broadcastRoomUpdate(room);
        }
        return;
      }

      if (msg.type === 'leave_room') {
        leaveCurrentRoom(ws);
      }
    });

    ws.on('close', () => {
      handleSocketClosed(ws);
    });
  });

  // Authoritative 60Hz simulation with a monotonic accumulator. If a timer fires
  // late we catch up (up to 4 steps) instead of slowing the whole game down.
  const tickAllRooms = (dt: number, now: number): void => {
    sweepDisconnectedPlayers(now);
    for (const room of Array.from(rooms.values())) {
      if (!rooms.has(room.code)) continue;
      // Expire idle rooms after 20 minutes
      if (now - room.lastActivity > 20 * 60 * 1000) {
        disposeRoom(room, 'Phòng đã hết hạn do không hoạt động quá lâu. Hãy tạo phòng mới nhé!');
        continue;
      }

      if (room.status === 'selecting') {
        const activeCount = room.players.filter(Boolean).length;
        // Only tick Pick Phase countdown when BOTH teams have at least 1 player!
        if (hasBothTeams(room) && (room.customMode || activeCount >= room.teamSize * 2)) {
          const prevSec = Math.ceil(room.pickTimer);
          room.pickTimer = Math.max(0, room.pickTimer - dt);
          const nextSec = Math.ceil(room.pickTimer);
          if (room.pickTimer <= 0) {
            startRoomMatch(room);
          } else if (nextSec !== prevSec) {
            broadcastRoomUpdate(room);
          }
        }
        continue;
      }

      if (room.status !== 'playing' || !room.match) continue;
      if (!room.customMode && room.players.some((p) => !p)) continue;
      room.lastActivity = now;
      const inputs = room.match.fighters.map((f) => {
        const p = room.players[f.slot];
        if (!p || !isConnected(p)) return emptyInput();
        const e = p.pendingEdges;
        const merged: InputState = {
          left: p.input.left,
          right: p.input.right,
          block: p.input.block,
          jump: p.input.jump || e.jump,
          dash: p.input.dash || e.dash,
          attack: p.input.attack || e.attack,
          skill1: p.input.skill1 || e.skill1,
          skill2: p.input.skill2 || e.skill2,
          ult: p.input.ult || e.ult,
        };
        p.pendingEdges = emptyEdges();
        return merged;
      });

      const prevRound = room.match.round;
      const events = stepMatch(room.match, inputs, dt);
      if (room.match.round > prevRound) {
        room.match.fighters = room.match.fighters.filter((f) => room.players[f.slot] !== null);
      }
      if (events.length > 0) {
        room.pendingEvents.push(...events);
      }

      room.broadcastCounter += 1;
      const anyoneMoving = room.match.fighters.some(
        (f) => Math.abs(f.vx) > 2 || !f.grounded || (f.action !== 'idle' && f.action !== 'block')
      ) || room.match.projectiles.length > 0;
      // 30Hz when active, 10Hz when everyone stands still — cuts idle TCP traffic by 67%!
      const intervalTicks = anyoneMoving ? 2 : 6;
      const shouldBroadcast = room.broadcastCounter >= intervalTicks || room.pendingEvents.length > 0 || room.match.phase === 'match_end';

      if (shouldBroadcast) {
        room.broadcastCounter = 0;
        const payload: ServerMessage = {
          type: 'match_state',
          state: slimMatchState(room.match),
          events: room.pendingEvents,
        };
        const serialized = JSON.stringify(payload);
        for (const p of room.players) {
          // Drop stale snapshot if a mobile 4G socket is congested (>4KB queued = max 2-4 frames, zero bufferbloat!)
          if (p?.ws && p.ws.readyState === WebSocket.OPEN && p.ws.bufferedAmount <= 4096) {
            p.ws.send(serialized);
          }
        }
        room.pendingEvents = [];
      }

      if (room.match.phase === 'match_end') {
        room.status = 'finished';
        broadcastRoomUpdate(room);
      }
    }
  };

  let tickAccumulator = 0;
  let lastTickAt = performance.now();
  setInterval(() => {
    const nowMs = performance.now();
    tickAccumulator += Math.min(0.25, Math.max(0, (nowMs - lastTickAt) / 1000));
    lastTickAt = nowMs;
    let steps = 0;
    while (tickAccumulator >= TICK_DT && steps < 4) {
      tickAccumulator -= TICK_DT;
      steps += 1;
      tickAllRooms(TICK_DT, Date.now());
    }
    // Long synchronous stall: drop excess backlog instead of running a spiral of death.
    if (tickAccumulator > TICK_DT * 2) tickAccumulator = 0;
  }, 1000 / TICK_HZ);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Keep-alive ping every 15s to prevent mobile/proxy idle WebSocket disconnects
  setInterval(() => {
    for (const client of wss.clients) {
      if (!aliveSockets.has(client)) {
        client.terminate();
        continue;
      }
      aliveSockets.delete(client);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, 15_000);

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Đại chiến bố đời K24 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
