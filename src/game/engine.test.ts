import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  GROUND_Y,
  createMatchState,
  emptyInput,
  stepMatch,
} from './engine.ts';
import { FIGHTER_ROSTER, getFighterSpec } from './roster.ts';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from '../shared/roomLogic.ts';

test('roster defines all 10 requested BOSCH TGA fighters with unique kits and accurate heights', () => {
  assert.equal(FIGHTER_ROSTER.length, 10);

  const expectedNames = [
    'Chí Nho',
    'Thụ Nginh',
    'Chánh Thọ',
    'Bố Khang',
    'James Jesp',
    'Bủ Ngao',
    'Đạt Mít',
    'Thằn Lằn',
    'O Chán',
    'Lầy',
  ];
  const actualNames = FIGHTER_ROSTER.map((f) => f.name);
  for (const name of expectedNames) {
    assert.ok(actualNames.includes(name), `Missing fighter ${name}`);
  }

  // Unique skill names across all 10 fighters
  const skill1Names = new Set(FIGHTER_ROSTER.map((f) => f.skill1.name));
  const skill2Names = new Set(FIGHTER_ROSTER.map((f) => f.skill2.name));
  const ultNames = new Set(FIGHTER_ROSTER.map((f) => f.ultimate.name));
  assert.equal(skill1Names.size, 10);
  assert.equal(skill2Names.size, 10);
  assert.equal(ultNames.size, 10);

  // Spot-check specific requested physical traits
  assert.equal(getFighterSpec('chi_nho').gender, 'female');
  assert.equal(getFighterSpec('chi_nho').heightCm, 160);
  assert.equal(getFighterSpec('chi_nho').build, 'muscular');
  assert.equal(getFighterSpec('thu_nginh').heightCm, 180);
  assert.equal(getFighterSpec('chanh_tho').heightCm, 170);
  assert.equal(getFighterSpec('bo_khang').hasGlasses, true);
  assert.equal(getFighterSpec('bo_khang').heightCm, 165);
  assert.equal(getFighterSpec('james_jesp').hasGlasses, true);
  assert.equal(getFighterSpec('dat_mit').heightCm, 173);
  assert.equal(getFighterSpec('than_lan').heightCm, 179);
  assert.equal(getFighterSpec('o_chan').heightCm, 160);
  assert.equal(getFighterSpec('o_chan').hasGlasses, true);
  assert.equal(getFighterSpec('lay').build, 'chubby');
  assert.equal(getFighterSpec('lay').hasGlasses, true);
});

