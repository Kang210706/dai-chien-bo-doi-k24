import { getFighterSpec } from './roster.ts';
import { isValidSkinId } from './skins.ts';
import type {
  ArenaItem,
  ComicCallout,
  FighterId,
  FighterState,
  InputState,
  ItemKind,
  MatchEvent,
  MatchEventType,
  MatchState,
  ProjectileKind,
  ProjectileState,
  SkinId,
  StageHazard,
  StageTheme,
} from './types.ts';

export const ARENA_WIDTH = 1700;
export const ARENA_LEFT = 80;
export const ARENA_RIGHT = 1620;
export const GROUND_Y = 560;
// Tuned so every fighter (jumpForce >= 660) reaches >= 143px apex and clears every platform directly without bounce pads
export const GRAVITY = 1520;
export const ROUND_DURATION = 99;
export const WINS_NEEDED = 2;

export interface ArenaPlatform {
  x: number;
  y: number;
  w: number;
  label?: string;
}

export const STAGE_PLATFORMS: Record<StageTheme, ArenaPlatform[]> = {
  sunset: [
    { x: 220, y: 452, w: 260 },
    { x: 1220, y: 452, w: 260 },
    { x: 690, y: 348, w: 320 },
  ],
  neon: [
    { x: 170, y: 458, w: 230 },
    { x: 1300, y: 458, w: 230 },
    { x: 460, y: 356, w: 270 },
    { x: 970, y: 356, w: 270 },
  ],
  pasture: [
    { x: 350, y: 456, w: 340 },
    { x: 1010, y: 456, w: 340 },
    { x: 720, y: 350, w: 260 },
  ],
  karaoke: [
    { x: 170, y: 462, w: 220 },
    { x: 560, y: 448, w: 580 },
    { x: 1310, y: 462, w: 220 },
    { x: 730, y: 342, w: 240 },
  ],
  wc: [
    { x: 200, y: 454, w: 300 },
    { x: 640, y: 454, w: 420 },
    { x: 1200, y: 454, w: 300 },
    { x: 320, y: 350, w: 240 },
    { x: 1140, y: 350, w: 240 },
  ],
  traffic: [
    { x: 160, y: 464, w: 290 },
    { x: 620, y: 452, w: 440 },
    { x: 1230, y: 464, w: 290 },
    { x: 430, y: 348, w: 840 },
  ],
};

export function getStagePlatforms(theme: StageTheme = 'sunset'): ArenaPlatform[] {
  return STAGE_PLATFORMS[theme] ?? STAGE_PLATFORMS.sunset;
}

export const ARENA_PLATFORMS: ArenaPlatform[] = STAGE_PLATFORMS.sunset;

export function emptyInput(): InputState {
  return {
    left: false,
    right: false,
    jump: false,
    block: false,
    dash: false,
    attack: false,
    skill1: false,
    skill2: false,
    ult: false,
  };
}

function teamOf(slot: number): 0 | 1 {
  return slot % 2 === 0 ? 0 : 1;
}

function findFighterBySlot(state: MatchState, slot: number): FighterState | undefined {
  return state.fighters.find((f) => f.slot === slot);
}

function getLivingNearestOpponent(state: MatchState, self: FighterState): FighterState {
  const myTeam = self.team ?? teamOf(self.slot);
  let best: FighterState | null = null;
  let bestDist = Infinity;
  for (const f of state.fighters) {
    const t = f.team ?? teamOf(f.slot);
    if (t === myTeam || f.action === 'ko') continue;
    const d = Math.abs(f.x - self.x) + Math.abs(f.y - self.y) * 0.4;
    if (d < bestDist) {
      bestDist = d;
      best = f;
    }
  }
  return best ?? state.fighters.find((f) => (f.team ?? teamOf(f.slot)) !== myTeam) ?? self;
}

function createFighterState(
  slot: number,
  fighterId: FighterId,
  hpMultiplier = 1,
  teamSize: 1 | 2 = 1,
  teamOverride?: 0 | 1,
  spawnXOverride?: number,
  skinId?: SkinId
): FighterState {
  const spec = getFighterSpec(fighterId);
  const scaledHp = Math.max(40, Math.round(spec.maxHp * clamp(hpMultiplier, 0.5, 5)));
  const team = teamOverride ?? teamOf(slot);
  const spawnX =
    spawnXOverride ??
    (teamSize === 2
      ? slot === 0 ? 440 : slot === 2 ? 620 : slot === 1 ? 1080 : 1260
      : slot === 0 ? 580 : 1120);
  return {
    slot,
    team,
    fighterId,
    skinId: isValidSkinId(skinId) ? skinId : 'default',
    x: spawnX,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: team === 0 ? 1 : -1,
    grounded: true,
    hp: scaledHp,
    maxHp: scaledHp,
    energy: 25,
    maxEnergy: 100,
    action: 'idle',
    actionTimer: 0,
    actionDuration: 0,
    actionHitApplied: false,
    comboStep: 0,
    comboCount: 0,
    comboResetTimer: 0,
    comboChainResetTimer: 0,
    cdSkill1: 0,
    cdSkill2: 0,
    cdDash: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
    armorTimer: 0,
    reflectTimer: 0,
    speedBuffTimer: 0,
    slowTimer: 0,
    confuseTimer: 0,
    hypnotizeTimer: 0,
    specialForm: 'none',
    formTimer: 0,
    walkCycle: 0,
    squashX: 1,
    squashY: 1,
    coyoteTimer: 0,
    jumpBufferedTimer: 0,
    parryTimer: 0,
    attackBufferedTimer: 0,
    skill1BufferedTimer: 0,
    skill2BufferedTimer: 0,
    ultBufferedTimer: 0,
    doubleJumpUsed: false,
    flipTimer: 0,
    prevInput: emptyInput(),
  };
}

export function createCustomMatchState(
  entries: { slot: number; fighterId: FighterId; team: 0 | 1; skinId?: SkinId }[],
  hpMultiplier = 1
): MatchState {
  const mult = clamp(hpMultiplier, 0.5, 5);
  const t0 = entries.filter((e) => e.team === 0);
  const t1 = entries.filter((e) => e.team === 1);
  const fighters = entries.map((e) => {
    const group = e.team === 0 ? t0 : t1;
    const idx = group.indexOf(e);
    const base = e.team === 0 ? 460 : 1240;
    const step = group.length >= 4 ? 95 : 130;
    const spread = (idx - (group.length - 1) * 0.5) * step;
    return createFighterState(
      e.slot,
      e.fighterId,
      mult,
      group.length > 1 ? 2 : 1,
      e.team,
      clamp(base + spread, ARENA_LEFT + 70, ARENA_RIGHT - 70),
      e.skinId
    );
  });
  return {
    tick: 0,
    round: 1,
    maxRounds: 3,
    wins: [0, 0],
    phase: 'countdown',
    phaseTimer: 1.15,
    roundTimer: ROUND_DURATION,
    hitstopTimer: 0,
    shakeTrauma: 0,
    ultFlashTimer: 0,
    ultFlashColor: '#E11D48',
    ultBannerText: '',
    ultBannerSlot: 0,
    winnerSlot: null,
    roundWinnerSlot: null,
    hpMultiplier: mult,
    teamSize: fighters.length > 2 ? 2 : 1,
    items: [],
    itemSpawnTimer: 8.5,
    hazard: null,
    hazardCooldown: 12.5,
    crowdExcitement: 0.15,
    lastHitZoomTimer: 0,
    lastHitFocusX: ARENA_WIDTH / 2,
    fighters,
    projectiles: [],
    callouts: [],
    events: [],
    nextEntityId: 1,
    damageDealt: [0, 0],
    maxCombo: [0, 0],
  };
}

export function createMatchState(
  p1Id: FighterId,
  p2Id: FighterId,
  hpMultiplier = 1,
  extra2v2Ids?: [FighterId, FighterId],
  skinMap?: Partial<Record<number, SkinId>>
): MatchState {
  const mult = clamp(hpMultiplier, 0.5, 5);
  const teamSize: 1 | 2 = extra2v2Ids ? 2 : 1;
  const fighters = extra2v2Ids
    ? [
        createFighterState(0, p1Id, mult, 2, undefined, undefined, skinMap?.[0]),
        createFighterState(1, p2Id, mult, 2, undefined, undefined, skinMap?.[1]),
        createFighterState(2, extra2v2Ids[0], mult, 2, undefined, undefined, skinMap?.[2]),
        createFighterState(3, extra2v2Ids[1], mult, 2, undefined, undefined, skinMap?.[3]),
      ]
    : [
        createFighterState(0, p1Id, mult, 1, undefined, undefined, skinMap?.[0]),
        createFighterState(1, p2Id, mult, 1, undefined, undefined, skinMap?.[1]),
      ];
  return {
    tick: 0,
    round: 1,
    maxRounds: 3,
    wins: [0, 0],
    phase: 'countdown',
    phaseTimer: 1.15,
    roundTimer: ROUND_DURATION,
    hitstopTimer: 0,
    shakeTrauma: 0,
    ultFlashTimer: 0,
    ultFlashColor: '#E11D48',
    ultBannerText: '',
    ultBannerSlot: 0,
    winnerSlot: null,
    roundWinnerSlot: null,
    hpMultiplier: mult,
    teamSize,
    items: [],
    itemSpawnTimer: 8.5,
    hazard: null,
    hazardCooldown: 12.5,
    crowdExcitement: 0.15,
    lastHitZoomTimer: 0,
    lastHitFocusX: ARENA_WIDTH / 2,
    fighters,
    projectiles: [],
    callouts: [],
    events: [],
    nextEntityId: 1,
    damageDealt: [0, 0],
    maxCombo: [0, 0],
  };
}

export function resetForNextRound(state: MatchState): void {
  const mult = state.hpMultiplier ?? 1;
  const t0 = state.fighters.filter((f) => (f.team ?? teamOf(f.slot)) === 0);
  const t1 = state.fighters.filter((f) => (f.team ?? teamOf(f.slot)) === 1);
  const nextFighters = state.fighters.map((oldF) => {
    const team = oldF.team ?? teamOf(oldF.slot);
    const group = team === 0 ? t0 : t1;
    const idx = group.indexOf(oldF);
    const base = team === 0 ? 460 : 1240;
    const step = group.length >= 4 ? 95 : 130;
    const spread = (idx - (group.length - 1) * 0.5) * step;
    const prevEnergy = Math.min(40, Math.round(oldF.energy * 0.45));
    const nf = createFighterState(
      oldF.slot,
      oldF.fighterId,
      mult,
      group.length > 1 ? 2 : 1,
      team,
      clamp(base + spread, ARENA_LEFT + 70, ARENA_RIGHT - 70),
      oldF.skinId
    );
    nf.energy = Math.max(25, prevEnergy);
    return nf;
  });
  state.fighters = nextFighters;
  state.projectiles = [];
  state.callouts = [];
  state.items = [];
  state.itemSpawnTimer = 8.5;
  state.hazard = null;
  state.hazardCooldown = 12.5;
  state.crowdExcitement = 0.2;
  state.lastHitZoomTimer = 0;
  state.roundTimer = ROUND_DURATION;
  state.phase = 'countdown';
  state.phaseTimer = 1.15;
  state.roundWinnerSlot = null;
  state.hitstopTimer = 0;
  state.shakeTrauma = 0;
  state.ultFlashTimer = 0;
  emitEvent(state, 'round_start', ARENA_WIDTH / 2, GROUND_Y - 120);
}

function emitEvent(
  state: MatchState,
  type: MatchEventType,
  x: number,
  y: number,
  slot?: number,
  color?: string,
  intensity = 1,
  actor?: FighterState
): void {
  const source = actor ?? (slot !== undefined ? findFighterBySlot(state, slot) : undefined);
  state.events.push({
    id: state.nextEntityId++,
    type,
    x,
    y,
    slot,
    fighterId: source?.fighterId,
    skinId: source ? (source.skinId ?? 'default') : undefined,
    color,
    intensity,
  });
}

function addCallout(
  state: MatchState,
  x: number,
  y: number,
  text: string,
  color: string,
  ttl = 0.85,
  scale = 1
): void {
  // Keep screen ultra-clean: max 3 short floating pills, always high above heads & staggered!
  if (state.callouts.length >= 3) {
    state.callouts.shift();
  }
  let targetY = Math.min(y - 36, GROUND_Y - 195);
  for (const existing of state.callouts) {
    if (Math.abs(existing.x - x) < 150 && Math.abs(existing.y - targetY) < 34) {
      targetY = existing.y - 36;
    }
  }
  const c: ComicCallout = {
    id: state.nextEntityId++,
    x,
    y: targetY,
    text,
    color,
    ttl: Math.min(ttl, 0.95),
    maxTtl: Math.min(ttl, 0.95),
    scale,
  };
  state.callouts.push(c);
}

