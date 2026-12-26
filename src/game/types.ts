export type FighterId =
  | 'chi_nho'
  | 'thu_nginh'
  | 'chanh_tho'
  | 'bo_khang'
  | 'james_jesp'
  | 'bu_ngao'
  | 'dat_mit'
  | 'than_lan'
  | 'o_chan'
  | 'lay';

export type GameMode = 'ai' | 'local' | 'online' | '2v2';

export type StageTheme = 'sunset' | 'neon' | 'pasture' | 'karaoke' | 'wc' | 'traffic';

export type AiDifficulty = 'easy' | 'normal' | 'hard';

export type ScreenState = 'title' | 'lobby' | 'select' | 'playing' | 'paused' | 'gameover';

export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'block'
  | 'dash'
  | 'attack'
  | 'skill1'
  | 'skill2'
  | 'ult'
  | 'hurt'
  | 'ko'
  | 'victory';

export type SpecialForm = 'none' | 'tire' | 'grandpa' | 'yoga' | 'aerobics' | 'flex' | 'sprint' | 'princess';

export type SkinId = 'default' | 'skin_1' | 'skin_2' | 'skin_3' | 'skin_4';

export type SkinAnimStyle =
  | 'classic'
  | 'martial'
  | 'royal'
  | 'cyber'
  | 'comedy';

export type SkinVfxStyle =
  | 'standard'
  | 'sakura_blade'
  | 'neon_arc'
  | 'golden_spark'
  | 'bubble_pop'
  | 'toxic_flame'
  | 'frost_crystal'
  | 'confetti_party'
  | 'inferno'
  | 'retro_pixel';

export type SkinSfxStyle =
  | 'classic'
  | 'brass_comedy'
  | 'cyber_synth'
  | 'royal_chime'
  | 'heavy_bass';

export type SkinOutfitTheme =
  | 'polo'
  | 'street'
  | 'royal'
  | 'cyber'
  | 'suit'
  | 'sport'
  | 'retro'
  | 'comedy';

export type SkinHeadgear =
  | 'none'
  | 'crown'
  | 'visor'
  | 'cap'
  | 'halo'
  | 'helmet'
  | 'bandana'
  | 'horns'
  | 'non_la'
  | 'flower';

export type SkinPropVariant =
  | 'default'
  | 'barber_shears'
  | 'crab_claws'
  | 'plasma_blade'
  | 'moon_wand_scissors'
  | 'durian'
  | 'hazmat_pack'
  | 'chili_pepper'
  | 'skunk_perfume'
  | 'delivery_box'
  | 'lightning_wings'
  | 'cheetah_tail'
  | 'kunai_scroll'
  | 'gold_bullion'
  | 'cowboy_lasso'
  | 'bamboo_buffalo'
  | 'matador_cape'
  | 'captain_jet'
  | 'idol_bubble_wand'
  | 'flamingo_float'
  | 'coffee_deadline'
  | 'f1_helmet'
  | 'bulldozer_tread'
  | 'donut_sprinkles'
  | 'tron_wheel'
  | 'taichi_sling'
  | 'candy_cane_sleigh'
  | 'wizard_staff'
  | 'beach_umbrella'
  | 'dino_ridge'
  | 'firework_tubes'
  | 'frying_pan'
  | 'specops_c4'
  | 'kpop_lightstick'
  | 'cupid_bow'
  | 'mafia_rose'
  | 'royal_bouquet'
  | 'boombox_80s'
  | 'monk_beads'
  | 'dj_turntable'
  | 'panda_bamboo';

export interface SkinDef {
  id: SkinId;
  skinKey: string;
  fighterId: FighterId;
  name: string;
  tagline: string;
  badgeColor: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  inkColor: string;
  skinToneOverride?: string;
  lipColor: string;
  hairColorOverride?: string;
  outfitTheme: SkinOutfitTheme;
  headgear: SkinHeadgear;
  propVariant: SkinPropVariant;
  animStyle: SkinAnimStyle;
  vfxStyle: SkinVfxStyle;
  sfxStyle: SkinSfxStyle;
  pitchMult: number;
  oscWave: 'triangle' | 'sawtooth' | 'square' | 'sine';
  accentHarmonic?: number;
}

export interface SkillSpec {
  name: string;
  shortName: string;
  description: string;
  cooldown: number;
  damage: number;
}