test('movement, jump physics, gravity, and arena wall clamping work cleanly', () => {
  const state = createMatchState('chanh_tho', 'thu_nginh');
  state.phase = 'fighting';
  const startX = state.fighters[0].x;

  // Move right for 0.25s
  for (let i = 0; i < 15; i++) {
    stepMatch(state, [{ ...emptyInput(), right: true }, emptyInput()], 1 / 60);
  }
  assert.ok(state.fighters[0].x > startX + 60, 'Fighter should move right');

  // Jump takeoff leaves ground and returns to GROUND_Y
  stepMatch(state, [{ ...emptyInput(), jump: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 6; i++) {
    stepMatch(state, [{ ...emptyInput(), jump: true }, emptyInput()], 1 / 60);
  }
  assert.ok(state.fighters[0].y < GROUND_Y - 20, 'Fighter should be airborne');

  for (let i = 0; i < 60; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.fighters[0].y, GROUND_Y);
  assert.equal(state.fighters[0].grounded, true);

  // Wall clamp
  state.fighters[0].x = ARENA_LEFT - 100;
  stepMatch(state, [{ ...emptyInput(), left: true }, emptyInput()], 1 / 60);
  assert.ok(state.fighters[0].x >= ARENA_LEFT);

  state.fighters[1].x = ARENA_RIGHT + 100;
  stepMatch(state, [emptyInput(), { ...emptyInput(), right: true }], 1 / 60);
  assert.ok(state.fighters[1].x <= ARENA_RIGHT);
});

test('blocking significantly reduces incoming melee damage', () => {
  const unblocked = createMatchState('chi_nho', 'bo_khang');
  unblocked.phase = 'fighting';
  unblocked.fighters[0].x = 500;
  unblocked.fighters[1].x = 565;

  stepMatch(unblocked, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 15; i++) {
    stepMatch(unblocked, [emptyInput(), emptyInput()], 1 / 60);
  }
  const fullDamage = unblocked.fighters[1].maxHp - unblocked.fighters[1].hp;
  assert.ok(fullDamage >= 8, `Expected unblocked damage >= 8, got ${fullDamage}`);

  const blocked = createMatchState('chi_nho', 'bo_khang');
  blocked.phase = 'fighting';
  blocked.fighters[0].x = 500;
  blocked.fighters[1].x = 565;
  stepMatch(blocked, [{ ...emptyInput(), attack: true }, { ...emptyInput(), block: true }], 1 / 60);
  for (let i = 0; i < 15; i++) {
    stepMatch(blocked, [emptyInput(), { ...emptyInput(), block: true }], 1 / 60);
  }
  const blockedDamage = blocked.fighters[1].maxHp - blocked.fighters[1].hp;
  assert.ok(blockedDamage < fullDamage, `Blocked damage (${blockedDamage}) should be less than ${fullDamage}`);
});

test('every fighter skill1, skill2, and ultimate executes cleanly and produces distinct effects', () => {
  for (const spec of FIGHTER_ROSTER) {
    const state = createMatchState(spec.id, 'bo_khang');
    state.phase = 'fighting';
    state.fighters[0].x = 460;
    state.fighters[1].x = 620;
    state.fighters[0].energy = 100;

    // Trigger Skill 1
    stepMatch(state, [{ ...emptyInput(), skill1: true }, emptyInput()], 1 / 60);
    assert.ok(state.fighters[0].cdSkill1 > 0, `${spec.name} skill1 should enter cooldown`);

    // Let simulation run briefly
    for (let i = 0; i < 45; i++) {
      stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
    }

    // Trigger Skill 2
    state.fighters[0].action = 'idle';
    state.fighters[0].actionTimer = 0;
    state.fighters[0].cdSkill2 = 0;
    state.fighters[0].hp = 60;
    stepMatch(state, [{ ...emptyInput(), skill2: true }, emptyInput()], 1 / 60);
    assert.ok(state.fighters[0].cdSkill2 > 0, `${spec.name} skill2 should enter cooldown`);
    if (spec.id === 'lay') {
      assert.ok(state.fighters[0].hp > 60, 'Lay yoga skill2 should heal');
      assert.ok(state.fighters[0].reflectTimer > 0, 'Lay yoga skill2 should enable reflect');
    }
    if (spec.id === 'bu_ngao') {
      assert.equal(state.fighters[0].specialForm, 'tire');
    }
    if (spec.id === 'dat_mit') {
      assert.equal(state.fighters[0].specialForm, 'grandpa');
    }

    // Trigger Ultimate
    state.hitstopTimer = 0;
    state.fighters[0].action = 'idle';
    state.fighters[0].actionTimer = 0;
    state.fighters[0].energy = 100;
    stepMatch(state, [{ ...emptyInput(), ult: true }, emptyInput()], 1 / 60);
    assert.equal(state.fighters[0].energy, 0, `${spec.name} ult should spend 100 energy`);
    assert.ok(state.ultFlashTimer > 0, `${spec.name} ult should trigger ult flash`);

    if (spec.id === 'james_jesp') {
      assert.equal(spec.skill1.name, 'Đi Lồm');
      assert.equal(spec.skill2.name, 'E đặt vé r anh ơi');
      assert.equal(spec.ultimate.name, 'Tới ngày');
      for (let i = 0; i < 60; i++) {
        stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
      }
      assert.equal(state.fighters[0].specialForm, 'princess', 'James Jesp ult should transform into princess');
      assert.ok(state.projectiles.some((p) => p.kind === 'bubble_orb'), 'James Jesp ult should spawn bubble orbs');
    }
  }
});

test('KO triggers round win and 2 wins finish the Best-of-3 match', () => {
  const state = createMatchState('than_lan', 'o_chan');
  state.phase = 'fighting';
  state.fighters[0].x = 500;
  state.fighters[1].x = 560;
  state.fighters[1].hp = 5;

  // Land finishing punch
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 20; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.fighters[1].hp, 0);
  assert.equal(state.wins[0], 1);
  assert.equal(state.phase, 'round_end');

  // Advance past round_end into round 2
  for (let i = 0; i < 160; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.round, 2);
  assert.equal(state.phase, 'countdown');

  // Simulate round 2 KO
  state.phase = 'fighting';
  state.fighters[0].x = 500;
  state.fighters[1].x = 560;
  state.fighters[1].hp = 5;
  stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 180; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.wins[0], 2);
  assert.equal(state.phase, 'match_end');
  assert.equal(state.winnerSlot, 0);
});

test('room code generation and normalization obey strict rules', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 5);
  assert.equal(isValidRoomCode(code), true);
  assert.equal(normalizeRoomCode(' tga-99! '), 'TGA99');
  assert.equal(isValidRoomCode('AB'), false);
});

