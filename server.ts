import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createMatchState, emptyInput, stepMatch } from './src/game/engine.ts';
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
  slot: 0 | 1;
  name: string;
  fighterId: FighterId;
  ready: boolean;
  input: InputState;
}

interface GameRoom {
  code: string;
  status: 'waiting' | 'selecting' | 'playing' | 'finished';
  hpMultiplier: number;
  players: [ConnectedPlayer | null, ConnectedPlayer | null];
  match: MatchState | null;
  pendingEvents: MatchEvent[];
  rematchVotes: Set<number>;
  lastActivity: number;
  broadcastCounter: number;
}

const rooms = new Map<string, GameRoom>();
const socketRoomMap = new Map<WebSocket, { room: GameRoom; slot: 0 | 1 }>();

function slimFighter(f: MatchState['fighters'][0]) {
  const { prevInput: _prev, ...rest } = f;
  return rest;
}

function slimMatchState(state: MatchState): MatchState {
  return {
    ...state,
    events: [],
    fighters: [
      { ...slimFighter(state.fighters[0]), prevInput: emptyInput() },
      { ...slimFighter(state.fighters[1]), prevInput: emptyInput() },
    ],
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
      name: p.name,
      fighterId: p.fighterId,
      ready: p.ready,
      connected: p.ws.readyState === WebSocket.OPEN,
    };
  };
  return {
    code: room.code,
    status: room.status,
    hpMultiplier: room.hpMultiplier,
    players: [mapPlayer(room.players[0]), mapPlayer(room.players[1])],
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

  const otherSlot: 0 | 1 = slot === 0 ? 1 : 0;
  const other = room.players[otherSlot];

  if (!other) {
    rooms.delete(room.code);
    return;
  }

  room.match = null;
  room.pendingEvents = [];
  room.rematchVotes.clear();
  room.status = 'waiting';
  other.ready = false;
  other.input = emptyInput();
  room.lastActivity = Date.now();

  sendMsg(other.ws, {
    type: 'opponent_disconnected',
    message: 'Đối thủ đã rời phòng. Bạn có thể chờ người khác nhập mã phòng để đấu tiếp.',
  });
  broadcastRoomUpdate(room);
}

function startRoomMatch(room: GameRoom): void {
  const p0 = room.players[0];
  const p1 = room.players[1];
  if (!p0 || !p1) return;
  p0.input = emptyInput();
  p1.input = emptyInput();
  room.match = createMatchState(p0.fighterId, p1.fighterId, room.hpMultiplier);
  room.pendingEvents = [];
  room.rematchVotes.clear();
  room.status = 'playing';
  room.broadcastCounter = 0;
  broadcastRoomUpdate(room);
  for (const p of room.players) {
    if (p && room.match) {
      sendMsg(p.ws, { type: 'match_state', state: room.match, events: [] });
    }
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
    const playerCount = (room.players[0] ? 1 : 0) + (room.players[1] ? 1 : 0);
    res.json({ exists: true, code: room.code, status: room.status, playerCount });
  });

  wss.on('connection', (ws) => {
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

      if (msg.type === 'create_room') {
        leaveCurrentRoom(ws);
        const existing = new Set(rooms.keys());
        const code = generateRoomCode(existing);
        const player: ConnectedPlayer = {
          ws,
          slot: 0,
          name: sanitizeName(msg.playerName, 'Học viên 1'),
          fighterId: 'bo_khang',
          ready: false,
          input: emptyInput(),
        };
        const room: GameRoom = {
          code,
          status: 'waiting',
          hpMultiplier: 1,
          players: [player, null],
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
        const openSlot: 0 | 1 | null = !room.players[0] ? 0 : !room.players[1] ? 1 : null;
        if (openSlot === null) {
          sendMsg(ws, { type: 'room_error', message: `Phòng "${code}" đã đủ 2 người chơi.` });
          return;
        }

        const defaultFighter: FighterId = openSlot === 0 ? 'bo_khang' : 'chi_nho';
        const player: ConnectedPlayer = {
          ws,
          slot: openSlot,
          name: sanitizeName(msg.playerName, `Học viên ${openSlot + 1}`),
          fighterId: defaultFighter,
          ready: false,
          input: emptyInput(),
        };
        room.players[openSlot] = player;
        room.status = 'selecting';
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
        if (room.status === 'playing') return;
        const allowed = [1, 1.5, 2, 3, 5];
        const nextMult = allowed.includes(Number(msg.hpMultiplier)) ? Number(msg.hpMultiplier) : 1;
        room.hpMultiplier = nextMult;
        broadcastRoomUpdate(room);
        return;
      }

      if (msg.type === 'toggle_ready') {
        if (room.status !== 'selecting') return;
        player.ready = Boolean(msg.ready);
        broadcastRoomUpdate(room);
        if (room.players[0]?.ready && room.players[1]?.ready) {
          startRoomMatch(room);
        }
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
        if (room.rematchVotes.size >= 2 && room.players[0] && room.players[1]) {
          startRoomMatch(room);
        } else {
          // Allow switching fighter before rematch if desired
          room.status = 'selecting';
          if (room.players[0]) room.players[0].ready = room.rematchVotes.has(0);
          if (room.players[1]) room.players[1].ready = room.rematchVotes.has(1);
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

      if (room.status !== 'playing' || !room.match) continue;
      const p0 = room.players[0];
      const p1 = room.players[1];
      if (!p0 || !p1) continue;

      const events = stepMatch(room.match, [p0.input, p1.input], 1 / 60);
      if (events.length > 0) {
        room.pendingEvents.push(...events);
      }

      room.broadcastCounter += 1;
      // Broadcast at full 60Hz for buttery-smooth online gameplay
      const shouldBroadcast = room.broadcastCounter >= 1 || room.pendingEvents.length > 0 || room.match.phase === 'match_end';

      if (shouldBroadcast) {
        room.broadcastCounter = 0;
        const payload: ServerMessage = {
          type: 'match_state',
          state: slimMatchState(room.match),
          events: room.pendingEvents,
        };
        const serialized = JSON.stringify(payload);
        if (p0.ws.readyState === WebSocket.OPEN) p0.ws.send(serialized);
        if (p1.ws.readyState === WebSocket.OPEN) p1.ws.send(serialized);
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
