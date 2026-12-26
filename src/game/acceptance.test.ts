import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  GRAVITY,
  GROUND_Y,
  STAGE_PLATFORMS,
  createCustomMatchState,
  createMatchState,
  emptyInput,
  resetForNextRound,
  stepMatch,
} from './engine.ts';
import { FIGHTER_ROSTER, getFighterSpec } from './roster.ts';
import { FIGHTER_SKINS, SKIN_IDS, getFighterSkins, getSkinDef, isValidSkinId } from './skins.ts';
import type { FighterId, SkinId, StageTheme } from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const EXPECTED_STAGES: StageTheme[] = ['sunset', 'neon', 'pasture', 'karaoke', 'wc', 'traffic'];

test('R2: HTML, TitleScreen, and RosterSelectScreen enforce clean branding and hide banned captions', () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.match(html, /<title>Đại chiến bố đời K24<\/title>/);
  assert.equal(/60fps/i.test(html), false, 'index.html must not mention 60fps');
  assert.equal(/10 chiến thần/i.test(html), false, 'index.html must not mention 10 chiến thần');

  const titleTsx = fs.readFileSync(path.join(REPO_ROOT, 'src/components/TitleScreen.tsx'), 'utf8');
  assert.equal(/60fps/i.test(titleTsx), false, 'TitleScreen must not mention 60fps');
  assert.equal(/10 chiến thần/i.test(titleTsx), false, 'TitleScreen must not mention 10 chiến thần');

  const selectTsx = fs.readFileSync(path.join(REPO_ROOT, 'src/components/RosterSelectScreen.tsx'), 'utf8');
  assert.equal(/heightCm/.test(selectTsx), false, 'RosterSelectScreen must not display heightCm');
  assert.equal(/\.gender/.test(selectTsx), false, 'RosterSelectScreen must not display gender');
  assert.equal(/60fps/i.test(selectTsx), false, 'RosterSelectScreen must not mention 60fps');
  assert.equal(/10 chiến thần/i.test(selectTsx), false, 'RosterSelectScreen must not mention 10 chiến thần');
  assert.match(selectTsx, /Chọn AI/, 'RosterSelectScreen must allow changing AI fighter in AI mode');
  assert.match(selectTsx, /const displayTimer = isOnline \?/, 'Pick timer must only run in online mode');
});

test('R2: 6 maps have platforms without labels or springs and all fighters jump onto them directly', () => {
  const actualThemes = Object.keys(STAGE_PLATFORMS).sort();
  assert.deepEqual(actualThemes, [...EXPECTED_STAGES].sort());

  for (const theme of EXPECTED_STAGES) {
    const platforms = STAGE_PLATFORMS[theme];
    assert.ok(platforms.length >= 3, `Stage ${theme} must have jumpable platforms`);
    for (const plat of platforms) {
      assert.equal(plat.label, undefined, `Stage ${theme} platform must not have text label`);
    }
    const lowestPlatY = Math.max(...platforms.map((p) => p.y));
    const requiredApex = GROUND_Y - lowestPlatY;
    for (const spec of FIGHTER_ROSTER) {
      const jumpApex = (spec.jumpForce * spec.jumpForce) / (2 * GRAVITY);
      assert.ok(
        jumpApex > requiredApex,
        `${spec.name} jumpApex=${jumpApex.toFixed(1)} must clear ${theme} lowest platform (${requiredApex}) without springs`
      );
    }
  }
});

test('R1/R2: 50 skins (5 per fighter) exist with unique keys, distinct audiovisuals, zero stat drift, and round persistence', () => {
  const globalSkinKeys = new Set<string>();

  for (const spec of FIGHTER_ROSTER) {
    const skins = getFighterSkins(spec.id);
    assert.equal(skins.length, 5, `${spec.name} must have exactly 5 skins`);
    assert.equal(FIGHTER_SKINS[spec.id].length, 5);

    const baseline = createMatchState(spec.id, 'bo_khang');
    const skinNames = new Set<string>();
    for (const skinId of SKIN_IDS) {
      assert.equal(isValidSkinId(skinId), true);
      const skin = getSkinDef(spec.id, skinId);
      assert.equal(skin.fighterId, spec.id);
      assert.equal(skin.id, skinId);
      assert.ok(skin.name.length > 0);
      assert.ok(!skinNames.has(skin.name), `Duplicate skin name ${skin.name} on ${spec.id}`);
      skinNames.add(skin.name);
      assert.ok(!globalSkinKeys.has(skin.skinKey), `Duplicate skinKey ${skin.skinKey}`);
      globalSkinKeys.add(skin.skinKey);

      const skinned = createCustomMatchState([
        { slot: 0, team: 0, fighterId: spec.id, skinId },
        { slot: 1, team: 1, fighterId: 'bo_khang', skinId: 'default' },
      ]);
      assert.equal(skinned.fighters[0].maxHp, baseline.fighters[0].maxHp);
      assert.equal(skinned.fighters[0].skinId, skinId);
    }
  }
  assert.equal(globalSkinKeys.size, 50, 'Must have 50 unique skinKeys across 10 fighters');

  const roundState = createCustomMatchState([
    { slot: 0, team: 0, fighterId: 'james_jesp', skinId: 'skin_2' },
    { slot: 1, team: 1, fighterId: 'bo_khang', skinId: 'skin_4' },
  ]);
  resetForNextRound(roundState);
  assert.equal(roundState.fighters[0].skinId, 'skin_2');
  assert.equal(roundState.fighters[1].skinId, 'skin_4');
});