export interface FighterSpec {
  id: FighterId;
  name: string;
  nickname: string;
  gender: 'male' | 'female';
  heightCm: number;
  heightScale: number;
  build: 'muscular' | 'tall' | 'athletic' | 'average' | 'chubby' | 'compact';
  hasGlasses: boolean;
  accentColor: string;
  secondaryColor: string;
  hairColor: string;
  hairStyle:
    | 'ponytail'
    | 'spiky'
    | 'runner'
    | 'parted'
    | 'slick'
    | 'buzz'
    | 'fluffy'
    | 'crest'
    | 'curtain'
    | 'round';
  maxHp: number;
  moveSpeed: number;
  jumpForce: number;
  attackDamage: number;
  attackRange: number;
  tagline: string;
  normalAttackName: string;
  skill1: SkillSpec;
  skill2: SkillSpec;
  ultimate: SkillSpec;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  block: boolean;
  dash: boolean;
  attack: boolean;
  skill1: boolean;
  skill2: boolean;
  ult: boolean;
}

export interface FighterState {
  slot: number;
  team?: 0 | 1;
  fighterId: FighterId;
  skinId?: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  action: FighterAction;
  actionTimer: number;
  actionDuration: number;
  actionHitApplied: boolean;
  comboStep: number;
  comboCount: number;
  comboResetTimer: number;
  comboChainResetTimer?: number;
  cdSkill1: number;
  cdSkill2: number;
  cdDash: number;
  invulnTimer: number;
  hitFlashTimer: number;
  armorTimer: number;
  reflectTimer: number;
  speedBuffTimer: number;
  slowTimer: number;
  confuseTimer: number;
  hypnotizeTimer?: number;
  specialForm: SpecialForm;
  formTimer: number;
  walkCycle: number;
  squashX: number;
  squashY: number;
  coyoteTimer: number;
  jumpBufferedTimer: number;
  parryTimer?: number;
  attackBufferedTimer?: number;
  skill1BufferedTimer?: number;
  skill2BufferedTimer?: number;
  ultBufferedTimer?: number;
  doubleJumpUsed?: boolean;
  flipTimer?: number;
  prevInput: InputState;
}

export type ProjectileKind =
  | 'scissor_wave'
  | 'fart_cloud'
  | 'wind_gust'
  | 'music_note'
  | 'mic_feedback'
  | 'hypno_spiral'
  | 'hypno_pendulum'
  | 'cow_charge'
  | 'lottery_ticket'
  | 'boss_question'
  | 'lie_bubble'
  | 'tire_shockwave'
  | 'milk_bottle'
  | 'stroller'
  | 'word_bomb'
  | 'word_mine'
  | 'fangirl_rush'
  | 'heart_orb'
  | 'disco_wave'
  | 'mega_scissor'
  | 'fart_tsunami'
  | 'sonic_beam'
  | 'lie_tornado'
  | 'bubble_orb';

export interface ProjectileState {
  id: number;
  ownerSlot: number;
  ownerTeam?: 0 | 1;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  ttl: number;
  maxTtl: number;
  piercing: boolean;
  dotInterval: number;
  dotTimer: number;
  label?: string;
  color: string;
  secondaryColor?: string;
  hitSlots: number[];
  slowAmount?: number;
  confuseDuration?: number;
  hypnotizeDuration?: number;
  homing?: boolean;
  isTrap?: boolean;
  explodeOnEnd?: boolean;
  gravity?: number;
  bounceGround?: boolean;
}

export interface ComicCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
  scale: number;
}

export type ItemKind = 'milk_tea' | 'jackpot_ticket' | 'battery' | 'helmet';

export interface ArenaItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  vy: number;
  ttl: number;
}

export type StageHazardKind =
  | 'cow_stampede'
  | 'neon_lightning'
  | 'sunset_tire'
  | 'flying_mic'
  | 'slip_soap'
  | 'ninjalead_scooter';

export interface StageHazard {
  id: number;
  kind: StageHazardKind;
  x: number;
  y: number;
  vx: number;
  warnTimer: number;
  active: boolean;
  ttl: number;
  hitSlots: number[];
}

