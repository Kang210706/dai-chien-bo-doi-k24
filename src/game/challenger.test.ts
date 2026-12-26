import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  GROUND_Y,
  STAGE_PLATFORMS,
  createCustomMatchState,
  createMatchState,
  emptyInput,
  getStagePlatforms,
  resetForNextRound,
  stepMatch,
} from './engine.ts';
import { FIGHTER_ROSTER } from './roster.ts';
import { SKIN_IDS } from './skins.ts';
import type {
  FighterId,
  InputState,
  MatchState,
  ServerMessage,
  SkinId,
  StageTheme,
} from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

function withSeededRandom<T>(seed: number, fn: () => T): T {
  const origRandom = Math.random;
  let state = seed >>> 0;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return fn();
  } finally {
    Math.random = origRandom;
  }
}

function deterministicInputForTick(tick: number): InputState {
  const phase = tick % 180;
  return {
    left: phase >= 60 && phase < 85,
    right: phase < 45 || (phase >= 110 && phase < 140),
    jump: phase === 15 || phase === 22 || phase === 95,
    block: phase >= 86 && phase < 105,
    dash: phase === 50 || phase === 145,
    attack: phase % 24 === 6 || phase % 24 === 14,
    skill1: phase === 32 || phase === 120,
    skill2: phase === 68 || phase === 155,
    ult: phase === 170,
  };
}

function snapshotFighterPhysics(state: MatchState) {
  return state.fighters.map((f) => ({
    slot: f.slot,
    fighterId: f.fighterId,
    hp: f.hp,
    maxHp: f.maxHp,
    energy: f.energy,
    x: f.x,
    y: f.y,
    vx: f.vx,
    vy: f.vy,
    facing: f.facing,
    grounded: f.grounded,
    action: f.action,
    actionTimer: f.actionTimer,
    cdSkill1: f.cdSkill1,
    cdSkill2: f.cdSkill2,
    cdDash: f.cdDash,
    comboStep: f.comboStep,
    comboCount: f.comboCount,
    specialForm: f.specialForm,
  }));
}

// ============================================================================
// PROBE 1: Skin Balance & Bit-for-Bit Determinism Differential Probe (50 Skins)
// ============================================================================
test('Probe 1: all 50 skins across all 10 fighters produce bit-for-bit identical physics, damage, cooldowns, events, and outcomes', () => {
  for (let idx = 0; idx < FIGHTER_ROSTER.length; idx++) {
    const f1 = FIGHTER_ROSTER[idx].id;
    const f2 = FIGHTER_ROSTER[(idx + 3) % FIGHTER_ROSTER.length].id;

    const runSimulation = (skin1: SkinId, skin2: SkinId) =>
      withSeededRandom(1337 + idx, () => {
        const state = createMatchState(f1, f2, 1, undefined, { 0: skin1, 1: skin2 });
        state.stageTheme = 'sunset';
        const trace: {
          tick: number;
          fighters: ReturnType<typeof snapshotFighterPhysics>;
          wins: [number, number];
          damageDealt: [number, number];
          phase: string;
          winnerSlot: number | null;
          events: { type: string; x: number; y: number; slot?: number; intensity?: number }[];
        }[] = [];

        const hitSkinTags: { expected: SkinId; actual?: SkinId }[] = [];

        // Simulate 420 ticks (7 seconds of countdown + heavy combat + skills + ults)
        for (let t = 0; t < 420; t++) {
          const in0 = deterministicInputForTick(t);
          const in1 = deterministicInputForTick(t + 37);
          const events = stepMatch(state, [in0, in1], 1 / 60);

          for (const ev of events) {
            if (ev.type === 'hit_light' || ev.type === 'hit_heavy') {
              const atkSkin = ev.fighterId === f1 ? skin1 : ev.fighterId === f2 ? skin2 : undefined;
              if (atkSkin) {
                hitSkinTags.push({ expected: atkSkin, actual: ev.skinId });
              }
            }
          }

          if (t % 20 === 0 || events.length > 0 || t === 419) {
            trace.push({
              tick: state.tick,
              fighters: snapshotFighterPhysics(state),
              wins: [...state.wins] as [number, number],
              damageDealt: [...state.damageDealt] as [number, number],
              phase: state.phase,
              winnerSlot: state.winnerSlot,
              events: events.map((e) => ({
                type: e.type,
                x: e.x,
                y: e.y,
                slot: e.slot,
                intensity: e.intensity,
              })),
            });
          }
        }

        resetForNextRound(state);
        return {
          trace,
          hitSkinTags,
          postResetSkins: state.fighters.map((f) => f.skinId),
        };
      });

    const baseline = runSimulation('default', 'default');

    for (const skinId of ['skin_1', 'skin_2', 'skin_3', 'skin_4'] as const) {
      const variant = runSimulation(skinId, skinId);
      assert.deepEqual(
        variant.trace,
        baseline.trace,
        `${f1} (${skinId}) diverged from default simulation!`
      );
      assert.deepEqual(variant.postResetSkins, [skinId, skinId]);
      for (const tag of variant.hitSkinTags) {
        assert.equal(tag.actual, tag.expected, `Hit event skinId mismatch on ${f1} ${skinId}`);
      }
    }
  }
});