function spawnProjectile(
  state: MatchState,
  opts: Omit<ProjectileState, 'id' | 'maxTtl' | 'hitSlots' | 'dotTimer'>
): void {
  if (state.projectiles.length >= 36) {
    state.projectiles.shift();
  }
  state.projectiles.push({
    ...opts,
    ownerTeam: opts.ownerTeam ?? findFighterBySlot(state, opts.ownerSlot)?.team ?? teamOf(opts.ownerSlot),
    id: state.nextEntityId++,
    maxTtl: opts.ttl,
    hitSlots: [],
    dotTimer: 0,
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function applyDamage(
  state: MatchState,
  attackerSlot: number,
  defender: FighterState,
  rawDamage: number,
  knockbackX: number,
  knockbackY: number,
  heavy = false,
  extra?: { slow?: number; confuse?: number; hypnotize?: number; guardBreak?: boolean; callout?: string; color?: string }
): boolean {
  if (defender.action === 'ko' || state.phase !== 'fighting') return false;
  if (defender.invulnTimer > 0) return false;

  const attacker = findFighterBySlot(state, attackerSlot) ?? state.fighters[0];
  const atkTeam = attacker.team ?? teamOf(attackerSlot);
  const defTeam = defender.team ?? teamOf(defender.slot);
  if (atkTeam === defTeam) return false;

  const isBlocking = defender.action === 'block' && defender.grounded && !extra?.guardBreak;
  const hasArmor = defender.armorTimer > 0 && !extra?.guardBreak;

  let finalDamage = Math.round(rawDamage);
  if (isBlocking) {
    const isParry = (defender.parryTimer ?? 0) > 0;
    if (isParry) {
      finalDamage = 0;
      defender.energy = clamp(defender.energy + 14, 0, defender.maxEnergy);
      defender.vx = Math.sign(knockbackX || attacker.facing) * 70;
      attacker.vx = -Math.sign(knockbackX || attacker.facing) * 140;
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.04);
      state.shakeTrauma = clamp(state.shakeTrauma + 0.25, 0, 1);
      emitEvent(state, 'reflect', defender.x, defender.y - 78, defender.slot, '#38BDF8', 1.25);
      addCallout(state, defender.x, defender.y - 155, 'CHẶN!', '#38BDF8', 0.8, 1.05);
      return true;
    }
    finalDamage = Math.max(1, Math.round(rawDamage * 0.28));
    defender.vx = Math.sign(knockbackX || attacker.facing) * Math.min(220, Math.abs(knockbackX) * 0.35);
    defender.energy = clamp(defender.energy + 6, 0, defender.maxEnergy);
    attacker.energy = clamp(attacker.energy + 4, 0, attacker.maxEnergy);
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.025);
    emitEvent(state, 'block', defender.x, defender.y - 75, defender.slot, '#38BDF8', 0.8);
    addCallout(state, defender.x, defender.y - 140, 'ĐỠ!', '#38BDF8', 0.6, 0.9);
  } else {
    defender.hp = Math.max(0, defender.hp - finalDamage);
    state.damageDealt[atkTeam] += finalDamage;
    if (attacker.action !== 'ult') {
      attacker.energy = clamp(attacker.energy + (heavy ? 12 : 8), 0, attacker.maxEnergy);
    }
    defender.energy = clamp(defender.energy + (heavy ? 10 : 6), 0, defender.maxEnergy);

    attacker.comboCount += 1;
    attacker.comboResetTimer = 1.85;
    if (attacker.comboCount > state.maxCombo[atkTeam]) {
      state.maxCombo[atkTeam] = attacker.comboCount;
    }

    defender.hitFlashTimer = 0.09;
    defender.squashX = 1.24;
    defender.squashY = 0.8;

    if (!hasArmor) {
      defender.vx = knockbackX;
      if (knockbackY < 0) {
        defender.vy = knockbackY;
        defender.grounded = false;
      }
      defender.action = 'hurt';
      defender.actionDuration = heavy ? 0.34 : 0.2;
      defender.actionTimer = defender.actionDuration;
    }

    if (extra?.slow) {
      defender.slowTimer = Math.max(defender.slowTimer, extra.slow);
    }
    if (extra?.confuse) {
      defender.confuseTimer = Math.max(defender.confuseTimer, extra.confuse);
    }
    if (extra?.hypnotize) {
      defender.hypnotizeTimer = Math.max(defender.hypnotizeTimer ?? 0, extra.hypnotize);
    }

    state.hitstopTimer = Math.max(state.hitstopTimer, heavy ? 0.04 : 0.02);
    state.shakeTrauma = clamp(state.shakeTrauma + (heavy ? 0.52 : 0.22), 0, 1);
    if (heavy || attacker.comboCount >= 3) {
      state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + (heavy ? 0.45 : 0.25));
    }

    emitEvent(
      state,
      heavy ? 'hit_heavy' : 'hit_light',
      defender.x,
      defender.y - 75,
      defender.slot,
      extra?.color ?? (heavy ? '#F97316' : '#FACC15'),
      heavy ? 1.4 : 0.9,
      attacker
    );

    if (extra?.callout) {
      addCallout(state, defender.x, defender.y - 150, extra.callout, extra.color ?? '#FACC15', 0.95, heavy ? 1.15 : 0.95);
    } else if (finalDamage >= 14) {
      addCallout(state, defender.x, defender.y - 145, `-${finalDamage}!`, '#EF4444', 0.85, 1.1);
    }

    if (defender.hp <= 0) {
      triggerKO(state, attackerSlot, defender);
    }
    return true;
  }

  defender.hp = Math.max(0, defender.hp - finalDamage);
  state.damageDealt[atkTeam] += finalDamage;
  if (defender.hp <= 0) {
    triggerKO(state, attackerSlot, defender);
  }
  return true;
}

function triggerKO(state: MatchState, winnerSlot: number, loser: FighterState): void {
  loser.hp = 0;
  loser.action = 'ko';
  loser.actionDuration = 1.6;
  loser.actionTimer = 1.6;
  loser.vx = -loser.facing * 420;
  loser.vy = -440;
  loser.grounded = false;
  loser.specialForm = 'none';

  emitEvent(state, 'ko', loser.x, loser.y - 80, loser.slot, '#EF4444', 1.6);
  addCallout(state, loser.x, loser.y - 165, 'K.O.!', '#EF4444', 1.4, 1.35);
  state.crowdExcitement = 1;
  state.lastHitZoomTimer = 0.9;
  state.lastHitFocusX = loser.x;

  const loserTeam = loser.team ?? teamOf(loser.slot);
  const loserTeamStillAlive = state.fighters.some(
    (f) => (f.team ?? teamOf(f.slot)) === loserTeam && f.action !== 'ko' && f.hp > 0
  );
  if (loserTeamStillAlive) {
    return;
  }

  const winTeam: 0 | 1 = loserTeam === 0 ? 1 : 0;
  for (const f of state.fighters) {
    if ((f.team ?? teamOf(f.slot)) === winTeam && f.action !== 'ko') {
      f.action = 'victory';
      f.actionDuration = 2.0;
      f.actionTimer = 2.0;
      f.vx = 0;
    }
  }

  state.hitstopTimer = 0.08;
  state.shakeTrauma = 1;
  state.wins[winTeam] += 1;
  state.roundWinnerSlot = winTeam;
  state.phase = 'round_end';
  state.phaseTimer = 2.1;
  void winnerSlot;
}

function canAct(f: FighterState): boolean {
  return (
    f.action === 'idle' ||
    f.action === 'walk' ||
    f.action === 'jump' ||
    f.action === 'block'
  );
}

function startNormalAttack(state: MatchState, f: FighterState): void {
  // Aerial Jump Slam!
  if (!f.grounded) {
    f.comboStep = 2;
    f.comboChainResetTimer = 2.0;
    f.action = 'attack';
    f.actionDuration = 0.36;
    f.actionTimer = 0.36;
    f.actionHitApplied = false;
    f.vx = f.facing * 260;
    f.vy = Math.max(f.vy, 380);
    f.squashX = 0.86;
    f.squashY = 1.2;
    emitEvent(state, 'dash', f.x, f.y - 40, f.slot, '#38BDF8', 0.9);
    return;
  }

  // Exact 3-hit combo requested:
  // 0 = Tay trái đấm, 1 = Tay phải đấm, 2 = Chân đá lên!
  // Resets back to 0 if > 2s since last normal attack.
  if ((f.comboChainResetTimer ?? 0) <= 0) {
    f.comboStep = 0;
  } else {
    f.comboStep = (f.comboStep + 1) % 3;
  }
  f.comboChainResetTimer = 2.0;
  f.action = 'attack';
  f.actionDuration = f.comboStep === 2 ? 0.4 : f.comboStep === 1 ? 0.28 : 0.24;
  f.actionTimer = f.actionDuration;
  f.actionHitApplied = false;
  f.vx = f.facing * (f.comboStep === 2 ? 250 : f.comboStep === 1 ? 165 : 130);
  f.squashX = f.comboStep === 2 ? 1.22 : 1.14;
  f.squashY = f.comboStep === 2 ? 0.84 : 0.92;
  if (f.comboStep === 2) {
    emitEvent(state, 'dash', f.x + f.facing * 20, f.y - 60, f.slot, '#FBBF24', 0.85);
  }
}

