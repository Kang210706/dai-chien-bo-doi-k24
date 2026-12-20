import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createCustomMatchState, emptyInput, stepMatch } from './src/game/engine.ts';
import { FIGHTER_ROSTER } from './src/game/roster.ts';
import type {
  ClientMessage,
  FighterId,
  InputState,
  MatchEvent,
  MatchState,
  RoomPlayerInfo,
  RoomSnapshot,
  ServerMessage,
} from './src/game/types.ts';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from './src/shared/roomLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_FIGHTERS = new Set<string>(FIGHTER_ROSTER.map((f) => f.id));

interface ConnectedPlayer {
  ws: WebSocket;
  slot: number;
  team: 0 | 1;
  seat: number;
  name: string;
  fighterId: FighterId;
  ready: boolean;
  input: InputState;
}

interface GameRoom {
  code: string;
  status: 'waiting' | 'selecting' | 'playing' | 'finished';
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

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

function slimFighter(f: MatchState['fighters'][0]) {
  // Compact wire whitelist: strips 11 server-only timers/buffers + prevInput so packets fit a single TCP MTU!
  return {
    slot: f.slot,
    team: f.team,
    fighterId: f.fighterId,
    x: r1(f.x),
    y: r1(f.y),
    vx: Math.round(f.vx),
    vy: Math.round(f.vy),
    facing: f.facing,
    grounded: f.grounded,
    hp: Math.round(f.hp),
    maxHp: f.maxHp,
    energy: Math.round(f.energy),
    maxEnergy: f.maxEnergy,
    action: f.action,
    actionTimer: r2(f.actionTimer),
    actionDuration: r2(f.actionDuration),
    comboStep: f.comboStep,
    comboCount: f.comboCount,
    cdSkill1: r2(f.cdSkill1),
    cdSkill2: r2(f.cdSkill2),
    cdDash: r2(f.cdDash),
    hitFlashTimer: r2(f.hitFlashTimer),
    armorTimer: r2(f.armorTimer),
    reflectTimer: r2(f.reflectTimer),
    speedBuffTimer: r2(f.speedBuffTimer),
    slowTimer: r2(f.slowTimer),
    confuseTimer: r2(f.confuseTimer),
    hypnotizeTimer: r2(f.hypnotizeTimer ?? 0),
    specialForm: f.specialForm,
    formTimer: r2(f.formTimer),
    walkCycle: r1(f.walkCycle),
    squashX: r2(f.squashX),
    squashY: r2(f.squashY),
    doubleJumpUsed: Boolean(f.doubleJumpUsed),
    flipTimer: r2(f.flipTimer ?? 0),
    prevInput: { left: false, right: false, jump: false, block: false, dash: false, attack: false, skill1: false, skill2: false, ult: false },
  };
}

function slimMatchState(state: MatchState): MatchState {
  return {
    tick: state.tick,
    round: state.round,
    maxRounds: state.maxRounds,
    wins: state.wins,
    phase: state.phase,
    phaseTimer: r2(state.phaseTimer),
    roundTimer: r1(state.roundTimer),
    hitstopTimer: r2(state.hitstopTimer),
    shakeTrauma: r2(state.shakeTrauma),
    ultFlashTimer: r2(state.ultFlashTimer),
    ultFlashColor: state.ultFlashColor,
    ultBannerText: state.ultBannerText,
    ultBannerSlot: state.ultBannerSlot,
    ultIntroTimer: r2(state.ultIntroTimer ?? 0),
    ultIntroMax: state.ultIntroMax,
    ultIntroSlot: state.ultIntroSlot,
    winnerSlot: state.winnerSlot,
    roundWinnerSlot: state.roundWinnerSlot,
    hpMultiplier: state.hpMultiplier,
    teamSize: state.teamSize,
    stageTheme: state.stageTheme,
    items: state.items,
    hazard: state.hazard,
    crowdExcitement: r2(state.crowdExcitement ?? 0),
    lastHitZoomTimer: r2(state.lastHitZoomTimer ?? 0),
    lastHitFocusX: state.lastHitFocusX !== undefined ? Math.round(state.lastHitFocusX) : undefined,
    damageDealt: state.damageDealt,
    maxCombo: state.maxCombo,
    nextEntityId: 0,
    callouts: state.callouts.map((c) => ({ ...c, x: Math.round(c.x), y: Math.round(c.y), ttl: r2(c.ttl) })),
    events: [],
    projectiles: state.projectiles.map((p) => ({
      ...p,
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      ttl: r2(p.ttl),
      hitSlots: [],
    })),
    fighters: state.fighters.map(slimFighter) as unknown as MatchState['fighters'],
  };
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
      ready: p.ready,
      connected: p.ws.readyState === WebSocket.OPEN,
    };
  };
  return {
    code: room.code,
    status: room.status,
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
  const cleaned = String(raw || '').trim().slice(0, 18);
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

function leaveCurrentRoom(ws: WebSocket): void {
  const entry = socketRoomMap.get(ws);
  if (!entry) return;
  const { room, slot } = entry;
  socketRoomMap.delete(ws);

  if (room.players[slot]?.ws === ws) {
    room.players[slot] = null;
  }

  const remaining = room.players.filter((p): p is ConnectedPlayer => p !== null);
  if (remaining.length === 0) {
    rooms.delete(room.code);
    return;
  }

  room.match = null;
  room.pendingEvents = [];
  room.rematchVotes.clear();
  room.status = room.customMode ? 'selecting' : remaining.length < room.teamSize * 2 ? 'waiting' : 'selecting';
  if (room.status === 'selecting') {
    room.pickTimer = 30;
    room.pickTickAccum = 0;
  }
  for (const p of remaining) {
    p.ready = false;
    p.input = emptyInput();
  }
  room.lastActivity = Date.now();

  for (const p of remaining) {
    sendMsg(p.ws, {
      type: 'opponent_disconnected',
      message: 'Một người chơi đã rời phòng. Chờ người khác vào đủ để chiến tiếp nhé!',
    });
  }
  broadcastRoomUpdate(room);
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
  for (const p of active) p.input = emptyInput();
  room.match = createCustomMatchState(
    active.map((p) => ({ slot: p.slot, fighterId: p.fighterId, team: p.team })),
    room.hpMultiplier
  );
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

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  const aliveSockets = new WeakSet<WebSocket>();

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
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

      if (msg.type === 'client_ping') {
        sendMsg(ws, { type: 'server_pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      if (msg.type === 'create_room') {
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
          ready: false,
          input: emptyInput(),
        };
        const slots: (ConnectedPlayer | null)[] = new Array(maxSlots).fill(null);
        slots[0] = player;
        const room: GameRoom = {
          code,
          status: 'waiting',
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
        sendMsg(ws, { type: 'room_joined', code, slot: 0, room: toRoomSnapshot(room) });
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
          ready: false,
          input: emptyInput(),
        };
        room.players[openSlot] = player;
        // Always stay in 'waiting' (Team Selection Lobby) until players pick sides & confirm!
        if (room.status === 'finished') {
          room.status = 'waiting';
        }
        room.lastActivity = Date.now();
        socketRoomMap.set(ws, { room, slot: openSlot });

        sendMsg(ws, { type: 'room_joined', code: room.code, slot: openSlot, room: toRoomSnapshot(room) });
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
          player.ready = false;
          broadcastRoomUpdate(room);
        }
        return;
      }

      if (msg.type === 'set_hp_multiplier') {
        if (room.status === 'playing' || slot !== 0) return;
        const allowed = [1, 1.5, 2, 3, 5];
        const nextMult = allowed.includes(Number(msg.hpMultiplier)) ? Number(msg.hpMultiplier) : 1;
        room.hpMultiplier = nextMult;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'set_stage_theme') {
        // Host only selects the arena map!
        if (room.status === 'playing' || slot !== 0) return;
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
        if (room.status !== 'waiting' || slot !== 0) return;
        const active = room.players.filter((p): p is ConnectedPlayer => p !== null);
        if (!hasBothTeams(room)) {
          sendMsg(ws, { type: 'room_error', message: 'Mỗi bên (Team Xanh & Team Đỏ) phải có ít nhất 1 người!' });
          return;
        }
        if (!room.customMode && active.length < room.teamSize * 2) return;
        for (const p of active) p.ready = false;
        room.status = 'selecting';
        room.pickTimer = 30;
        room.pickTickAccum = 0;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'start_custom_match') {
        if (room.status !== 'selecting' || !room.customMode || slot !== 0) return;
        if (!hasBothTeams(room)) {
          sendMsg(ws, { type: 'room_error', message: 'Mỗi bên (Team Xanh & Team Đỏ) phải có ít nhất 1 người!' });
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
          player.input = sanitizeInput(msg.input);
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
      leaveCurrentRoom(ws);
    });
  });

  // Authoritative 60Hz game loop for all active online rooms
  const TICK_MS = 1000 / 60;
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      // Expire idle rooms after 20 minutes
      if (now - room.lastActivity > 20 * 60 * 1000) {
        rooms.delete(code);
        continue;
      }

      if (room.status === 'selecting') {
        const activeCount = room.players.filter(Boolean).length;
        // Only tick Pick Phase countdown when BOTH teams have at least 1 player!
        if (hasBothTeams(room) && (room.customMode || activeCount >= room.teamSize * 2)) {
          const prevSec = Math.ceil(room.pickTimer);
          room.pickTimer = Math.max(0, room.pickTimer - 1 / 60);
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
      const inputs = room.match.fighters.map((f) => room.players[f.slot]?.input ?? emptyInput());

      const events = stepMatch(room.match, inputs, 1 / 60);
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
          // Drop stale snapshot if a mobile socket is temporarily congested (>16KB queued)
          if (p && p.ws.readyState === WebSocket.OPEN && p.ws.bufferedAmount <= 16384) {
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
  }, TICK_MS);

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