// ============================================================================
// PROBE 2: Boundary, Combo Timing, Physics, Maps, 5v5 Stacking & Kit Edge Cases
// ============================================================================
test('Probe 2a: 3-hit normal combo exact boundary (1.95s continues combo; 2.05s resets to 0)', () => {
  const state = createMatchState('bo_khang', 'chi_nho');
  state.phase = 'fighting';
  state.fighters[0].x = 500;
  state.fighters[1].x = 900;

  // Hit 1 -> comboStep = 0
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  assert.equal(state.fighters[0].comboStep, 0);

  // Wait 1.95s (117 frames at 1/60s): action finishes (~0.24s) and comboChainResetTimer is 0.05s > 0
  for (let i = 0; i < 117; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.ok((state.fighters[0].comboChainResetTimer ?? 0) > 0, 'At 1.95s comboChainResetTimer must still be > 0');

  // Hit 2 at 1.95s -> must advance to comboStep = 1
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  assert.equal(state.fighters[0].comboStep, 1, 'Attacking at 1.95s must continue to combo hit 2');

  // Wait 1.95s again -> Hit 3 must advance to comboStep = 2
  for (let i = 0; i < 117; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  assert.equal(state.fighters[0].comboStep, 2, 'Attacking at 1.95s must continue to combo hit 3');

  // Wait 2.05s (123 frames at 1/60s) -> comboChainResetTimer expires and comboStep resets to 0
  for (let i = 0; i < 123; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.fighters[0].comboChainResetTimer, 0);
  assert.equal(state.fighters[0].comboStep, 0, 'At 2.05s idle comboStep must reset back to 0');

  // Next attack starts fresh at 0
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  assert.equal(state.fighters[0].comboStep, 0);
});

test('Probe 2b: double-jump somersault + air skills at arena top/left/right boundaries & 6 clean maps', () => {
  const themes: StageTheme[] = ['sunset', 'neon', 'pasture', 'karaoke', 'wc', 'traffic'];
  for (const theme of themes) {
    const plats = getStagePlatforms(theme);
    assert.equal(STAGE_PLATFORMS[theme].length, plats.length);
    assert.ok(plats.length >= 3);
    for (const plat of plats) {
      assert.equal(plat.label, undefined, `${theme} must have zero platform labels`);
      assert.equal('spring' in plat, false, `${theme} must have zero springs`);
    }
  }

  // Probe left wall + top height + double-jump + air skill1/skill2/ult
  for (const edgeX of [ARENA_LEFT + 4, ARENA_RIGHT - 4]) {
    const state = createMatchState('james_jesp', 'than_lan');
    state.phase = 'fighting';
    state.fighters[0].x = edgeX;
    state.fighters[0].y = 140; // near top of screen
    state.fighters[0].grounded = false;
    state.fighters[0].energy = 100;

    const pushDir = edgeX < 500 ? { left: true } : { right: true };
    stepMatch(state, [{ ...emptyInput(), ...pushDir, jump: true }, emptyInput()], 1 / 60);
    assert.equal(state.fighters[0].doubleJumpUsed, true);
    assert.ok((state.fighters[0].flipTimer ?? 0) > 0, 'Mid-air jump triggers somersault flip');
    assert.ok(state.fighters[0].x >= ARENA_LEFT && state.fighters[0].x <= ARENA_RIGHT);

    stepMatch(state, [{ ...emptyInput(), ...pushDir, skill1: true }, emptyInput()], 1 / 60);
    assert.equal(state.fighters[0].action, 'skill1');
    assert.ok(Number.isFinite(state.fighters[0].x) && Number.isFinite(state.fighters[0].y));
    assert.ok(state.fighters[0].x >= ARENA_LEFT && state.fighters[0].x <= ARENA_RIGHT);
  }
});

test('Probe 2c: 5v5 multi-target melee & explodeOnEnd blast hit all 5 enemies in hitbox simultaneously', () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({
    slot: i,
    team: (i < 5 ? 0 : 1) as 0 | 1,
    fighterId: FIGHTER_ROSTER[i].id as FighterId,
    skinId: SKIN_IDS[i % 5] as SkinId,
  }));
  const state = createCustomMatchState(entries);
  state.phase = 'fighting';

  // Stack all 5 Team 1 enemies at the exact same (x, y) inside Slot 0's melee hitbox
  // and evaluate on the melee hit-window tick (before push-apart scatters them).
  state.fighters[0].x = 700;
  state.fighters[0].y = GROUND_Y;
  state.fighters[0].facing = 1;
  state.fighters[0].action = 'attack';
  state.fighters[0].actionDuration = 0.24;
  state.fighters[0].actionTimer = 0.17;
  state.fighters[0].actionHitApplied = false;
  for (let i = 0; i < 5; i++) {
    state.fighters[5 + i].x = 755;
    state.fighters[5 + i].y = GROUND_Y;
  }

  const initialHps = state.fighters.slice(5, 10).map((f) => f.hp);
  stepMatch(state, Array.from({ length: 10 }, () => emptyInput()), 1 / 60);

  for (let i = 0; i < 5; i++) {
    assert.ok(
      state.fighters[5 + i].hp < initialHps[i],
      `Enemy slot ${5 + i} inside melee hitbox must take damage in 5v5 single swing`
    );
  }

  // Now spawn an explodeOnEnd bomb above the 5 stacked enemies (timeout blast radius <= radius+78=128)
  state.hitstopTimer = 0;
  for (let i = 5; i < 10; i++) {
    state.fighters[i].action = 'idle';
    state.fighters[i].actionTimer = 0;
    state.fighters[i].invulnTimer = 0;
    state.fighters[i].x = 800;
    state.fighters[i].y = GROUND_Y;
  }
  const beforeBombHps = state.fighters.slice(5, 10).map((f) => f.hp);
  state.projectiles.push({
    id: 9500,
    ownerSlot: 0,
    ownerTeam: 0,
    kind: 'word_bomb',
    x: 800,
    y: GROUND_Y - 148,
    vx: 0,
    vy: 0,
    radius: 50,
    damage: 16,
    knockbackX: 250,
    knockbackY: -220,
    ttl: 0.005,
    maxTtl: 1,
    piercing: false,
    dotInterval: 0,
    dotTimer: 0,
    color: '#EA580C',
    hitSlots: [],
    explodeOnEnd: true,
  });

  stepMatch(state, Array.from({ length: 10 }, () => emptyInput()), 1 / 60);
  for (let i = 0; i < 5; i++) {
    assert.ok(
      state.fighters[5 + i].hp < beforeBombHps[i],
      `Stacked enemy slot ${5 + i} must take explodeOnEnd timeout blast damage`
    );
  }
});