function startSkill1(state: MatchState, f: FighterState, opp: FighterState): void {
  const spec = getFighterSpec(f.fighterId);
  f.cdSkill1 = spec.skill1.cooldown;
  f.action = 'skill1';
  f.actionHitApplied = false;
  f.squashX = 1.2;
  f.squashY = 0.85;
  // Air Skill 1 hang-time for slick aerial combos!
  if (!f.grounded) {
    f.vy = Math.min(f.vy, -135);
  }

  switch (f.fighterId) {
    case 'chi_nho': {
      f.actionDuration = 0.44;
      f.actionTimer = 0.44;
      f.vx = f.facing * 560;
      emitEvent(state, 'skill_scissor', f.x, f.y - 70, f.slot, spec.accentColor, 1.1);
      addCallout(state, f.x, f.y - 145, 'XOẸT! XOẸT!', '#F43F5E', 0.9);
      [-1, 1].forEach((lane) => {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'scissor_wave',
          x: f.x + f.facing * 52,
          y: f.y - 68 + lane * 18,
          vx: f.facing * 650,
          vy: -lane * 48,
          radius: 32,
          damage: 7,
          knockbackX: f.facing * 280,
          knockbackY: -200,
          ttl: 0.46,
          piercing: false,
          dotInterval: 0,
          color: '#F43F5E',
          secondaryColor: '#E2E8F0',
        });
      });
      break;
    }
    case 'thu_nginh': {
      f.actionDuration = 0.42;
      f.actionTimer = 0.42;
      f.vx = f.facing * 120;
      emitEvent(state, 'skill_fart', f.x, f.y - 55, f.slot, '#84CC16', 1.2);
      addCallout(state, f.x, f.y - 160, 'PFFFT~ THÚI QUÁ!', '#A3E635', 1.0);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'fart_cloud',
        x: f.x + f.facing * 75,
        y: f.y - 52,
        vx: f.facing * 260,
        vy: 0,
        radius: 64,
        damage: 5,
        knockbackX: f.facing * 130,
        knockbackY: -90,
        ttl: 3.5,
        piercing: true,
        dotInterval: 0.55,
        color: '#84CC16',
        secondaryColor: '#D9F99D',
        slowAmount: 1.3,
      });
      break;
    }
    case 'chanh_tho': {
      f.actionDuration = 0.36;
      f.actionTimer = 0.36;
      f.vx = f.facing * 800;
      f.invulnTimer = 0.18;
      f.specialForm = 'sprint';
      f.formTimer = 0.45;
      emitEvent(state, 'skill_sprint', f.x, f.y - 40, f.slot, '#38BDF8', 1.15);
      addCallout(state, f.x, f.y - 150, 'EVO SL BỨT TỐC!', '#38BDF8', 0.9);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'wind_gust',
        x: f.x + f.facing * 42,
        y: f.y - 56,
        vx: f.facing * 820,
        vy: 0,
        radius: 30,
        damage: 6,
        knockbackX: f.facing * 260,
        knockbackY: -150,
        ttl: 0.34,
        piercing: false,
        dotInterval: 0,
        color: '#E0F2FE',
        secondaryColor: '#38BDF8',
      });
      break;
    }
    case 'bo_khang': {
      f.actionDuration = 0.44;
      f.actionTimer = 0.44;
      f.vx = f.facing * 90;
      emitEvent(state, 'skill_cow', f.x, f.y - 60, f.slot, '#D97706', 1.25);
      addCallout(state, f.x, f.y - 160, 'CHĂN BÒ! RA HÚC!', '#FDE047', 1.0, 1.12);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'cow_charge',
        x: f.x + f.facing * 64,
        y: GROUND_Y - 46,
        vx: f.facing * 520,
        vy: 0,
        radius: 44,
        damage: 15,
        knockbackX: f.facing * 350,
        knockbackY: -340,
        ttl: 1.75,
        piercing: true,
        dotInterval: 0,
        color: '#D97706',
        secondaryColor: '#FFFFFF',
      });
      break;
    }
    case 'james_jesp': {
      f.actionDuration = 0.42;
      f.actionTimer = 0.42;
      f.vx = 0;
      const diLomPhrases = ['ĐI LỒM THÔI!', 'LÔM MÔ RỨA?', 'SÁNG ĐI LỒM!', 'ĐI LỒM ĐÊÊ!'];
      const chosenPhrase = diLomPhrases[state.tick % diLomPhrases.length];
      emitEvent(state, 'skill_lie', f.x, f.y - 95, f.slot, '#8B5CF6', 1.15);
      addCallout(state, f.x, f.y - 155, chosenPhrase, '#C4B5FD', 0.95, 1.02);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'lie_bubble',
        x: f.x + f.facing * 52,
        y: f.y - 84,
        vx: f.facing * 540,
        vy: -35,
        radius: 36,
        damage: 13,
        knockbackX: f.facing * 260,
        knockbackY: -180,
        ttl: 1.5,
        piercing: false,
        dotInterval: 0,
        color: '#8B5CF6',
        secondaryColor: '#FFFFFF',
        slowAmount: 1.4,
        confuseDuration: 1.5,
      });
      break;
    }
    case 'bu_ngao': {
      f.actionDuration = 0.68;
      f.actionTimer = 0.68;
      f.specialForm = 'tire';
      f.formTimer = 0.72;
      f.armorTimer = 0.58;
      f.vx = f.facing * 690;
      emitEvent(state, 'skill_tire', f.x, f.y - 45, f.slot, '#64748B', 1.2);
      addCallout(state, f.x, f.y - 140, 'BIẾN HÌNH LỐP XE!', '#CBD5E1', 0.95);
      break;
    }
    case 'dat_mit': {
      f.actionDuration = 0.52;
      f.actionTimer = 0.52;
      f.specialForm = 'grandpa';
      f.formTimer = 2.0;
      f.vx = f.facing * 180;
      emitEvent(state, 'skill_grandpa', f.x, f.y - 80, f.slot, '#D97706', 1.1);
      addCallout(state, f.x, f.y - 155, 'ÔNG NỘI ĐÂY CHÁU!', '#FCD34D', 1.0);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'milk_bottle',
        x: f.x + f.facing * 48,
        y: f.y - 90,
        vx: f.facing * 470,
        vy: -250,
        radius: 22,
        damage: 11,
        knockbackX: f.facing * 240,
        knockbackY: -220,
        ttl: 1.55,
        piercing: false,
        dotInterval: 0,
        color: '#FEF3C7',
        secondaryColor: '#38BDF8',
        gravity: 900,
        bounceGround: true,
      });
      break;
    }
    case 'than_lan': {
      f.actionDuration = 0.45;
      f.actionTimer = 0.45;
      f.vx = 0;
      emitEvent(state, 'skill_bomb', f.x, f.y - 95, f.slot, '#F97316', 1.2);
      addCallout(state, f.x, f.y - 160, 'NÓI LÀ NỔ!', '#FB923C', 0.9);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'word_bomb',
        x: f.x + f.facing * 50,
        y: f.y - 95,
        vx: f.facing * 430,
        vy: -310,
        radius: 36,
        damage: 17,
        knockbackX: f.facing * 410,
        knockbackY: -340,
        ttl: 1.3,
        piercing: false,
        dotInterval: 0,
        color: '#EA580C',
        secondaryColor: '#FEF08A',
        gravity: 980,
        explodeOnEnd: true,
      });
      break;
    }
    case 'o_chan': {
      f.actionDuration = 0.46;
      f.actionTimer = 0.46;
      f.vx = 0;
      emitEvent(state, 'skill_fangirl', f.x, f.y - 80, f.slot, '#EC4899', 1.15);
      addCallout(state, f.x, f.y - 150, 'EM ƠI LÊN ĐI!', '#F472B6', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'fangirl_rush',
        x: f.x + f.facing * 64,
        y: GROUND_Y - 56,
        vx: f.facing * 440,
        vy: 0,
        radius: 38,
        damage: 15,
        knockbackX: f.facing * 320,
        knockbackY: -260,
        ttl: 1.65,
        piercing: false,
        dotInterval: 0,
        color: '#EC4899',
        secondaryColor: '#FDE047',
      });
      break;
    }
    case 'lay': {
      f.actionDuration = 0.56;
      f.actionTimer = 0.56;
      f.specialForm = 'aerobics';
      f.formTimer = 0.65;
      f.vx = f.facing * 490;
      f.vy = -210;
      f.grounded = false;
      emitEvent(state, 'skill_aerobics', f.x, f.y - 70, f.slot, '#14B8A6', 1.15);
      addCallout(state, f.x, f.y - 150, '1-2-3-4 AEROBICS!', '#2DD4BF', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'disco_wave',
        x: f.x + f.facing * 48,
        y: f.y - 58,
        vx: f.facing * 460,
        vy: 0,
        radius: 32,
        damage: 11,
        knockbackX: f.facing * 290,
        knockbackY: -220,
        ttl: 0.65,
        piercing: false,
        dotInterval: 0,
        color: '#14B8A6',
        secondaryColor: '#F472B6',
      });
      break;
    }
  }
  void opp;
}

function startSkill2(state: MatchState, f: FighterState, opp: FighterState): void {
  const spec = getFighterSpec(f.fighterId);
  f.cdSkill2 = spec.skill2.cooldown;
  f.action = 'skill2';
  f.actionHitApplied = false;
  // Air Skill 2 hang-time so aerial skills feel responsive instead of plummeting!
  if (!f.grounded) {
    f.vy = Math.min(f.vy, -110);
    f.flipTimer = 0;
  }

  switch (f.fighterId) {
    case 'chi_nho': {
      f.actionDuration = 0.68;
      f.actionTimer = 0.68;
      f.armorTimer = 0.68;
      f.specialForm = 'flex';
      f.formTimer = 0.72;
      f.vx = 0;
      emitEvent(state, 'skill_scissor', f.x, f.y - 80, f.slot, '#F59E0B', 1.2);
      addCallout(state, f.x, f.y - 155, 'GỒNG CƠ BẮP!', '#FBBF24', 0.95, 1.1);
      break;
    }
    case 'thu_nginh': {
      f.actionDuration = 0.45;
      f.actionTimer = 0.45;
      f.vy = -760;
      f.vx = f.facing * 360;
      f.grounded = false;
      f.invulnTimer = 0.24;
      emitEvent(state, 'skill_fart', f.x, f.y - 30, f.slot, '#84CC16', 1.3);
      addCallout(state, f.x, f.y - 155, 'PHẢN LỰC KHÍ GA!', '#A3E635', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'fart_cloud',
        x: f.x,
        y: GROUND_Y - 40,
        vx: -f.facing * 70,
        vy: 0,
        radius: 66,
        damage: 5,
        knockbackX: f.facing * 180,
        knockbackY: -220,
        ttl: 3.1,
        piercing: true,
        dotInterval: 0.5,
        color: '#65A30D',
        secondaryColor: '#BEF264',
        slowAmount: 1.4,
      });
      break;
    }
    case 'chanh_tho': {
      f.actionDuration = 0.34;
      f.actionTimer = 0.34;
      f.speedBuffTimer = 3.8;
      f.specialForm = 'sprint';
      f.formTimer = 3.8;
      emitEvent(state, 'skill_sprint', f.x, f.y - 40, f.slot, '#0EA5E9', 1.2);
      addCallout(state, f.x, f.y - 150, 'ĐẠP GIÓ MARATHON!', '#7DD3FC', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'wind_gust',
        x: f.x + f.facing * 50,
        y: f.y - 52,
        vx: f.facing * 680,
        vy: 0,
        radius: 36,
        damage: 12,
        knockbackX: f.facing * 380,
        knockbackY: -200,
        ttl: 0.85,
        piercing: false,
        dotInterval: 0,
        color: '#E0F2FE',
        secondaryColor: '#0284C7',
      });
      break;
    }
    case 'bo_khang': {
      f.actionDuration = 0.42;
      f.actionTimer = 0.42;
      f.vx = -f.facing * 90;
      const chainedAfterCow = f.cdSkill1 > spec.skill1.cooldown - 2.2;
      const ticketDmg = chainedAfterCow ? 8 : 6;
      emitEvent(state, 'skill_lottery', f.x, f.y - 80, f.slot, '#FDE047', 1.2);
      addCallout(
        state,
        f.x,
        f.y - 160,
        chainedAfterCow ? 'LIÊN HOÀN VÉ SỐ +25%!' : 'VÉ SỐ CHIỀU NAY!',
        '#FDE047',
        1.0,
        1.08
      );
      for (let idx = 0; idx < 3; idx++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'lottery_ticket',
          x: f.x + f.facing * (48 + idx * 14),
          y: f.y - 88 - idx * 14,
          vx: f.facing * (540 + idx * 75),
          vy: -140 + idx * 95,
          radius: 26,
          damage: ticketDmg,
          knockbackX: f.facing * 200,
          knockbackY: -120,
          ttl: 1.4,
          piercing: false,
          dotInterval: 0,
          color: '#FDE047',
          secondaryColor: '#DC2626',
          slowAmount: 0.9,
          confuseDuration: 0.7,
          gravity: 360,
        });
      }
      break;
    }
    case 'james_jesp': {
      f.actionDuration = 0.42;
      f.actionTimer = 0.42;
      f.vx = f.facing * 120;
      emitEvent(state, 'skill_lie', f.x, f.y - 82, f.slot, '#DC2626', 1.25);
      addCallout(state, f.x, f.y - 158, 'E ĐẶT VÉ R ANH ƠI!', '#FCA5A5', 0.95, 1.05);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'boss_question',
        x: f.x + f.facing * 64,
        y: f.y - 78,
        vx: f.facing * 580,
        vy: 0,
        radius: 44,
        damage: 15,
        knockbackX: f.facing * 430,
        knockbackY: -240,
        ttl: 1.05,
        piercing: true,
        dotInterval: 0,
        color: '#DC2626',
        secondaryColor: '#FEF08A',
      });
      break;
    }
    case 'bu_ngao': {
      f.actionDuration = 0.64;
      f.actionTimer = 0.64;
      f.specialForm = 'tire';
      f.formTimer = 0.68;
      f.vy = -660;
      f.vx = f.facing * 280;
      f.grounded = false;
      emitEvent(state, 'skill_tire', f.x, f.y - 50, f.slot, '#94A3B8', 1.2);
      addCallout(state, f.x, f.y - 150, 'LỐP NẢY SIÊU ĐÀN HỒI!', '#E2E8F0', 0.95);
      break;
    }
    case 'dat_mit': {
      f.actionDuration = 0.5;
      f.actionTimer = 0.5;
      f.specialForm = 'grandpa';
      f.formTimer = 2.4;
      f.vx = 0;
      emitEvent(state, 'skill_grandpa', f.x, f.y - 60, f.slot, '#F59E0B', 1.15);
      addCallout(state, f.x, f.y - 155, 'XE ĐẨY CHĂM CHÁU!', '#FDE68A', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'stroller',
        x: f.x + f.facing * 68,
        y: GROUND_Y - 44,
        vx: f.facing * 430,
        vy: 0,
        radius: 44,
        damage: 16,
        knockbackX: f.facing * 390,
        knockbackY: -280,
        ttl: 1.8,
        piercing: true,
        dotInterval: 0,
        color: '#F59E0B',
        secondaryColor: '#38BDF8',
      });
      break;
    }
    case 'than_lan': {
      f.actionDuration = 0.42;
      f.actionTimer = 0.42;
      f.vx = -f.facing * 140;
      emitEvent(state, 'skill_bomb', f.x, f.y - 40, f.slot, '#EA580C', 1.0);
      addCallout(state, f.x, f.y - 150, 'ĐẶT MÌN KHẨU NGHIỆP!', '#FDBA74', 0.95);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'word_mine',
        x: f.x + f.facing * 72,
        y: GROUND_Y - 26,
        vx: 0,
        vy: 0,
        radius: 46,
        damage: 18,
        knockbackX: f.facing * 340,
        knockbackY: -420,
        ttl: 3.4,
        piercing: false,
        dotInterval: 0,
        isTrap: true,
        color: '#DC2626',
        secondaryColor: '#FDE047',
        explodeOnEnd: true,
      });
      break;
    }
    case 'o_chan': {
      f.actionDuration = 0.48;
      f.actionTimer = 0.48;
      f.armorTimer = 0.7;
      emitEvent(state, 'skill_fangirl', f.x, f.y - 80, f.slot, '#EC4899', 1.15);
      addCallout(state, f.x, f.y - 155, 'CHỊ EM BẢO KÊ!', '#F9A8D4', 1.0);
      [-1, 1].forEach((dir) => {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'heart_orb',
          x: f.x + dir * 48,
          y: f.y - 78,
          vx: dir * 410,
          vy: -40,
          radius: 26,
          damage: 11,
          knockbackX: dir * 320,
          knockbackY: -220,
          ttl: 0.9,
          piercing: false,
          dotInterval: 0,
          color: '#EC4899',
          secondaryColor: '#FFFFFF',
          homing: true,
        });
      });
      break;
    }
    case 'lay': {
      f.actionDuration = 1.25;
      f.actionTimer = 1.25;
      f.specialForm = 'yoga';
      f.formTimer = 1.3;
      f.reflectTimer = 1.25;
      f.armorTimer = 1.25;
      f.vx = 0;
      f.vy = 0;
      f.hp = Math.min(f.maxHp, f.hp + 12);
      emitEvent(state, 'skill_yoga', f.x, f.y - 80, f.slot, '#14B8A6', 1.2);
      emitEvent(state, 'heal', f.x, f.y - 90, f.slot, '#34D399', 1.0);
      addCallout(state, f.x, f.y - 160, 'NAMASTE +12 HP', '#34D399', 1.15, 1.05);
      break;
    }
  }
}