test('equal projectiles cancel out, stronger piercing skills overwhelm weaker ones, and melee clashes recoil both', () => {
  // 1. Equal projectiles neutralize each other
  const eq = createMatchState('chi_nho', 'james_jesp');
  eq.phase = 'fighting';
  eq.fighters[0].x = 400;
  eq.fighters[1].x = 1200;
  eq.projectiles.push(
    {
      id: 101, ownerSlot: 0, kind: 'scissor_wave', x: 780, y: 490, vx: 500, vy: 0,
      radius: 34, damage: 12, knockbackX: 200, knockbackY: -100, ttl: 1, maxTtl: 1,
      piercing: false, dotInterval: 0, dotTimer: 0, color: '#F43F5E', hitSlots: [],
    },
    {
      id: 102, ownerSlot: 1, kind: 'lie_bubble', x: 820, y: 490, vx: -500, vy: 0,
      radius: 34, damage: 12, knockbackX: -200, knockbackY: -100, ttl: 1, maxTtl: 1,
      piercing: false, dotInterval: 0, dotTimer: 0, color: '#8B5CF6', hitSlots: [],
    }
  );
  const eqEvents = stepMatch(eq, [emptyInput(), emptyInput()], 1 / 60);
  assert.equal(eq.projectiles.length, 0, 'Equal opposing projectiles should cancel out');
  assert.ok(eqEvents.some((e) => e.type === 'clash'), 'Clash event should be emitted');

  // 2. Strong piercing skill breaks weaker projectile and loses damage
  const unequal = createMatchState('chi_nho', 'bo_khang');
  unequal.phase = 'fighting';
  unequal.fighters[0].x = 300;
  unequal.fighters[1].x = 1300;
  unequal.projectiles.push(
    {
      id: 201, ownerSlot: 0, kind: 'mega_scissor', x: 780, y: 490, vx: 500, vy: 0,
      radius: 74, damage: 34, knockbackX: 400, knockbackY: -200, ttl: 1, maxTtl: 1,
      piercing: true, dotInterval: 0, dotTimer: 0, color: '#E11D48', hitSlots: [],
    },
    {
      id: 202, ownerSlot: 1, kind: 'lottery_ticket', x: 820, y: 490, vx: -400, vy: 0,
      radius: 26, damage: 6, knockbackX: -120, knockbackY: -80, ttl: 1, maxTtl: 1,
      piercing: false, dotInterval: 0, dotTimer: 0, color: '#FDE047', hitSlots: [],
    }
  );
  stepMatch(unequal, [emptyInput(), emptyInput()], 1 / 60);
  assert.equal(unequal.projectiles.length, 1, 'Stronger projectile should survive weaker one');
  assert.equal(unequal.projectiles[0].id, 201);
  assert.ok(unequal.projectiles[0].damage < 34, 'Stronger projectile should lose power after clashing');

  // 3. Wind gust clears fart_cloud immediately
  const wind = createMatchState('chanh_tho', 'thu_nginh');
  wind.phase = 'fighting';
  wind.fighters[0].x = 300;
  wind.fighters[1].x = 1300;
  wind.projectiles.push(
    {
      id: 301, ownerSlot: 0, kind: 'wind_gust', x: 780, y: 500, vx: 600, vy: 0,
      radius: 36, damage: 12, knockbackX: 250, knockbackY: -100, ttl: 1, maxTtl: 1,
      piercing: false, dotInterval: 0, dotTimer: 0, color: '#E0F2FE', hitSlots: [],
    },
    {
      id: 302, ownerSlot: 1, kind: 'fart_cloud', x: 820, y: 500, vx: -100, vy: 0,
      radius: 62, damage: 5, knockbackX: -100, knockbackY: -50, ttl: 3, maxTtl: 3,
      piercing: true, dotInterval: 0.5, dotTimer: 0, color: '#84CC16', hitSlots: [],
    }
  );
  stepMatch(wind, [emptyInput(), emptyInput()], 1 / 60);
  assert.ok(!wind.projectiles.some((p) => p.kind === 'fart_cloud'), 'Wind gust should clear fart cloud');

  // 4. Simultaneous melee swings clash and cancel both hits
  const melee = createMatchState('chi_nho', 'bo_khang');
  melee.phase = 'fighting';
  melee.fighters[0].x = 760;
  melee.fighters[1].x = 830;
  melee.fighters[0].facing = 1;
  melee.fighters[1].facing = -1;
  melee.fighters[0].action = 'attack';
  melee.fighters[0].actionDuration = 0.24;
  melee.fighters[0].actionTimer = 0.16;
  melee.fighters[1].action = 'attack';
  melee.fighters[1].actionDuration = 0.24;
  melee.fighters[1].actionTimer = 0.16;
  const meleeEvents = stepMatch(melee, [emptyInput(), emptyInput()], 1 / 60);
  assert.ok(meleeEvents.some((e) => e.type === 'clash'), 'Melee clash should emit clash event');
  assert.equal(melee.fighters[0].hp, melee.fighters[0].maxHp, 'Clashed melee should deal no damage to P1');
  assert.equal(melee.fighters[1].hp, melee.fighters[1].maxHp, 'Clashed melee should deal no damage to P2');
  assert.ok(melee.fighters[0].vx < 0 && melee.fighters[1].vx > 0, 'Clashed fighters should recoil away');
});