test('Probe 2e (Regression): word_mine / word_bomb contact detonation on stacked enemies blasts all enemies in radius', () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({
    slot: i,
    team: (i < 5 ? 0 : 1) as 0 | 1,
    fighterId: FIGHTER_ROSTER[i].id as FighterId,
    skinId: SKIN_IDS[i % 5] as SkinId,
  }));
  const state = createCustomMatchState(entries);
  state.phase = 'fighting';
  for (let i = 5; i < 10; i++) {
    state.fighters[i].x = 800;
    state.fighters[i].y = GROUND_Y;
  }
  const beforeHps = state.fighters.slice(5, 10).map((f) => f.hp);

  // Proximity mine placed right under all 5 stacked enemies
  state.projectiles.push({
    id: 9501,
    ownerSlot: 0,
    ownerTeam: 0,
    kind: 'word_mine',
    x: 800,
    y: GROUND_Y - 26,
    vx: 0,
    vy: 0,
    radius: 46,
    damage: 18,
    knockbackX: 340,
    knockbackY: -420,
    ttl: 3.4,
    maxTtl: 3.4,
    piercing: false,
    dotInterval: 0,
    dotTimer: 0,
    isTrap: true,
    color: '#DC2626',
    hitSlots: [],
    explodeOnEnd: true,
  });

  stepMatch(state, Array.from({ length: 10 }, () => emptyInput()), 1 / 60);
  for (let i = 0; i < 5; i++) {
    assert.ok(
      state.fighters[5 + i].hp < beforeHps[i],
      `Stacked enemy slot ${5 + i} standing on exploding word_mine must take blast damage`
    );
  }
});