export const ULT_INTRO_DURATION = 0.72;

function startUltimate(state: MatchState, f: FighterState): void {
  const spec = getFighterSpec(f.fighterId);
  f.energy = 0;
  f.action = 'ult';
  f.actionDuration = ULT_INTRO_DURATION + 0.55;
  f.actionTimer = f.actionDuration;
  f.actionHitApplied = false;
  f.invulnTimer = ULT_INTRO_DURATION + 0.35;
  f.vx = 0;
  if (!f.grounded) {
    f.vy = Math.min(f.vy, -80);
    f.flipTimer = 0;
  }

  // Super Freeze Cut-In Intro FIRST, then payload fires when ultIntroTimer hits 0!
  state.hitstopTimer = 0;
  state.ultIntroTimer = ULT_INTRO_DURATION;
  state.ultIntroMax = ULT_INTRO_DURATION;
  state.ultIntroSlot = f.slot;
  state.ultPendingSlot = f.slot;
  state.ultFlashTimer = ULT_INTRO_DURATION + 0.65;
  state.ultFlashColor = spec.accentColor;
  state.ultBannerText = `${spec.name.toUpperCase()} · ${spec.ultimate.name.toUpperCase()}`;
  state.ultBannerSlot = f.slot;
  state.shakeTrauma = clamp(state.shakeTrauma + 0.45, 0, 1);

  emitEvent(state, 'ult_cast', f.x, f.y - 90, f.slot, spec.accentColor, 1.4);
}

function fireUltimatePayload(state: MatchState, f: FighterState): void {
  const spec = getFighterSpec(f.fighterId);
  state.shakeTrauma = clamp(state.shakeTrauma + 0.68, 0, 1);
  emitEvent(state, 'ult_cast', f.x, f.y - 90, f.slot, spec.accentColor, 1.9);
  addCallout(state, f.x, f.y - 185, spec.ultimate.shortName.toUpperCase() + '!', spec.accentColor, 1.0, 1.25);

  switch (f.fighterId) {
    case 'chi_nho': {
      f.vx = f.facing * 420;
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'mega_scissor',
        x: f.x + f.facing * 80,
        y: f.y - 78,
        vx: f.facing * 680,
        vy: 0,
        radius: 74,
        damage: 34,
        knockbackX: f.facing * 560,
        knockbackY: -380,
        ttl: 1.15,
        piercing: true,
        dotInterval: 0,
        color: '#E11D48',
        secondaryColor: '#F8FAFC',
      });
      break;
    }
    case 'thu_nginh': {
      emitEvent(state, 'skill_fart', f.x, f.y - 60, f.slot, '#84CC16', 1.8);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'fart_tsunami',
        x: f.x + f.facing * 85,
        y: GROUND_Y - 78,
        vx: f.facing * 420,
        vy: 0,
        radius: 96,
        damage: 11,
        knockbackX: f.facing * 380,
        knockbackY: -260,
        ttl: 2.3,
        piercing: true,
        dotInterval: 0.35,
        color: '#65A30D',
        secondaryColor: '#D9F99D',
        slowAmount: 2.2,
      });
      break;
    }
    case 'chanh_tho': {
      f.speedBuffTimer = 5.0;
      f.specialForm = 'sprint';
      f.formTimer = 5.0;
      f.vx = f.facing * 900;
      emitEvent(state, 'skill_sprint', f.x, f.y - 50, f.slot, '#0284C7', 1.6);
      for (let i = 0; i < 3; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'wind_gust',
          x: f.x + f.facing * (50 + i * 70),
          y: f.y - 45 - i * 32,
          vx: f.facing * (760 + i * 90),
          vy: 0,
          radius: 44,
          damage: 13,
          knockbackX: f.facing * 420,
          knockbackY: -240,
          ttl: 1.0,
          piercing: true,
          dotInterval: 0,
          color: '#FFFFFF',
          secondaryColor: '#38BDF8',
        });
      }
      break;
    }
    case 'bo_khang': {
      f.hp = Math.min(f.maxHp, f.hp + 10);
      emitEvent(state, 'skill_cow', f.x, f.y - 70, f.slot, '#F59E0B', 1.8);
      emitEvent(state, 'skill_lottery', f.x, f.y - 95, f.slot, '#FDE047', 1.6);
      emitEvent(state, 'heal', f.x, f.y - 95, f.slot, '#34D399', 1.0);
      addCallout(state, f.x, f.y - 180, 'ĐỘC ĐẮC TOÀN ĐÀN BÒ!', '#FDE047', 1.3, 1.25);
      // Stampede of 3 cows!
      for (let i = 0; i < 3; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'cow_charge',
          x: clamp(f.x + f.facing * (60 - i * 82), ARENA_LEFT, ARENA_RIGHT),
          y: GROUND_Y - 48,
          vx: f.facing * (540 + i * 50),
          vy: 0,
          radius: 46,
          damage: 11,
          knockbackX: f.facing * 360,
          knockbackY: -310,
          ttl: 2.0,
          piercing: true,
          dotInterval: 0,
          color: '#D97706',
          secondaryColor: '#FFFFFF',
        });
      }
      // Rain of 5 golden jackpot lottery tickets!
      for (let i = 0; i < 5; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'lottery_ticket',
          x: f.x + f.facing * (40 + i * 24),
          y: f.y - 125 - i * 16,
          vx: f.facing * (340 + i * 85),
          vy: -260 - i * 30,
          radius: 28,
          damage: 7,
          knockbackX: f.facing * 240,
          knockbackY: -180,
          ttl: 1.75,
          piercing: false,
          dotInterval: 0,
          color: '#FDE047',
          secondaryColor: '#DC2626',
          gravity: 560,
        });
      }
      break;
    }
    case 'james_jesp': {
      // "Tới ngày" — transforms into Công Chúa Bong Bóng (Bubble Princess)!
      f.specialForm = 'princess';
      f.formTimer = 4.2;
      f.armorTimer = Math.max(f.armorTimer, 1.4);
      f.hp = Math.min(f.maxHp, f.hp + 12);
      emitEvent(state, 'skill_fangirl', f.x, f.y - 90, f.slot, '#EC4899', 1.9);
      emitEvent(state, 'heal', f.x, f.y - 105, f.slot, '#F9A8D4', 1.2);
      addCallout(state, f.x, f.y - 188, 'CÔNG CHÚA BONG BÓNG!', '#F472B6', 1.35, 1.26);
      for (let i = 0; i < 6; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'bubble_orb',
          x: f.x + f.facing * (44 + i * 18),
          y: f.y - 54 - (i % 3) * 34,
          vx: f.facing * (350 + i * 68),
          vy: (i % 2 === 0 ? -1 : 1) * (40 + (i % 3) * 24),
          radius: 30 + (i % 2) * 14,
          damage: 9,
          knockbackX: f.facing * 310,
          knockbackY: -260,
          ttl: 2.2,
          piercing: false,
          dotInterval: 0,
          color: i % 2 === 0 ? '#EC4899' : '#67E8F9',
          secondaryColor: '#FFFFFF',
          confuseDuration: 1.3,
          homing: i % 2 === 1,
          bounceGround: true,
        });
      }
      break;
    }
    case 'bu_ngao': {
      f.specialForm = 'tire';
      f.formTimer = 1.25;
      f.actionDuration = 1.1;
      f.actionTimer = 1.1;
      f.armorTimer = 1.1;
      f.vx = f.facing * 860;
      emitEvent(state, 'skill_tire', f.x, f.y - 50, f.slot, '#EA580C', 1.7);
      spawnProjectile(state, {
        ownerSlot: f.slot,
        kind: 'tire_shockwave',
        x: f.x + f.facing * 70,
        y: GROUND_Y - 48,
        vx: f.facing * 660,
        vy: 0,
        radius: 68,
        damage: 24,
        knockbackX: f.facing * 560,
        knockbackY: -360,
        ttl: 1.2,
        piercing: true,
        dotInterval: 0,
        color: '#F97316',
        secondaryColor: '#1E293B',
      });
      break;
    }
    case 'dat_mit': {
      f.specialForm = 'grandpa';
      f.formTimer = 3.5;
      f.hp = Math.min(f.maxHp, f.hp + 14);
      emitEvent(state, 'heal', f.x, f.y - 90, f.slot, '#34D399', 1.2);
      emitEvent(state, 'skill_grandpa', f.x, f.y - 80, f.slot, '#D97706', 1.5);
      for (let s = 0; s < 2; s++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'stroller',
          x: clamp(f.x + f.facing * (70 - s * 78), ARENA_LEFT, ARENA_RIGHT),
          y: GROUND_Y - 46,
          vx: f.facing * (480 + s * 65),
          vy: 0,
          radius: 50,
          damage: 13,
          knockbackX: f.facing * 420,
          knockbackY: -290,
          ttl: 1.9,
          piercing: true,
          dotInterval: 0,
          color: '#D97706',
          secondaryColor: '#38BDF8',
        });
      }
      for (let i = 0; i < 4; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'milk_bottle',
          x: f.x + f.facing * (40 + i * 22),
          y: f.y - 120 - i * 16,
          vx: f.facing * (320 + i * 95),
          vy: -340 - i * 45,
          radius: 26,
          damage: 8,
          knockbackX: f.facing * 240,
          knockbackY: -210,
          ttl: 1.85,
          piercing: false,
          dotInterval: 0,
          color: '#FEF3C7',
          secondaryColor: '#F59E0B',
          gravity: 880,
          bounceGround: true,
        });
      }
      break;
    }
    case 'than_lan': {
      emitEvent(state, 'skill_bomb', f.x, f.y - 85, f.slot, '#EA580C', 1.8);
      for (let idx = 0; idx < 5; idx++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'word_bomb',
          x: f.x + f.facing * 45,
          y: f.y - 95,
          vx: f.facing * (280 + idx * 115),
          vy: -360 - idx * 35,
          radius: 42,
          damage: 11,
          knockbackX: f.facing * 350,
          knockbackY: -310,
          ttl: 1.35 + idx * 0.12,
          piercing: false,
          dotInterval: 0,
          color: '#DC2626',
          secondaryColor: '#FDE047',
          gravity: 960,
          explodeOnEnd: true,
        });
      }
      break;
    }
    case 'o_chan': {
      emitEvent(state, 'skill_fangirl', f.x, f.y - 85, f.slot, '#EC4899', 1.7);
      for (let i = 0; i < 4; i++) {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'fangirl_rush',
          x: clamp(f.x + f.facing * (55 - i * 55), ARENA_LEFT, ARENA_RIGHT),
          y: GROUND_Y - 56,
          vx: f.facing * (480 + i * 55),
          vy: 0,
          radius: 40,
          damage: 11,
          knockbackX: f.facing * 300,
          knockbackY: -260,
          ttl: 1.9,
          piercing: false,
          dotInterval: 0,
          color: i % 2 === 0 ? '#EC4899' : '#F43F5E',
          secondaryColor: '#FDE047',
        });
      }
      [-1, 1].forEach((dir) => {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'heart_orb',
          x: f.x + dir * 42,
          y: f.y - 96,
          vx: dir * 380,
          vy: -140,
          radius: 26,
          damage: 8,
          knockbackX: dir * 240,
          knockbackY: -180,
          ttl: 1.3,
          piercing: false,
          dotInterval: 0,
          color: '#EC4899',
          secondaryColor: '#FFFFFF',
          homing: true,
        });
      });
      break;
    }
    case 'lay': {
      f.specialForm = 'yoga';
      f.formTimer = 1.6;
      f.hp = Math.min(f.maxHp, f.hp + 10);
      emitEvent(state, 'skill_aerobics', f.x, f.y - 90, f.slot, '#14B8A6', 1.7);
      emitEvent(state, 'heal', f.x, f.y - 95, f.slot, '#34D399', 1.1);
      [-1, 1].forEach((dir) => {
        spawnProjectile(state, {
          ownerSlot: f.slot,
          kind: 'disco_wave',
          x: f.x + dir * 55,
          y: GROUND_Y - 65,
          vx: dir * 560,
          vy: 0,
          radius: 68,
          damage: 28,
          knockbackX: dir * 520,
          knockbackY: -360,
          ttl: 1.25,
          piercing: true,
          dotInterval: 0,
          color: '#14B8A6',
          secondaryColor: '#F472B6',
        });
      });
      break;
    }
  }
}