export type MatchEventType =
  | 'hit_light'
  | 'hit_heavy'
  | 'block'
  | 'jump'
  | 'dash'
  | 'ko'
  | 'round_start'
  | 'victory'
  | 'defeat'
  | 'clash'
  | 'item_pickup'
  | 'hazard_warn'
  | 'skill_scissor'
  | 'skill_fart'
  | 'skill_sprint'
  | 'skill_sing'
  | 'skill_mic_buzz'
  | 'skill_hypno'
  | 'skill_bluff_trap'
  | 'skill_cow'
  | 'skill_lottery'
  | 'skill_lie'
  | 'skill_tire'
  | 'skill_grandpa'
  | 'skill_bomb'
  | 'skill_fangirl'
  | 'skill_aerobics'
  | 'skill_yoga'
  | 'ult_cast'
  | 'heal'
  | 'reflect';

export interface MatchEvent {
  id: number;
  type: MatchEventType;
  x: number;
  y: number;
  slot?: number;
  fighterId?: FighterId;
  skinId?: SkinId;
  color?: string;
  intensity?: number;
}

export type RoundPhase = 'countdown' | 'fighting' | 'round_end' | 'match_end';

export interface MatchState {
  tick: number;
  round: number;
  maxRounds: number;
  wins: [number, number];
  phase: RoundPhase;
  phaseTimer: number;
  roundTimer: number;
  hitstopTimer: number;
  shakeTrauma: number;
  ultFlashTimer: number;
  ultFlashColor: string;
  ultBannerText: string;
  ultBannerSlot: number;
  ultIntroTimer?: number;
  ultIntroMax?: number;
  ultIntroSlot?: number;
  ultPendingSlot?: number | null;
  winnerSlot: number | null;
  roundWinnerSlot: number | 'draw' | null;
  hpMultiplier?: number;
  teamSize?: 1 | 2;
  stageTheme?: StageTheme;
  items?: ArenaItem[];
  itemSpawnTimer?: number;
  hazard?: StageHazard | null;
  hazardCooldown?: number;
  crowdExcitement?: number;
  lastHitZoomTimer?: number;
  lastHitFocusX?: number;
  fighters: FighterState[];
  projectiles: ProjectileState[];
  callouts: ComicCallout[];
  events: MatchEvent[];
  nextEntityId: number;
  damageDealt: [number, number];
  maxCombo: [number, number];
}

export interface RoomPlayerInfo {
  slot: number;
  team?: 0 | 1;
  seat?: number;
  name: string;
  fighterId: FighterId;
  skinId?: SkinId;
  ready: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: 'waiting' | 'selecting' | 'playing' | 'finished';
  /** Slot of the current room host (migrates to a connected player when host leaves). */
  hostSlot?: number;
  teamSize?: 1 | 2;
  maxPlayers?: number;
  customMode?: boolean;
  hpMultiplier?: number;
  stageTheme?: StageTheme;
  pickTimer?: number;
  players: (RoomPlayerInfo | null)[];
}

export type ClientMessage =
  | { type: 'create_room'; playerName: string; teamSize?: 1 | 2; customMode?: boolean }
  | { type: 'join_room'; code: string; playerName: string }
  | { type: 'resume_session'; token: string }
  | { type: 'select_fighter'; fighterId: FighterId; skinId?: SkinId }
  | { type: 'select_skin'; skinId: SkinId }
  | { type: 'set_team'; team: 0 | 1 }
  | { type: 'move_seat'; seat: number }
  | { type: 'set_hp_multiplier'; hpMultiplier: number }
  | { type: 'set_stage_theme'; stageTheme: StageTheme }
  | { type: 'toggle_ready'; ready: boolean }
  | { type: 'start_pick_phase' }
  | { type: 'start_custom_match' }
  | { type: 'input'; input: InputState }
  | { type: 'request_rematch' }
  | { type: 'client_ping'; ts: number }
  | { type: 'leave_room' };

export type ServerMessage =
  | { type: 'room_joined'; code: string; slot: number; room: RoomSnapshot; sessionToken: string }
  | { type: 'room_update'; room: RoomSnapshot }
  | { type: 'room_notice'; message: string; tone?: 'info' | 'warn' }
  | { type: 'room_error'; message: string }
  | { type: 'match_state'; state: MatchState; events: MatchEvent[] }
  | { type: 'server_pong'; ts: number }
  | { type: 'opponent_disconnected'; message: string };
