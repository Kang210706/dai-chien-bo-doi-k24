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