function stepFighter(
  state: MatchState,
  f: FighterState,
  opp: FighterState,
  rawInput: InputState,
  dt: number
): void {
  const spec = getFighterSpec(f.fighterId);

  // Hypnosis overrides input: victim walks blindly toward Bố Khang in a hilarious trance!
  const isHypnotized = (f.hypnotizeTimer ?? 0) > 0;
  const input: InputState = isHypnotized
    ? {
        ...emptyInput(),
        left: opp.x < f.x - 16,
        right: opp.x > f.x + 16,
      }
    : f.confuseTimer > 0
      ? { ...rawInput, left: rawInput.right, right: rawInput.left }
      : rawInput;

  const justPressed = {
    jump: input.jump && !f.prevInput.jump,
    dash: input.dash && !f.prevInput.dash,
    attack: input.attack && !f.prevInput.attack,
    skill1: input.skill1 && !f.prevInput.skill1,
    skill2: input.skill2 && !f.prevInput.skill2,
    ult: input.ult && !f.prevInput.ult,
  };

  // Cooldowns & timers
  f.cdSkill1 = Math.max(0, f.cdSkill1 - dt);
  f.cdSkill2 = Math.max(0, f.cdSkill2 - dt);
  f.cdDash = Math.max(0, f.cdDash - dt);
  f.invulnTimer = Math.max(0, f.invulnTimer - dt);
  f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
  f.armorTimer = Math.max(0, f.armorTimer - dt);
  f.reflectTimer = Math.max(0, f.reflectTimer - dt);
  f.speedBuffTimer = Math.max(0, f.speedBuffTimer - dt);
  f.slowTimer = Math.max(0, f.slowTimer - dt);
  f.confuseTimer = Math.max(0, f.confuseTimer - dt);
  f.hypnotizeTimer = Math.max(0, (f.hypnotizeTimer ?? 0) - dt);
  if (f.formTimer > 0) {
    f.formTimer = Math.max(0, f.formTimer - dt);
    if (f.formTimer === 0) f.specialForm = 'none';
  }
  if (f.comboResetTimer > 0) {
    f.comboResetTimer = Math.max(0, f.comboResetTimer - dt);
    if (f.comboResetTimer === 0) f.comboCount = 0;
  }
  // Reset 3-hit normal combo (left punch -> right punch -> high kick) if > 2s idle!
  if ((f.comboChainResetTimer ?? 0) > 0) {
    f.comboChainResetTimer = Math.max(0, (f.comboChainResetTimer ?? 0) - dt);
    if ((f.comboChainResetTimer ?? 0) === 0) {
      f.comboStep = 0;
    }
  }

  // Smoothly damp squash & stretch back to 1
  const damp = 1 - Math.exp(-16 * dt);
  f.squashX += (1 - f.squashX) * damp;
  f.squashY += (1 - f.squashY) * damp;

  // Coyote time & jump buffer
  if (f.grounded) {
    f.coyoteTimer = 0.09;
  } else {
    f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
  }
  if (justPressed.jump) {
    f.jumpBufferedTimer = 0.12;
  } else {
    f.jumpBufferedTimer = Math.max(0, f.jumpBufferedTimer - dt);
  }

  // Input buffers for snappy fighting game feel
  f.attackBufferedTimer = justPressed.attack ? 0.1 : Math.max(0, (f.attackBufferedTimer ?? 0) - dt);
  f.skill1BufferedTimer = justPressed.skill1 ? 0.12 : Math.max(0, (f.skill1BufferedTimer ?? 0) - dt);
  f.skill2BufferedTimer = justPressed.skill2 ? 0.12 : Math.max(0, (f.skill2BufferedTimer ?? 0) - dt);
  f.ultBufferedTimer = justPressed.ult ? 0.15 : Math.max(0, (f.ultBufferedTimer ?? 0) - dt);
  f.parryTimer = Math.max(0, (f.parryTimer ?? 0) - dt);
  if (input.block && !f.prevInput.block && f.grounded) {
    f.parryTimer = 0.16;
  }

  // Passive slight Nộ regen while fighting
  if (state.phase === 'fighting' && f.action !== 'ko') {
    f.energy = clamp(f.energy + dt * 2.2, 0, f.maxEnergy);
  }

  // Handle active timed actions
  const myTeam = f.team ?? teamOf(f.slot);
  const getLivingEnemies = () =>
    state.fighters.filter((e) => (e.team ?? teamOf(e.slot)) !== myTeam && e.action !== 'ko');

  if (f.actionTimer > 0) {
    f.actionTimer = Math.max(0, f.actionTimer - dt);
    const progress = f.actionDuration > 0 ? 1 - f.actionTimer / f.actionDuration : 1;

    // Melee hit windows (3-hit combo chain across all living enemies in range!)
    if (f.action === 'attack' && !f.actionHitApplied && progress >= 0.28 && progress <= 0.72) {
      const isFinisher = f.comboStep === 2;
      const dmg = spec.attackDamage + (isFinisher ? 5 : f.comboStep === 1 ? 2 : 0);
      const reach = spec.attackRange + (isFinisher ? 14 : 0);
      let hitAny = false;
      for (const enemy of getLivingEnemies()) {
        const dist = Math.abs(enemy.x - f.x);
        const dy = Math.abs(enemy.y - f.y);
        const inFront = (enemy.x - f.x) * f.facing >= -28;
        if (dist <= reach && dy <= 98 && inFront) {
          if (
            applyDamage(
              state,
              f.slot,
              enemy,
              dmg,
              f.facing * (isFinisher ? 390 : f.comboStep === 1 ? 230 : 170),
              isFinisher ? -310 : f.comboStep === 1 ? -90 : 0,
              isFinisher,
              isFinisher ? { callout: 'DỨT ĐIỂM!', color: '#FBBF24' } : undefined
            )
          ) {
            hitAny = true;
          }
        }
      }
      if (hitAny) {
        f.actionHitApplied = true;
      }
    }

    // Combo cancel window: normal attack hit OR Skill 1 <-> Skill 2 chain combo!
    if (state.phase === 'fighting' && f.action === 'attack' && f.actionHitApplied) {
      if ((f.ultBufferedTimer ?? 0) > 0 && f.energy >= f.maxEnergy) {
        f.ultBufferedTimer = 0;
        startUltimate(state, f);
      } else if ((f.skill1BufferedTimer ?? 0) > 0 && f.cdSkill1 <= 0) {
        f.skill1BufferedTimer = 0;
        startSkill1(state, f, opp);
      } else if ((f.skill2BufferedTimer ?? 0) > 0 && f.cdSkill2 <= 0) {
        f.skill2BufferedTimer = 0;
        startSkill2(state, f, opp);
      }
    } else if (state.phase === 'fighting' && progress >= 0.35) {
      if (f.action === 'skill1' && (f.skill2BufferedTimer ?? 0) > 0 && f.cdSkill2 <= 0) {
        f.skill2BufferedTimer = 0;
        f.energy = clamp(f.energy + 6, 0, f.maxEnergy);
        addCallout(state, f.x, f.y - 178, 'LIÊN HOÀN K→L!', '#FDE047', 0.95, 1.15);
        startSkill2(state, f, opp);
      } else if (f.action === 'skill2' && (f.skill1BufferedTimer ?? 0) > 0 && f.cdSkill1 <= 0) {
        f.skill1BufferedTimer = 0;
        f.energy = clamp(f.energy + 6, 0, f.maxEnergy);
        addCallout(state, f.x, f.y - 178, 'LIÊN HOÀN L→K!', '#38BDF8', 0.95, 1.15);
        startSkill1(state, f, opp);
      } else if ((f.action === 'skill1' || f.action === 'skill2') && (f.ultBufferedTimer ?? 0) > 0 && f.energy >= f.maxEnergy) {
        f.ultBufferedTimer = 0;
        addCallout(state, f.x, f.y - 185, 'COMBO TUYỆT KỸ!', '#FB7185', 1.1, 1.25);
        startUltimate(state, f);
      }
    }

    // Contact-based special moves (multi-target single pass)
    if (f.action === 'skill1' && !f.actionHitApplied && progress >= 0.22 && progress <= 0.85) {
      let hitAny = false;
      for (const enemy of getLivingEnemies()) {
        const dist = Math.abs(enemy.x - f.x);
        const dy = Math.abs(enemy.y - f.y);
        if (f.fighterId === 'chanh_tho' && dist <= 92 && dy <= 95) {
          if (
            applyDamage(state, f.slot, enemy, 15, f.facing * 410, -240, true, {
              callout: 'VÈO! ADIZERO!',
              color: '#38BDF8',
            })
          ) {
            hitAny = true;
          }
        } else if (f.fighterId === 'bu_ngao' && dist <= 92 && dy <= 90) {
          if (
            applyDamage(state, f.slot, enemy, 17, f.facing * 450, -310, true, {
              callout: 'CÁN BẸP!',
              color: '#94A3B8',
            })
          ) {
            hitAny = true;
          }
        } else if (f.fighterId === 'chi_nho' && dist <= 105 && dy <= 95) {
          if (
            applyDamage(state, f.slot, enemy, 10, f.facing * 310, -210, true, {
              callout: 'CẮT NGỌT!',
              color: '#F43F5E',
            })
          ) {
            hitAny = true;
          }
        } else if (f.fighterId === 'dat_mit' && dist <= 104 && dy <= 95) {
          if (
            applyDamage(state, f.slot, enemy, 12, f.facing * 340, -240, true, {
              callout: 'QUƠ GẬY!',
              color: '#FCD34D',
            })
          ) {
            hitAny = true;
          }
        } else if (f.fighterId === 'lay' && dist <= 95 && dy <= 95) {
          if (
            applyDamage(state, f.slot, enemy, 14, f.facing * 380, -250, true, {
              callout: 'HÚC BỤNG!',
              color: '#2DD4BF',
            })
          ) {
            hitAny = true;
          }
        }
      }
      if (hitAny) {
        f.actionHitApplied = true;
      }
    }

    // Skill 2 bursts (multi-target)
    if (f.action === 'skill2' && !f.actionHitApplied) {
      if (f.fighterId === 'chi_nho' && progress >= 0.72) {
        f.actionHitApplied = true;
        state.shakeTrauma = clamp(state.shakeTrauma + 0.35, 0, 1);
        emitEvent(state, 'skill_scissor', f.x, f.y - 60, f.slot, '#FBBF24', 1.4);
        for (const enemy of getLivingEnemies()) {
          if (Math.abs(enemy.x - f.x) <= 165 && Math.abs(enemy.y - f.y) <= 130) {
            const dir = enemy.x >= f.x ? 1 : -1;
            applyDamage(state, f.slot, enemy, 16, dir * 480, -390, true, {
              callout: 'CƠ BẮP BÙNG NỔ!',
              color: '#FBBF24',
            });
          }
        }
      } else if (f.fighterId === 'james_jesp' && progress >= 0.35) {
        f.actionHitApplied = true;
        for (const enemy of getLivingEnemies()) {
          if (Math.abs(enemy.x - f.x) <= 120 && Math.abs(enemy.y - f.y) <= 100) {
            applyDamage(state, f.slot, enemy, 12, f.facing * 300, -220, false, {
              callout: 'BAY RỒI ANH ƠI!',
              color: '#F472B6',
              confuse: 1.2,
            });
          }
        }
      } else if (f.fighterId === 'bu_ngao' && progress >= 0.45) {
        f.actionHitApplied = true;
        state.shakeTrauma = clamp(state.shakeTrauma + 0.45, 0, 1);
        const waveY = Math.min(GROUND_Y, f.y) - 26;
        [-1, 1].forEach((dir) => {
          spawnProjectile(state, {
            ownerSlot: f.slot,
            kind: 'tire_shockwave',
            x: f.x + dir * 48,
            y: waveY,
            vx: dir * 460,
            vy: 0,
            radius: 36,
            damage: 14,
            knockbackX: dir * 380,
            knockbackY: -280,
            ttl: 0.55,
            piercing: false,
            dotInterval: 0,
            color: '#64748B',
            secondaryColor: '#FACC15',
          });
        });
      }
    }

    // Ultimate contact hits for dash/tire ults (multi-target)
    if (f.action === 'ult' && !f.actionHitApplied && progress >= 0.25 && progress <= 0.8) {
      if (f.fighterId === 'bu_ngao' || f.fighterId === 'chanh_tho') {
        let hitAny = false;
        for (const enemy of getLivingEnemies()) {
          if (Math.abs(enemy.x - f.x) <= 110 && Math.abs(enemy.y - f.y) <= 110) {
            if (applyDamage(state, f.slot, enemy, 22, f.facing * 560, -360, true)) {
              hitAny = true;
            }
          }
        }
        if (hitAny) {
          f.actionHitApplied = true;
        }
      }
    }

    // End of action
    if (f.actionTimer === 0 && f.action !== 'ko' && f.action !== 'victory') {
      f.action = f.grounded ? 'idle' : 'jump';
    }
  }

  // Player controls during fighting phase
  if (state.phase === 'fighting' && canAct(f)) {
    // Auto-face opponent when idle/walking/blocking
    if (Math.abs(opp.x - f.x) > 8) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    if (((f.ultBufferedTimer ?? 0) > 0 || justPressed.ult) && f.energy >= f.maxEnergy) {
      f.ultBufferedTimer = 0;
      startUltimate(state, f);
    } else if (((f.skill1BufferedTimer ?? 0) > 0 || justPressed.skill1) && f.cdSkill1 <= 0) {
      f.skill1BufferedTimer = 0;
      startSkill1(state, f, opp);
    } else if (((f.skill2BufferedTimer ?? 0) > 0 || justPressed.skill2) && f.cdSkill2 <= 0) {
      f.skill2BufferedTimer = 0;
      startSkill2(state, f, opp);
    } else if ((f.attackBufferedTimer ?? 0) > 0 || justPressed.attack) {
      f.attackBufferedTimer = 0;
      startNormalAttack(state, f);
    } else if (justPressed.dash && f.cdDash <= 0) {
      const moveDir = input.right ? 1 : input.left ? -1 : f.facing;
      f.facing = moveDir;
      f.cdDash = 1.1;
      f.action = 'dash';
      f.actionDuration = 0.22;
      f.actionTimer = 0.22;
      f.invulnTimer = 0.16;
      f.vx = moveDir * 720;
      f.squashX = 1.25;
      f.squashY = 0.82;
      emitEvent(state, 'dash', f.x, f.y - 30, f.slot, '#E2E8F0', 0.8);
    } else if (input.block && f.grounded) {
      f.action = 'block';
      f.vx *= Math.exp(-18 * dt);
    } else {
      const speedMult =
        (f.speedBuffTimer > 0 ? 1.42 : 1) * (f.slowTimer > 0 ? 0.58 : 1);
      const moveSpeed = spec.moveSpeed * speedMult;
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

      if (moveDir !== 0) {
        // Silky dt-independent acceleration instead of instant snap jitter
        const targetVx = moveDir * moveSpeed;
        f.vx += (targetVx - f.vx) * (1 - Math.exp(-26 * dt));
        if (f.grounded) f.action = 'walk';
      } else {
        f.vx *= Math.exp(-18 * dt);
        if (Math.abs(f.vx) < 6) f.vx = 0;
        if (f.grounded) f.action = 'idle';
      }

      // Jump with coyote/buffering + Double-Jump Front-Flip Somersault!
      if (f.jumpBufferedTimer > 0 && f.coyoteTimer > 0) {
        f.vy = -spec.jumpForce * (f.speedBuffTimer > 0 ? 1.08 : 1);
        f.grounded = false;
        f.coyoteTimer = 0;
        f.jumpBufferedTimer = 0;
        f.doubleJumpUsed = false;
        f.flipTimer = 0;
        f.action = 'jump';
        f.squashX = 0.84;
        f.squashY = 1.18;
        emitEvent(state, 'jump', f.x, f.y, f.slot, '#CBD5E1', 0.7);
      } else if (!f.grounded && !f.doubleJumpUsed && justPressed.jump) {
        f.vy = -spec.jumpForce * 0.96 * (f.speedBuffTimer > 0 ? 1.06 : 1);
        f.doubleJumpUsed = true;
        f.flipTimer = 0.44;
        f.jumpBufferedTimer = 0;
        f.action = 'jump';
        f.squashX = 0.88;
        f.squashY = 1.16;
        emitEvent(state, 'jump', f.x, f.y - 24, f.slot, '#38BDF8', 1.1);
        addCallout(state, f.x, f.y - 110, 'NHÀO LỘN!', '#38BDF8', 0.55, 0.9);
      }
    }
  } else if (f.action === 'hurt' || f.action === 'ko' || f.action === 'attack') {
    // Friction during non-controlled states
    if (f.grounded) {
      f.vx *= Math.exp(-10 * dt);
    }
  }

  // Full-height consistent jump arc so a single mobile tap always clears platforms cleanly!

  // Update somersault spin timer
  f.flipTimer = Math.max(0, (f.flipTimer ?? 0) - dt);

  // Yoga float holds altitude gently; aerial skills get subtle anti-gravity hang-time!
  if (f.specialForm === 'yoga' && f.action === 'skill2') {
    f.y += (GROUND_Y - 58 - f.y) * Math.min(1, dt * 8);
    f.vy = 0;
    f.grounded = false;
  } else {
    // Gravity & position integration
    const prevX = f.x;
    const prevY = f.y;
    const isAirSkill = !f.grounded && (f.action === 'skill1' || f.action === 'skill2' || f.action === 'ult');
    const isMeteorSlam = f.fighterId === 'bu_ngao' && f.action === 'skill2' && f.vy > 0 && !f.grounded;
    f.vy += GRAVITY * (isMeteorSlam ? 1.55 : isAirSkill ? 0.42 : 1) * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Walk gait synced to actual horizontal distance traveled
    if (f.grounded) {
      f.walkCycle += Math.abs(f.x - prevX) * 0.065;
    }

    // One-way Arena Platforms per map (jump through from below, land on top; hold Block/S/Down to drop!)
    const platforms = getStagePlatforms(state.stageTheme);
    let landedOnPlatform = false;
    const wantsDrop = input.block && f.grounded && f.y < GROUND_Y - 10;
    if (!wantsDrop && f.vy >= 0) {
      for (const plat of platforms) {
        if (
          f.x >= plat.x - 16 &&
          f.x <= plat.x + plat.w + 16 &&
          prevY <= plat.y + 8 &&
          f.y >= plat.y
        ) {
          if (!f.grounded && f.vy > 220) {
            f.squashX = 1.24;
            f.squashY = 0.76;
          }
          f.y = plat.y;
          f.vy = 0;
          f.grounded = true;
          f.doubleJumpUsed = false;
          f.flipTimer = 0;
          landedOnPlatform = true;
          if (f.action === 'jump') {
            f.action = Math.abs(f.vx) > 20 ? 'walk' : 'idle';
          }
          break;
        }
      }
    } else if (wantsDrop) {
      f.y += 10;
      f.vy = 140;
      f.grounded = false;
    }

    // Ground collision
    if (!landedOnPlatform && f.y >= GROUND_Y) {
      if (!f.grounded && f.vy > 220) {
        f.squashX = 1.24;
        f.squashY = 0.76;
      }
      f.y = GROUND_Y;
      f.vy = 0;
      f.grounded = true;
      f.doubleJumpUsed = false;
      f.flipTimer = 0;
      if (f.action === 'jump') {
        f.action = Math.abs(f.vx) > 20 ? 'walk' : 'idle';
      }
    } else if (!landedOnPlatform && f.y < GROUND_Y - 2) {
      // Check if fighter walked off a platform edge
      let stillOnPlat = false;
      for (const plat of platforms) {
        if (Math.abs(f.y - plat.y) <= 4 && f.x >= plat.x - 16 && f.x <= plat.x + plat.w + 16) {
          stillOnPlat = true;
          break;
        }
      }
      if (!stillOnPlat) {
        f.grounded = false;
      }
    }
  }

  // Arena walls (tire bounce on wall!)
  if (f.x < ARENA_LEFT) {
    f.x = ARENA_LEFT;
    if (f.specialForm === 'tire' && Math.abs(f.vx) > 200) {
      f.vx = -f.vx * 0.75;
      f.facing = 1;
    } else {
      f.vx = Math.max(0, f.vx);
    }
  } else if (f.x > ARENA_RIGHT) {
    f.x = ARENA_RIGHT;
    if (f.specialForm === 'tire' && Math.abs(f.vx) > 200) {
      f.vx = -f.vx * 0.75;
      f.facing = -1;
    } else {
      f.vx = Math.min(0, f.vx);
    }
  }

  f.prevInput = { ...input };
}

