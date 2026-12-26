import { emptyInput } from './engine.ts';
import type { AiDifficulty, InputState, MatchState } from './types.ts';

export interface BotBrain {
  decisionTimer: number;
  desiredIntent: 'approach' | 'retreat' | 'pressure' | 'block' | 'jump_in';
  jumpCooldown: number;
}

export function createBotBrain(): BotBrain {
  return {
    decisionTimer: 0.4,
    desiredIntent: 'approach',
    jumpCooldown: 0.5,
  };
}

export function computeBotInput(
  state: MatchState,
  botSlot: number,
  brain: BotBrain,
  dt: number,
  difficulty: AiDifficulty = 'normal'
): InputState {
  const input = emptyInput();
  if (state.phase !== 'fighting') return input;

  const isEasy = difficulty === 'easy';
  const isHard = difficulty === 'hard';
  const reactionMult = isEasy ? 0.35 : isHard ? 1.55 : 1.0;

  const self = state.fighters.find((f) => f.slot === botSlot) ?? state.fighters[botSlot];
  if (!self || self.action === 'ko') return input;
  const myTeam = self.team ?? (botSlot % 2 === 0 ? 0 : 1);
  const enemies = state.fighters.filter(
    (f) => (f.team ?? (f.slot % 2 === 0 ? 0 : 1)) !== myTeam && f.action !== 'ko'
  );
  const opp =
    enemies.sort((a, b) => Math.abs(a.x - self.x) - Math.abs(b.x - self.x))[0] ??
    state.fighters[botSlot === 0 ? 1 : 0];
  if (!opp) return input;

  const dx = opp.x - self.x;
  const dist = Math.abs(dx);
  const towardRight = dx > 0;

  brain.decisionTimer -= dt;
  brain.jumpCooldown = Math.max(0, brain.jumpCooldown - dt);

  // Detect incoming enemy projectile for reactive jump or block
  const incomingProj = state.projectiles.find(
    (p) =>
      (p.ownerTeam ?? (p.ownerSlot % 2 === 0 ? 0 : 1)) !== myTeam &&
      Math.abs(p.x - self.x) < 170 &&
      Math.sign(p.vx) === Math.sign(self.x - p.x)
  );

  if (incomingProj) {
    if (self.fighterId === 'lay' && self.cdSkill2 <= 0) {
      input.skill2 = true;
      return input;
    }
    if (brain.jumpCooldown <= 0 && self.grounded && Math.random() < (isEasy ? 0.15 : isHard ? 0.65 : 0.45)) {
      input.jump = true;
      brain.jumpCooldown = isHard ? 0.75 : 1.1;
      return input;
    }
    if (!isEasy || Math.random() < 0.35) {
      input.block = true;
      return input;
    }
  }

  if (brain.decisionTimer <= 0) {
    brain.decisionTimer = 0.28 + Math.random() * 0.34;
    const roll = Math.random();
    if (dist > 340) {
      brain.desiredIntent = roll < 0.72 ? 'approach' : 'jump_in';
    } else if (dist < 115) {
      if (opp.action === 'attack' || opp.action === 'skill1') {
        brain.desiredIntent = roll < 0.42 ? 'block' : 'pressure';
      } else {
        brain.desiredIntent = roll < 0.62 ? 'pressure' : 'retreat';
      }
    } else {
      brain.desiredIntent = roll < 0.52 ? 'approach' : roll < 0.8 ? 'pressure' : 'jump_in';
    }
  }

  // Movement according to intent
  if (brain.desiredIntent === 'approach' || brain.desiredIntent === 'jump_in') {
    if (towardRight) input.right = true;
    else input.left = true;
    if (brain.desiredIntent === 'jump_in' && self.grounded && brain.jumpCooldown <= 0 && dist < 310) {
      input.jump = true;
      brain.jumpCooldown = 1.4;
    }
  } else if (brain.desiredIntent === 'retreat') {
    if (towardRight) input.left = true;
    else input.right = true;
  } else if (brain.desiredIntent === 'block') {
    input.block = true;
    return input;
  }

  // Fire Ultimate when ready and reasonably aligned
  if (self.energy >= self.maxEnergy && dist < 560 && Math.random() < 0.14 * reactionMult) {
    input.ult = true;
    return input;
  }

  // Skill 1 usage (ranged/gap-close)
  if (self.cdSkill1 <= 0 && dist < 440 && dist > 65 && Math.random() < 0.08 * reactionMult) {
    input.skill1 = true;
    return input;
  }

  // Skill 2 usage (defensive, mobility, or traps)
  if (self.cdSkill2 <= 0 && Math.random() < 0.055 * reactionMult) {
    if (self.fighterId === 'lay' && self.hp < self.maxHp * 0.75) {
      input.skill2 = true;
      return input;
    }
    if (dist < 320) {
      input.skill2 = true;
      return input;
    }
  }

  // Close-range melee
  if (dist <= 98 && Math.random() < 0.24 * reactionMult) {
    input.attack = true;
  }

  // Occasional dash to close distance
  if (self.cdDash <= 0 && dist > 260 && dist < 460 && Math.random() < 0.04) {
    input.dash = true;
  }

  return input;
}