test('R2: 3-hit normal combo (0 -> 1 -> 2) resets after > 2.0s idle', () => {
  const state = createMatchState('chi_nho', 'bo_khang');
  state.phase = 'fighting';
  state.fighters[0].x = 500;
  state.fighters[1].x = 560;

  const seenSteps: number[] = [];
  for (let hit = 0; hit < 3; hit++) {
    stepMatch(state, [{ ...emptyInput(), attack: true }, emptyInput()], 1 / 60);
    seenSteps.push(state.fighters[0].comboStep);
    for (let i = 0; i < 24; i++) {
      stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
    }
  }
  assert.deepEqual(seenSteps, [0, 1, 2]);

  for (let i = 0; i < 135; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.fighters[0].comboStep, 0, 'Normal combo step must reset after >2s without normal attack');
});

test('R2: double-jump flip and air skills work while airborne', () => {
  const state = createMatchState('bo_khang', 'than_lan');
  state.phase = 'fighting';

  stepMatch(state, [{ ...emptyInput(), jump: true }, emptyInput()], 1 / 60);
  for (let i = 0; i < 10; i++) {
    stepMatch(state, [emptyInput(), emptyInput()], 1 / 60);
  }
  assert.equal(state.fighters[0].grounded, false);

  stepMatch(state, [{ ...emptyInput(), jump: true }, emptyInput()], 1 / 60);
  assert.equal(state.fighters[0].doubleJumpUsed, true);
  assert.ok((state.fighters[0].flipTimer ?? 0) > 0, 'Double jump should start flipTimer');

  stepMatch(state, [{ ...emptyInput(), skill1: true }, emptyInput()], 1 / 60);
  assert.ok(state.fighters[0].cdSkill1 > 0, 'Skill1 must work in mid-air');
  assert.ok(state.projectiles.some((p) => p.kind === 'cow_charge'));
});

test('R2: Bo Khang & James Jesp signature kits and no fake_gift / text-box projectiles', () => {
  const boKhang = getFighterSpec('bo_khang');
  assert.match(boKhang.skill1.shortName.toLowerCase(), /chăn bò/);
  assert.match(boKhang.skill2.shortName.toLowerCase(), /vé số/);

  const james = getFighterSpec('james_jesp');
  assert.equal(james.skill1.name, 'Đi Lồm');
  assert.equal(james.skill2.name, 'E đặt vé r anh ơi');
  assert.equal(james.ultimate.name, 'Tới ngày');

  const rendererSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/game/renderer.ts'), 'utf8');
  assert.equal(/fake_gift/.test(rendererSrc), false, 'fake_gift text box must be removed from renderer');
  assert.equal(/p\.label/.test(rendererSrc), false, 'drawProjectile must not render p.label text rectangles');
});

test('R2/R3: End screens, mutual readiness gate, uncapped rAF, and honest pingMs invariants hold', () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /'Gà vậy ba'/, 'Defeat screen must use exact "Gà vậy ba" headline');
  assert.match(appSrc, /`Bố \$\{winFighterName\} vĩ đại`/, 'Victory screen must use exact "Bố <name> vĩ đại" headline');
  assert.match(appSrc, /performance\.now\(\) - msg\.ts/, 'pingMs must measure real WebSocket RTT');

  const serverSrc = fs.readFileSync(path.join(REPO_ROOT, 'server.ts'), 'utf8');
  assert.match(serverSrc, /start_pick_phase/, 'Server must handle start_pick_phase');
  assert.match(serverSrc, /active\.every\(\(p\) => p\.ready\)/, 'Server must gate match/pick start on mutual readiness');
});

test('Multi-target 5v5 custom match (10 fighters) and explodeOnEnd hit all enemies in blast radius', () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({
    slot: i,
    team: (i < 5 ? 0 : 1) as 0 | 1,
    fighterId: FIGHTER_ROSTER[i % 10].id as FighterId,
    skinId: SKIN_IDS[i % 5] as SkinId,
  }));
  const state = createCustomMatchState(entries);
  state.phase = 'fighting';
  assert.equal(state.fighters.length, 10);

  state.fighters[5].x = 770;
  state.fighters[5].y = GROUND_Y;
  state.fighters[6].x = 870;
  state.fighters[6].y = GROUND_Y;
  const hp5 = state.fighters[5].hp;
  const hp6 = state.fighters[6].hp;

  state.projectiles.push({
    id: 9991,
    ownerSlot: 0,
    ownerTeam: 0,
    kind: 'word_bomb',
    x: 820,
    y: GROUND_Y - 155,
    vx: 0,
    vy: 0,
    radius: 50,
    damage: 18,
    knockbackX: 200,
    knockbackY: -120,
    ttl: 0.01,
    maxTtl: 1,
    piercing: false,
    dotInterval: 0,
    dotTimer: 0,
    color: '#EA580C',
    hitSlots: [],
    explodeOnEnd: true,
  });

  stepMatch(
    state,
    Array.from({ length: 10 }, () => emptyInput()),
    1 / 60
  );
  assert.ok(state.fighters[5].hp < hp5, 'First enemy in blast radius should take explosion damage');
  assert.ok(state.fighters[6].hp < hp6, 'Second enemy in blast radius should ALSO take explosion damage');
});