function resolveFighterPushApart(f0: FighterState, f1: FighterState): void {
  if (f0.action === 'ko' || f1.action === 'ko') return;
  if (f0.action === 'dash' || f1.action === 'dash') return;
  if (f0.specialForm === 'sprint' || f1.specialForm === 'sprint') return;
  const minSep = 54;
  const dx = f1.x - f0.x;
  const dy = Math.abs(f1.y - f0.y);
  if (Math.abs(dx) < minSep && dy < 75) {
    // Gentle push-apart nudge eliminates jitter when brushing past another fighter
    const overlap = (minSep - Math.abs(dx)) * 0.35;
    const dir = dx >= 0 ? 1 : -1;
    f0.x = clamp(f0.x - dir * overlap, ARENA_LEFT, ARENA_RIGHT);
    f1.x = clamp(f1.x + dir * overlap, ARENA_LEFT, ARENA_RIGHT);
  }
}

function projectilePower(p: ProjectileState): number {
  if (p.kind === 'fart_cloud') return Math.max(10, p.damage * 2.2);
  if (
    p.kind === 'mega_scissor' ||
    p.kind === 'fart_tsunami' ||
    p.kind === 'sonic_beam' ||
    p.kind === 'lie_tornado' ||
    p.kind === 'tire_shockwave'
  ) {
    return p.damage * 1.45;
  }
  return p.piercing ? p.damage * 1.25 : p.damage;
}

function isMeleeClashAction(f: FighterState): boolean {
  if (f.actionHitApplied || f.actionDuration <= 0) return false;
  const progress = 1 - f.actionTimer / f.actionDuration;
  if (progress < 0.16 || progress > 0.72) return false;
  if (f.action === 'attack') return true;
  if (
    f.action === 'skill1' &&
    (f.fighterId === 'chi_nho' ||
      f.fighterId === 'chanh_tho' ||
      f.fighterId === 'bu_ngao' ||
      f.fighterId === 'dat_mit' ||
      f.fighterId === 'lay')
  ) {
    return true;
  }
  return false;
}

function resolveMeleeClashes(state: MatchState): void {
  for (let i = 0; i < state.fighters.length; i++) {
    const a = state.fighters[i];
    if (!isMeleeClashAction(a) || a.action === 'ko') continue;
    const teamA = a.team ?? teamOf(a.slot);
    const specA = getFighterSpec(a.fighterId);
    for (let j = i + 1; j < state.fighters.length; j++) {
      const b = state.fighters[j];
      if (!isMeleeClashAction(b) || b.action === 'ko') continue;
      const teamB = b.team ?? teamOf(b.slot);
      if (teamA === teamB) continue;
      const specB = getFighterSpec(b.fighterId);
      const reach = Math.max(specA.attackRange, specB.attackRange) + 26;
      const dx = b.x - a.x;
      if (Math.abs(dx) <= reach && Math.abs(b.y - a.y) <= 96) {
        const aFacesB = dx * a.facing >= -24;
        const bFacesA = -dx * b.facing >= -24;
        if (!aFacesB || !bFacesA) continue;
        a.actionHitApplied = true;
        b.actionHitApplied = true;
        a.actionTimer = Math.min(a.actionTimer, 0.12);
        b.actionTimer = Math.min(b.actionTimer, 0.12);
        const dir = dx >= 0 ? 1 : -1;
        a.vx = -dir * 260;
        b.vx = dir * 260;
        a.squashX = 0.86;
        a.squashY = 1.16;
        b.squashX = 0.86;
        b.squashY = 1.16;
        const mx = (a.x + b.x) * 0.5;
        const my = Math.min(a.y, b.y) - 74;
        emitEvent(state, 'clash', mx, my, a.slot, '#FDE047', 1.3);
        addCallout(state, mx, my - 46, 'ĐỌ ĐÒN!', '#FDE047', 0.85, 1.2);
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.045);
        state.shakeTrauma = clamp(state.shakeTrauma + 0.34, 0, 1);
        state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + 0.4);
      }
    }
  }
}