test('Probe 2d: all 10 fighters skill1/skill2/ult energy & cooldown gates + James Jesp princess form', () => {
  for (const spec of FIGHTER_ROSTER) {
    const state = createMatchState(spec.id, 'bo_khang');
    state.phase = 'fighting';

    // Ult blocked at 99 energy
    state.fighters[0].energy = 99;
    stepMatch(state, [{ ...emptyInput(), ult: true }, emptyInput()], 1 / 60);
    assert.notEqual(state.fighters[0].action, 'ult', `${spec.id} must NOT cast ult with < 100 energy`);

    // Skill1 executes and enters cooldown; cannot re-cast while on cooldown
    stepMatch(state, [{ ...emptyInput(), skill1: true }, emptyInput()], 1 / 60);
    const cd1 = state.fighters[0].cdSkill1;
    assert.ok(cd1 > 0);
    state.fighters[0].action = 'idle';
    state.fighters[0].actionTimer = 0;
    stepMatch(state, [{ ...emptyInput(), skill1: true }, emptyInput()], 1 / 60);
    assert.notEqual(state.fighters[0].action, 'skill1', `${spec.id} must NOT re-cast skill1 while cdSkill1 > 0`);

    // Skill2 executes and enters cooldown; cannot re-cast while on cooldown
    stepMatch(state, [{ ...emptyInput(), skill2: true }, emptyInput()], 1 / 60);
    assert.ok(state.fighters[0].cdSkill2 > 0);
    state.fighters[0].action = 'idle';
    state.fighters[0].actionTimer = 0;
    stepMatch(state, [{ ...emptyInput(), skill2: true }, emptyInput()], 1 / 60);
    assert.notEqual(state.fighters[0].action, 'skill2', `${spec.id} must NOT re-cast skill2 while cdSkill2 > 0`);
  }

  // James Jesp 'Tới ngày' edge cases: +12 HP capped at maxHp, princess form, bubble_orb, and timer expiry
  const jj = createMatchState('james_jesp', 'bo_khang');
  jj.phase = 'fighting';
  jj.fighters[0].hp = jj.fighters[0].maxHp - 5;
  jj.fighters[0].energy = 100;
  stepMatch(jj, [{ ...emptyInput(), ult: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 60; i++) {
    stepMatch(jj, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(jj.fighters[0].specialForm, 'princess');
  assert.equal(jj.fighters[0].hp, jj.fighters[0].maxHp, 'Tới ngày heal must cap at maxHp');
  assert.ok(jj.projectiles.some((p) => p.kind === 'bubble_orb'));

  // Advance until princess formTimer expires -> reverts to 'none'
  for (let i = 0; i < 270; i++) {
    stepMatch(jj, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(jj.fighters[0].specialForm, 'none', 'Princess form must revert to none after formTimer expires');
});

// ============================================================================
// PROBE 3: Live WebSocket Server Stress & Protocol Probes
// ============================================================================
async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to obtain port')));
        return;
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

class ProbeWsClient {
  ws: WebSocket;
  inbox: ServerMessage[] = [];
  private waiters: ((msg: ServerMessage) => boolean)[] = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString()) as ServerMessage;
      this.inbox.push(parsed);
      const remaining: ((msg: ServerMessage) => boolean)[] = [];
      for (const w of this.waiters) {
        if (!w(parsed)) remaining.push(w);
      }
      this.waiters = remaining;
    });
  }

  waitOpen(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS open timeout')), 5000);
      this.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  send(msg: Record<string, unknown>) {
    this.ws.send(JSON.stringify(msg));
  }

  nextMatch<T extends ServerMessage = ServerMessage>(
    pred: (m: ServerMessage) => boolean,
    timeoutMs = 7000
  ): Promise<T> {
    const existingIdx = this.inbox.findIndex(pred);
    if (existingIdx !== -1) {
      const [found] = this.inbox.splice(existingIdx, 1);
      return Promise.resolve(found as T);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for WS message (${timeoutMs}ms)`)), timeoutMs);
      const fn = (m: ServerMessage) => {
        if (pred(m)) {
          clearTimeout(timer);
          const idx = this.inbox.indexOf(m);
          if (idx !== -1) this.inbox.splice(idx, 1);
          resolve(m as T);
          return true;
        }
        return false;
      };
      this.waiters.push(fn);
    });
  }

  clearInbox() {
    this.inbox.length = 0;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function startIsolatedServer(): Promise<{ proc: ChildProcess; port: number; wsUrl: string }> {
  const port = await getFreePort();
  const proc = spawn(process.execPath, ['server.ts'], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      NODE_ENV: 'production',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return { proc, port, wsUrl };
    } catch {
      // waiting for server bind
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  proc.kill();
  throw new Error('Isolated server failed to become healthy within 10s');
}

test('Probe 3a: Live WS 5v5 capacity, seat movement, mutual readiness gate, skin validation, mid-match disconnect, resume_session, and honest ping', async (t) => {
  const { proc, wsUrl } = await startIsolatedServer();
  const clients: ProbeWsClient[] = [];
  t.after(() => {
    for (const c of clients) c.close();
    proc.kill();
  });

  const connectClient = async () => {
    const c = new ProbeWsClient(wsUrl);
    clients.push(c);
    await c.waitOpen();
    return c;
  };

  // 1. Create 5v5 custom room (10 capacity), join 9 more players, reject 11th
  const host10 = await connectClient();
  host10.send({ type: 'create_room', playerName: 'HostBlue', customMode: true });
  const hostJoin = await host10.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>(
    (m) => m.type === 'room_joined'
  );
  assert.equal(hostJoin.room.maxPlayers, 10);
  assert.equal(hostJoin.room.customMode, true);

  for (let i = 1; i < 10; i++) {
    const c = await connectClient();
    c.send({ type: 'join_room', code: hostJoin.code, playerName: `Player${i}` });
    const joined = await c.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>(
      (m) => m.type === 'room_joined'
    );
    assert.equal(joined.slot, i);
  }

  const extra11th = await connectClient();
  extra11th.send({ type: 'join_room', code: hostJoin.code, playerName: 'Overflow11' });
  const overflowErr = await extra11th.nextMatch<Extract<ServerMessage, { type: 'room_error' }>>(
    (m) => m.type === 'room_error'
  );
  assert.match(overflowErr.message, /10/);
  extra11th.close();

  // 2. Fresh 2v2 custom room: seat movement, mutual readiness gate, skin sync/fallback, ping, mid-match disconnect & resume_session
  const c0 = await connectClient();
  c0.send({ type: 'create_room', playerName: 'Blue0', customMode: true });
  const j0 = await c0.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>((m) => m.type === 'room_joined');

  const c1 = await connectClient();
  c1.send({ type: 'join_room', code: j0.code, playerName: 'Red1' });
  const j1 = await c1.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>((m) => m.type === 'room_joined');

  const c2 = await connectClient();
  c2.send({ type: 'join_room', code: j0.code, playerName: 'Blue2' });
  const j2 = await c2.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>((m) => m.type === 'room_joined');

  const c3 = await connectClient();
  c3.send({ type: 'join_room', code: j0.code, playerName: 'Red3' });
  const j3 = await c3.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>((m) => m.type === 'room_joined');

  assert.equal(j2.room.players[2]?.team, 0);
  assert.equal(j3.room.players[3]?.team, 1);

  // Seat click (move_seat) moves slot cleanly and rejects occupied seat
  c0.send({ type: 'move_seat', seat: 4 });
  const seatUpdate = await c0.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && m.room.players[0]?.seat === 4
  );
  assert.equal(seatUpdate.room.players[0]?.team, 0);

  c1.send({ type: 'move_seat', seat: 4 });
  const occupiedErr = await c1.nextMatch<Extract<ServerMessage, { type: 'room_error' }>>(
    (m) => m.type === 'room_error'
  );
  assert.match(occupiedErr.message, /người ngồi/);

  // Mutual readiness gate: Blue ready while Red unready -> start_pick_phase MUST reject!
  c0.send({ type: 'toggle_ready', ready: true });
  c2.send({ type: 'toggle_ready', ready: true });
  await c0.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && Boolean(m.room.players[0]?.ready) && Boolean(m.room.players[2]?.ready)
  );
  c0.send({ type: 'start_pick_phase' });
  const notReadyErr = await c0.nextMatch<Extract<ServerMessage, { type: 'room_error' }>>(
    (m) => m.type === 'room_error'
  );
  assert.match(notReadyErr.message, /chưa sẵn sàng/i);

  // Red readies -> enters selecting
  c1.send({ type: 'toggle_ready', ready: true });
  c3.send({ type: 'toggle_ready', ready: true });
  const selectingSnap = await c0.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && m.room.status === 'selecting'
  );
  assert.equal(selectingSnap.room.status, 'selecting');

  // select_skin sync & invalid skinId rejection/fallback
  c1.send({ type: 'select_skin', skinId: 'skin_3' });
  const skinSynced = await c0.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && m.room.players[1]?.skinId === 'skin_3'
  );
  assert.equal(skinSynced.room.players[1]?.skinId, 'skin_3');

  // Invalid select_skin does not overwrite valid skin_3; invalid select_fighter skinId falls back to 'default'
  c1.send({ type: 'select_skin', skinId: 'skin_99' });
  c1.send({ type: 'select_fighter', fighterId: 'james_jesp', skinId: 'skin_99' });
  const fallbackSnap = await c0.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && m.room.players[1]?.fighterId === 'james_jesp'
  );
  assert.equal(fallbackSnap.room.players[1]?.skinId, 'default');

  c1.send({ type: 'select_skin', skinId: 'skin_2' });
  await c0.nextMatch((m) => m.type === 'room_update' && m.room.players[1]?.skinId === 'skin_2');

  // Honest client_ping / server_pong timestamp echo
  const sentTs = 123456.789;
  c0.send({ type: 'client_ping', ts: sentTs });
  const pong = await c0.nextMatch<Extract<ServerMessage, { type: 'server_pong' }>>(
    (m) => m.type === 'server_pong'
  );
  assert.equal(pong.ts, sentTs);
  assert.equal('pingMs' in pong, false, 'Server must not spoof pingMs');

  // All 4 lock in -> match starts
  for (const c of [c0, c1, c2, c3]) c.send({ type: 'toggle_ready', ready: true });
  const matchStart = await c0.nextMatch<Extract<ServerMessage, { type: 'match_state' }>>(
    (m) => m.type === 'match_state',
    8000
  );
  assert.equal(matchStart.state.fighters.length, 4);

  // resume_session: c1 abruptly drops socket, reconnects with j1.sessionToken
  c1.close();
  const dropNotice = await c0.nextMatch<Extract<ServerMessage, { type: 'room_notice' }>>(
    (m) => m.type === 'room_notice' && m.message.includes('mất kết nối')
  );
  assert.match(dropNotice.message, /Red1/);

  const c1Reconnected = await connectClient();
  c1Reconnected.send({ type: 'resume_session', token: j1.sessionToken });
  const resumedJoin = await c1Reconnected.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>(
    (m) => m.type === 'room_joined'
  );
  assert.equal(resumedJoin.slot, 1);
  assert.equal(resumedJoin.room.players[1]?.skinId, 'skin_2');
  assert.equal(resumedJoin.room.status, 'playing');

  // Mid-match explicit leave by c2 (Blue2 leaves -> 1v2 continues without nuking match!)
  c0.clearInbox();
  c2.send({ type: 'leave_room' });
  const leftNotice = await c0.nextMatch<Extract<ServerMessage, { type: 'room_notice' }>>(
    (m) => m.type === 'room_notice' && m.message.includes('đã rời trận')
  );
  assert.match(leftNotice.message, /Blue2/);

  const tickAfterLeave = await c0.nextMatch<Extract<ServerMessage, { type: 'match_state' }>>(
    (m) => m.type === 'match_state' && (m.state.fighters.find((f) => f.slot === 2)?.hp ?? 1) === 0
  );
  const departed = tickAfterLeave.state.fighters.find((f) => f.slot === 2);
  assert.equal(departed?.hp, 0);
  assert.equal(departed?.action, 'ko');

  // Remaining 1v2 continues ticking forward cleanly
  const tickLater = await c0.nextMatch<Extract<ServerMessage, { type: 'match_state' }>>(
    (m) => m.type === 'match_state' && m.state.tick > tickAfterLeave.state.tick
  );
  assert.ok(tickLater.state.tick > tickAfterLeave.state.tick);
});

test('Probe 3b (Regression): player leaving a 5v5 custom room while status=waiting MUST NOT eject remaining players into selecting', async (t) => {
  const { proc, wsUrl } = await startIsolatedServer();
  const clients: ProbeWsClient[] = [];
  t.after(() => {
    for (const c of clients) c.close();
    proc.kill();
  });

  const host = new ProbeWsClient(wsUrl);
  clients.push(host);
  await host.waitOpen();
  host.send({ type: 'create_room', playerName: 'HostOnly', customMode: true });
  const joined = await host.nextMatch<Extract<ServerMessage, { type: 'room_joined' }>>((m) => m.type === 'room_joined');

  const guest = new ProbeWsClient(wsUrl);
  clients.push(guest);
  await guest.waitOpen();
  guest.send({ type: 'join_room', code: joined.code, playerName: 'GuestLeaver' });
  await host.nextMatch((m) => m.type === 'room_update' && m.room.players.filter(Boolean).length === 2);

  // Guest leaves while still in waiting lobby (nobody readied up!)
  guest.send({ type: 'leave_room' });
  const afterLeave = await host.nextMatch<Extract<ServerMessage, { type: 'room_update' }>>(
    (m) => m.type === 'room_update' && m.room.players.filter(Boolean).length === 1
  );
  assert.equal(
    afterLeave.room.status,
    'waiting',
    'Leaving a waiting 5v5 room must keep room.status === waiting (must not bypass readiness into selecting)'
  );
});

// ============================================================================
// PROBE 4: Static Audit for Banned Strings, Fake Spoofs & 60fps Caps
// ============================================================================
test('Probe 4: src/ and index.html contain zero banned strings, fake_gift, ping spoofs, or ctx.shadowBlur loops', () => {
  const filesToScan: string[] = [path.join(REPO_ROOT, 'index.html')];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) {
        filesToScan.push(full);
      }
    }
  };
  walk(path.join(REPO_ROOT, 'src'));

  for (const filePath of filesToScan) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(REPO_ROOT, filePath);

    assert.equal(/10 chiến thần/i.test(content), false, `${rel} contains banned phrase "10 chiến thần"`);
    assert.equal(/60fps/i.test(content), false, `${rel} contains banned "60fps" string/cap`);
    assert.equal(/fake_gift/i.test(content), false, `${rel} contains banned dead projectile "fake_gift"`);
    assert.equal(/\.shadowBlur\s*=/.test(content), false, `${rel} assigns ctx.shadowBlur in render path`);
  }

  // Verify App.tsx has uncapped rAF (no artificial 1/60 frame skip in render loop) and genuine RTT pingMs
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/App.tsx'), 'utf8');
  assert.equal(/if\s*\(\s*dt\s*<\s*1\s*\/\s*60/.test(appSrc), false, 'App.tsx must not throttle rAF at 60fps');
  assert.match(appSrc, /requestAnimationFrame\(loop\)/);
  assert.match(appSrc, /performance\.now\(\)\s*-\s*msg\.ts/);
});