function stepProjectiles(state: MatchState, dt: number): void {
  // Opposing projectile Clash & Cancellation! Similar power cancels both; stronger cuts through with reduced power!
  const clashedIds = new Set<number>();
  const windClearKinds = new Set<ProjectileKind>(['wind_gust', 'disco_wave', 'mega_scissor', 'tire_shockwave']);
  for (let i = 0; i < state.projectiles.length; i++) {
    const a = state.projectiles[i];
    if (clashedIds.has(a.id) || a.isTrap || a.ttl <= 0) continue;
    const teamA = a.ownerTeam ?? teamOf(a.ownerSlot);
    for (let j = i + 1; j < state.projectiles.length; j++) {
      const b = state.projectiles[j];
      if (clashedIds.has(b.id) || b.isTrap || b.ttl <= 0) continue;
      const teamB = b.ownerTeam ?? teamOf(b.ownerSlot);
      if (teamA === teamB) continue;
      const hitR = (a.radius + b.radius) * 0.92;
      if (Math.hypot(a.x - b.x, a.y - b.y) <= hitR) {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;

        // Wind/gust/shockwave blows away gas clouds immediately!
        if (a.kind === 'fart_cloud' && windClearKinds.has(b.kind)) {
          clashedIds.add(a.id);
          emitEvent(state, 'clash', mx, my, b.ownerSlot, '#7DD3FC', 1.2);
          addCallout(state, mx, my - 40, 'THỔI BAY MÙI!', '#7DD3FC', 0.85, 1.15);
          continue;
        }
        if (b.kind === 'fart_cloud' && windClearKinds.has(a.kind)) {
          clashedIds.add(b.id);
          emitEvent(state, 'clash', mx, my, a.ownerSlot, '#7DD3FC', 1.2);
          addCallout(state, mx, my - 40, 'THỔI BAY MÙI!', '#7DD3FC', 0.85, 1.15);
          continue;
        }

        const pA = projectilePower(a);
        const pB = projectilePower(b);
        const hi = Math.max(pA, pB);
        const lo = Math.max(1, Math.min(pA, pB));

        if (hi / lo <= 1.35) {
          // Equal or closely matched skills neutralize each other!
          clashedIds.add(a.id);
          clashedIds.add(b.id);
          emitEvent(state, 'clash', mx, my, a.ownerSlot, '#FDE047', 1.45);
          addCallout(state, mx, my - 44, 'TRIỆT TIÊU!', '#FDE047', 0.95, 1.28);
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
          state.shakeTrauma = clamp(state.shakeTrauma + 0.42, 0, 1);
          state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + 0.6);
          break;
        }

        // Stronger skill destroys weaker one and loses part of its power
        const strong = pA > pB ? a : b;
        const weak = pA > pB ? b : a;
        clashedIds.add(weak.id);
        strong.damage = Math.max(0, Math.round(strong.damage - weak.damage * 0.65));
        strong.radius = Math.max(18, Math.round(strong.radius * 0.88));
        strong.ttl *= 0.82;
        if (strong.damage <= 4) {
          clashedIds.add(strong.id);
        }
        emitEvent(state, 'clash', mx, my, strong.ownerSlot, '#38BDF8', 1.25);
        addCallout(state, mx, my - 40, 'ĐỌ CHIÊU!', '#38BDF8', 0.85, 1.18);
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.038);
        state.shakeTrauma = clamp(state.shakeTrauma + 0.28, 0, 1);
        state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + 0.4);
        if (clashedIds.has(a.id)) break;
      }
    }
  }

  const remaining: ProjectileState[] = [];

  for (const p of state.projectiles) {
    if (clashedIds.has(p.id)) continue;
    p.ttl -= dt;
    if (p.gravity) {
      p.vy += p.gravity * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Ground bounce or detonation
    if (p.y > GROUND_Y - 18) {
      if (p.bounceGround) {
        p.y = GROUND_Y - 18;
        p.vy = -Math.abs(p.vy) * 0.65;
      } else if (p.kind === 'word_bomb') {
        p.y = GROUND_Y - 18;
        p.ttl = 0;
      } else {
        p.y = GROUND_Y - 18;
      }
    }

    // Gentle homing curve for charm hearts & hypnosis spirals!
    const pTeam = p.ownerTeam ?? findFighterBySlot(state, p.ownerSlot)?.team ?? teamOf(p.ownerSlot);
    const livingEnemies = state.fighters
      .filter((f) => (f.team ?? teamOf(f.slot)) !== pTeam && f.action !== 'ko')
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const nearestTarget = livingEnemies[0];
    if (p.homing && p.ttl > 0.25 && nearestTarget) {
      const tx = nearestTarget.x - p.x;
      const ty = nearestTarget.y - 68 - p.y;
      const dist = Math.hypot(tx, ty) || 1;
      const spd = Math.hypot(p.vx, p.vy) || 400;
      p.vx += ((tx / dist) * spd - p.vx) * Math.min(1, dt * 3.8);
      p.vy += ((ty / dist) * spd - p.vy) * Math.min(1, dt * 3.8);
    }

    // Fart cloud friction
    if (p.kind === 'fart_cloud') {
      p.vx *= Math.exp(-2.2 * dt);
    }

    let consumed = false;

    // Active melee swings can shatter/cancel small incoming non-piercing projectiles!
    if (
      state.phase === 'fighting' &&
      !p.piercing &&
      !p.isTrap &&
      p.kind !== 'fart_cloud' &&
      p.kind !== 'word_mine' &&
      p.damage <= 18
    ) {
      for (const f of livingEnemies) {
        if (!isMeleeClashAction(f)) continue;
        const spec = getFighterSpec(f.fighterId);
        const fx = p.x - f.x;
        const fy = p.y - (f.y - 68);
        if (fx * f.facing >= -18 && Math.abs(fx) <= spec.attackRange + p.radius + 14 && Math.abs(fy) <= 92) {
          consumed = true;
          f.vx = -f.facing * 80;
          emitEvent(state, 'clash', p.x, p.y, f.slot, '#38BDF8', 1.2);
          addCallout(state, p.x, p.y - 42, 'PHÁ CHIÊU!', '#38BDF8', 0.8, 1.12);
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.03);
          state.shakeTrauma = clamp(state.shakeTrauma + 0.22, 0, 1);
          break;
        }
      }
    }

    if (!consumed && state.phase === 'fighting') {
      if (p.dotInterval > 0) {
        p.dotTimer -= dt;
        if (p.dotTimer <= 0) {
          let hitAnyDot = false;
          for (const enemy of livingEnemies) {
            const dx = enemy.x - p.x;
            const dy = enemy.y - 62 - p.y;
            const hitDist = p.radius + 32;
            if (dx * dx + dy * dy <= hitDist * hitDist) {
              hitAnyDot = true;
              if (enemy.reflectTimer > 0 && p.kind !== 'fart_cloud' && p.kind !== 'word_mine') {
                p.ownerSlot = enemy.slot;
                p.ownerTeam = enemy.team ?? teamOf(enemy.slot);
                p.vx = -p.vx * 1.15;
                p.hitSlots = [];
                p.ttl = Math.max(p.ttl, 0.9);
                emitEvent(state, 'reflect', p.x, p.y, enemy.slot, '#2DD4BF', 1.2);
                addCallout(state, enemy.x, enemy.y - 155, 'PHẢN ĐÒN YOGA!', '#2DD4BF', 0.95);
                break;
              }
              applyDamage(state, p.ownerSlot, enemy, p.damage, p.knockbackX, p.knockbackY, false, {
                slow: p.slowAmount,
                confuse: p.confuseDuration,
                callout: p.kind === 'fart_cloud' || p.kind === 'fart_tsunami' ? 'ỌE! THÚI!' : undefined,
                color: p.color,
              });
            }
          }
          if (hitAnyDot) {
            p.dotTimer = p.dotInterval;
          }
        }
      } else {
        for (const enemy of livingEnemies) {
          const dx = enemy.x - p.x;
          const dy = enemy.y - 62 - p.y;
          const hitDist = p.radius + 32;
          if (dx * dx + dy * dy > hitDist * hitDist) continue;

          // Lầy Yoga reflection!
          if (enemy.reflectTimer > 0 && p.kind !== 'fart_cloud' && p.kind !== 'word_mine') {
            p.ownerSlot = enemy.slot;
            p.ownerTeam = enemy.team ?? teamOf(enemy.slot);
            p.vx = -p.vx * 1.15;
            p.hitSlots = [];
            p.ttl = Math.max(p.ttl, 0.9);
            emitEvent(state, 'reflect', p.x, p.y, enemy.slot, '#2DD4BF', 1.2);
            addCallout(state, enemy.x, enemy.y - 155, 'PHẢN ĐÒN YOGA!', '#2DD4BF', 0.95);
            break;
          }

          if (p.hitSlots.includes(enemy.slot)) continue;
          p.hitSlots.push(enemy.slot);
          const heavy =
            p.damage >= 14 ||
            p.kind === 'boss_question' ||
            p.kind === 'word_bomb' ||
            p.kind === 'word_mine' ||
            p.kind === 'mega_scissor' ||
            p.kind === 'sonic_beam';

          applyDamage(state, p.ownerSlot, enemy, p.damage, p.knockbackX, p.knockbackY, heavy, {
            slow: p.slowAmount,
            confuse: p.confuseDuration,
            hypnotize: p.hypnotizeDuration,
            guardBreak: p.kind === 'boss_question',
            callout:
              p.kind === 'boss_question'
                ? 'PHÁ GIÁP VÉ BAY!'
                : p.kind === 'bubble_orb'
                  ? 'BỤP! BONG BÓNG!'
                  : p.kind === 'cow_charge'
                    ? 'BÒ HÚC BAY!'
                    : p.kind === 'lottery_ticket'
                      ? 'TRƯỢT VÉ SỐ!'
                      : p.kind === 'hypno_spiral' || p.kind === 'hypno_pendulum'
                        ? 'DẠ... CON TIN BỐ!'
                        : p.kind === 'word_bomb' || p.kind === 'word_mine'
                          ? 'BÙM!'
                          : p.kind === 'lie_bubble'
                            ? 'NÓI GÌ VẬY?!'
                            : p.kind === 'fangirl_rush'
                              ? 'A~ ĐẸP TRAI QUÁ!'
                              : undefined,
            color: p.color,
          });

          if (p.kind === 'word_bomb' || p.kind === 'word_mine') {
            emitEvent(state, 'skill_bomb', p.x, p.y, p.ownerSlot, '#EA580C', 1.5);
            state.shakeTrauma = clamp(state.shakeTrauma + 0.4, 0, 1);
          }

          if (!p.piercing) {
            if (p.explodeOnEnd) {
              if (p.kind !== 'word_bomb' && p.kind !== 'word_mine') {
                emitEvent(state, 'skill_bomb', p.x, p.y, p.ownerSlot, '#F97316', 1.4);
                state.shakeTrauma = clamp(state.shakeTrauma + 0.35, 0, 1);
              }
              addCallout(state, p.x, p.y - 45, 'BÙM!', '#FB923C', 0.85, 1.2);
              for (const blastEnemy of livingEnemies) {
                const blastDist = Math.hypot(blastEnemy.x - p.x, blastEnemy.y - 62 - p.y);
                if (blastDist <= p.radius + 78 && !p.hitSlots.includes(blastEnemy.slot)) {
                  p.hitSlots.push(blastEnemy.slot);
                  const dir = blastEnemy.x >= p.x ? 1 : -1;
                  applyDamage(state, p.ownerSlot, blastEnemy, p.damage, dir * 380, -340, true, {
                    callout: 'NỔ BANH XÁC!',
                    color: '#F97316',
                  });
                }
              }
            }
            consumed = true;
            break;
          }
        }
      }
    }

    // Explode on timeout for bombs/mines across ALL living enemies in blast radius
    if (!consumed && p.ttl <= 0 && p.explodeOnEnd) {
      emitEvent(state, 'skill_bomb', p.x, p.y, p.ownerSlot, '#F97316', 1.4);
      addCallout(state, p.x, p.y - 45, 'BÙM!', '#FB923C', 0.85, 1.2);
      state.shakeTrauma = clamp(state.shakeTrauma + 0.35, 0, 1);
      for (const enemy of livingEnemies) {
        const blastDist = Math.hypot(enemy.x - p.x, enemy.y - 62 - p.y);
        if (blastDist <= p.radius + 78 && !p.hitSlots.includes(enemy.slot)) {
          p.hitSlots.push(enemy.slot);
          const dir = enemy.x >= p.x ? 1 : -1;
          applyDamage(state, p.ownerSlot, enemy, p.damage, dir * 380, -340, true, {
            callout: 'NỔ BANH XÁC!',
            color: '#F97316',
          });
        }
      }
      consumed = true;
    }

    const inBounds = p.x >= ARENA_LEFT - 140 && p.x <= ARENA_RIGHT + 140;
    if (!consumed && p.ttl > 0 && inBounds) {
      remaining.push(p);
    }
  }

  state.projectiles = remaining;
}

const ITEM_KINDS: ItemKind[] = ['milk_tea', 'jackpot_ticket', 'battery', 'helmet'];

function stepItems(state: MatchState, dt: number): void {
  const items = state.items ?? [];
  state.items = items;
  state.itemSpawnTimer = (state.itemSpawnTimer ?? 10) - dt;
  if (state.itemSpawnTimer <= 0 && items.length < 2) {
    state.itemSpawnTimer = 10 + Math.random() * 4;
    const kind = ITEM_KINDS[Math.floor(Math.random() * ITEM_KINDS.length)];
    const x = ARENA_LEFT + 160 + Math.random() * (ARENA_RIGHT - ARENA_LEFT - 320);
    items.push({ id: state.nextEntityId++, kind, x, y: 120, vy: 60, ttl: 14 });
  }

  const kept: ArenaItem[] = [];
  for (const item of items) {
    item.ttl -= dt;
    if (item.ttl <= 0) continue;
    const prevY = item.y;
    item.vy += GRAVITY * 0.45 * dt;
    item.y += item.vy * dt;
    for (const plat of getStagePlatforms(state.stageTheme)) {
      if (item.vy >= 0 && item.x >= plat.x && item.x <= plat.x + plat.w && prevY <= plat.y && item.y >= plat.y) {
        item.y = plat.y;
        item.vy = 0;
        break;
      }
    }
    if (item.y >= GROUND_Y) {
      item.y = GROUND_Y;
      item.vy = 0;
    }

    let picked = false;
    for (const f of state.fighters) {
      if (f.action === 'ko') continue;
      if (Math.hypot(f.x - item.x, f.y - 46 - (item.y - 22)) <= 56) {
        picked = true;
        if (item.kind === 'milk_tea') {
          const heal = Math.round(f.maxHp * 0.22);
          f.hp = Math.min(f.maxHp, f.hp + heal);
          emitEvent(state, 'heal', f.x, f.y - 70, f.slot, '#22C55E', 1.2);
          addCallout(state, f.x, f.y - 165, `TRÀ SỮA +${heal}!`, '#4ADE80', 1.0, 1.15);
        } else if (item.kind === 'jackpot_ticket') {
          f.energy = f.maxEnergy;
          emitEvent(state, 'item_pickup', f.x, f.y - 70, f.slot, '#FDE047', 1.3);
          addCallout(state, f.x, f.y - 165, 'TRÚNG SỐ! FULL NỘ!', '#FDE047', 1.1, 1.2);
        } else if (item.kind === 'battery') {
          f.speedBuffTimer = Math.max(f.speedBuffTimer, 6);
          f.armorTimer = Math.max(f.armorTimer, 2);
          emitEvent(state, 'item_pickup', f.x, f.y - 70, f.slot, '#38BDF8', 1.2);
          addCallout(state, f.x, f.y - 165, 'PIN BOSCH +TỐC!', '#38BDF8', 1.0, 1.15);
        } else {
          f.armorTimer = Math.max(f.armorTimer, 6);
          emitEvent(state, 'item_pickup', f.x, f.y - 70, f.slot, '#F59E0B', 1.2);
          addCallout(state, f.x, f.y - 165, 'MŨ BẢO HIỂM +GIÁP!', '#FBBF24', 1.0, 1.15);
        }
        state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + 0.3);
        break;
      }
    }
    if (!picked) kept.push(item);
  }
  state.items = kept;
}

function stepHazard(state: MatchState, dt: number): void {
  const hz = state.hazard ?? null;
  if (!hz) {
    state.hazardCooldown = (state.hazardCooldown ?? 13) - dt;
    if (state.hazardCooldown <= 0) {
      state.hazardCooldown = 14 + Math.random() * 5;
      const theme = state.stageTheme ?? 'sunset';
      const living = state.fighters.filter((f) => f.action !== 'ko');
      if (theme === 'neon') {
        const target = living[Math.floor(Math.random() * living.length)] ?? state.fighters[0];
        const next: StageHazard = {
          id: state.nextEntityId++,
          kind: 'neon_lightning',
          x: clamp(target.x + (Math.random() - 0.5) * 80, ARENA_LEFT + 90, ARENA_RIGHT - 90),
          y: GROUND_Y,
          vx: 0,
          warnTimer: 1.25,
          active: false,
          ttl: 0.45,
          hitSlots: [],
        };
        state.hazard = next;
        emitEvent(state, 'hazard_warn', next.x, GROUND_Y - 60, undefined, '#F43F5E', 1);
      } else {
        const fromLeft = Math.random() < 0.5;
        const speed =
          theme === 'traffic' ? 760 :
          theme === 'pasture' ? 680 :
          theme === 'karaoke' ? 640 :
          theme === 'wc' ? 690 :
          610;
        const kind =
          theme === 'pasture' ? 'cow_stampede' :
          theme === 'karaoke' ? 'flying_mic' :
          theme === 'wc' ? 'slip_soap' :
          theme === 'traffic' ? 'ninjalead_scooter' :
          'sunset_tire';
        const next: StageHazard = {
          id: state.nextEntityId++,
          kind,
          x: fromLeft ? ARENA_LEFT - 120 : ARENA_RIGHT + 120,
          y: kind === 'flying_mic' ? GROUND_Y - 58 : GROUND_Y,
          vx: fromLeft ? speed : -speed,
          warnTimer: 1.15,
          active: false,
          ttl: 3.1,
          hitSlots: [],
        };
        state.hazard = next;
        emitEvent(state, 'hazard_warn', fromLeft ? ARENA_LEFT + 90 : ARENA_RIGHT - 90, GROUND_Y - 80, undefined, '#F59E0B', 1);
      }
    }
    return;
  }

  if (!hz.active) {
    hz.warnTimer -= dt;
    if (hz.warnTimer <= 0) {
      hz.active = true;
      state.shakeTrauma = clamp(state.shakeTrauma + 0.28, 0, 1);
      if (hz.kind === 'neon_lightning') {
        emitEvent(state, 'skill_bomb', hz.x, GROUND_Y - 90, undefined, '#38BDF8', 1.3);
      } else if (hz.kind === 'cow_stampede') {
        emitEvent(state, 'skill_cow', clamp(hz.x, ARENA_LEFT, ARENA_RIGHT), GROUND_Y - 60, undefined, '#FDE047', 1.1);
      } else {
        emitEvent(state, 'skill_tire', clamp(hz.x, ARENA_LEFT, ARENA_RIGHT), GROUND_Y - 60, undefined, '#FB923C', 1.1);
      }
    }
    return;
  }

  hz.ttl -= dt;
  hz.x += hz.vx * dt;
  for (const f of state.fighters) {
    if (f.action === 'ko' || f.invulnTimer > 0 || hz.hitSlots.includes(f.slot)) continue;
    const hit =
      hz.kind === 'neon_lightning'
        ? Math.abs(f.x - hz.x) < 58
        : Math.abs(f.x - hz.x) < 62 && f.y > GROUND_Y - 78;
    if (hit) {
      hz.hitSlots.push(f.slot);
      // Fair non-lethal environmental hazard (leaves >= 1 HP)
      if (f.armorTimer <= 0 && f.action !== 'block') {
        f.hp = Math.max(1, f.hp - 10);
        f.vx = hz.vx !== 0 ? Math.sign(hz.vx) * 340 : (f.x >= hz.x ? 1 : -1) * 260;
        f.vy = -340;
        f.grounded = false;
        f.hitFlashTimer = 0.2;
        addCallout(
          state,
          f.x,
          f.y - 160,
          hz.kind === 'cow_stampede' ? 'BÒ HÚC!' :
          hz.kind === 'neon_lightning' ? 'SÉT ĐÁNH!' :
          hz.kind === 'flying_mic' ? 'MICRO HÚ!' :
          hz.kind === 'slip_soap' ? 'TRƠN XÀ BÔNG!' :
          hz.kind === 'ninjalead_scooter' ? 'NINJA LEAD!' :
          'LỐP CÁN!',
          '#FB923C',
          0.95,
          1.15
        );
        emitEvent(state, 'hit_heavy', f.x, f.y - 70, f.slot, '#FB923C', 1.1);
      } else {
        emitEvent(state, 'block', f.x, f.y - 70, f.slot, '#38BDF8', 0.9);
      }
      state.shakeTrauma = clamp(state.shakeTrauma + 0.35, 0, 1);
      state.crowdExcitement = Math.min(1, (state.crowdExcitement ?? 0) + 0.4);
    }
  }
  if (hz.ttl <= 0 || hz.x < ARENA_LEFT - 260 || hz.x > ARENA_RIGHT + 260) {
    state.hazard = null;
  }
}

export function stepMatch(
  state: MatchState,
  inputs: InputState[],
  rawDt: number
): MatchEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.events = [];
  state.tick += 1;

  // Real-time visual timers tick even during hitstop
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.2);
  state.ultFlashTimer = Math.max(0, state.ultFlashTimer - dt);
  state.crowdExcitement = Math.max(0, (state.crowdExcitement ?? 0) - dt * 0.42);
  state.lastHitZoomTimer = Math.max(0, (state.lastHitZoomTimer ?? 0) - dt);

  for (const f of state.fighters) {
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
  }

  // Update comic callouts
  state.callouts = state.callouts.filter((c) => {
    c.ttl -= dt;
    c.y -= dt * 36;
    return c.ttl > 0;
  });

  // Ultimate Super Freeze Cut-In Intro: pauses combat briefly while displaying dramatic slash portrait, then fires!
  if ((state.ultIntroTimer ?? 0) > 0) {
    state.ultIntroTimer = Math.max(0, (state.ultIntroTimer ?? 0) - dt);
    if ((state.ultIntroTimer ?? 0) <= 0 && state.ultPendingSlot !== null && state.ultPendingSlot !== undefined) {
      const caster = findFighterBySlot(state, state.ultPendingSlot);
      state.ultPendingSlot = null;
      if (caster && caster.action !== 'ko') {
        fireUltimatePayload(state, caster);
      }
    }
    return state.events;
  }

  // Hitstop freeze
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return state.events;
  }

  // Phase machine
  if (state.phase === 'countdown') {
    state.phaseTimer -= dt;
    for (const f of state.fighters) {
      stepFighter(state, f, getLivingNearestOpponent(state, f), emptyInput(), dt);
    }
    if (state.phaseTimer <= 0) {
      state.phase = 'fighting';
      state.phaseTimer = 0;
      addCallout(state, ARENA_WIDTH / 2, GROUND_Y - 210, 'CHIẾN!', '#EF4444', 0.85, 1.5);
      emitEvent(state, 'round_start', ARENA_WIDTH / 2, GROUND_Y - 140);
    }
    return state.events;
  }

  if (state.phase === 'fighting') {
    state.roundTimer = Math.max(0, state.roundTimer - dt);
    resolveMeleeClashes(state);
    for (let i = 0; i < state.fighters.length; i++) {
      const f = state.fighters[i];
      stepFighter(state, f, getLivingNearestOpponent(state, f), inputs[i] ?? emptyInput(), dt);
    }
    for (let i = 0; i < state.fighters.length; i++) {
      for (let j = i + 1; j < state.fighters.length; j++) {
        resolveFighterPushApart(state.fighters[i], state.fighters[j]);
      }
    }
    stepProjectiles(state, dt);
    stepItems(state, dt);
    stepHazard(state, dt);

    // Timeout resolution by team HP percentage
    if (state.roundTimer <= 0 && state.phase === 'fighting') {
      const teamHpRatio = (team: 0 | 1) => {
        const members = state.fighters.filter((f) => (f.team ?? teamOf(f.slot)) === team);
        const cur = members.reduce((s, m) => s + m.hp, 0);
        const max = Math.max(1, members.reduce((s, m) => s + m.maxHp, 0));
        return cur / max;
      };
      const t0 = teamHpRatio(0);
      const t1 = teamHpRatio(1);
      if (t0 > t1) {
        state.wins[0] += 1;
        state.roundWinnerSlot = 0;
        for (const f of state.fighters) {
          if ((f.team ?? teamOf(f.slot)) === 0 && f.action !== 'ko' && f.hp > 0) {
            f.action = 'victory';
          }
        }
      } else if (t1 > t0) {
        state.wins[1] += 1;
        state.roundWinnerSlot = 1;
        for (const f of state.fighters) {
          if ((f.team ?? teamOf(f.slot)) === 1 && f.action !== 'ko' && f.hp > 0) {
            f.action = 'victory';
          }
        }
      } else {
        state.roundWinnerSlot = 'draw';
      }
      state.phase = 'round_end';
      state.phaseTimer = 2.1;
      addCallout(state, ARENA_WIDTH / 2, GROUND_Y - 200, 'HẾT GIỜ!', '#F59E0B', 1.5, 1.4);
    }
    return state.events;
  }

  if (state.phase === 'round_end') {
    state.phaseTimer -= dt;
    // Dramatic Slow-Mo K.O. for the first ~0.8s after finishing blow!
    const koDt = state.phaseTimer > 1.3 ? dt * 0.28 : dt;
    for (const f of state.fighters) {
      stepFighter(state, f, getLivingNearestOpponent(state, f), emptyInput(), koDt);
    }
    if (state.phaseTimer <= 0) {
      if (state.wins[0] >= WINS_NEEDED || state.wins[1] >= WINS_NEEDED) {
        state.phase = 'match_end';
        state.winnerSlot = state.wins[0] >= WINS_NEEDED ? 0 : 1;
        emitEvent(state, 'victory', ARENA_WIDTH / 2, GROUND_Y - 120, state.winnerSlot);
      } else {
        state.round += 1;
        resetForNextRound(state);
      }
    }
    return state.events;
  }

  // match_end
  for (const f of state.fighters) {
    stepFighter(state, f, getLivingNearestOpponent(state, f), emptyInput(), dt);
  }
  return state.events;
}
