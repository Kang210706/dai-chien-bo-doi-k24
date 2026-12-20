import { useCallback, useEffect, useRef, useState } from 'react';
import { BattleHud, type HudSnapshot } from './components/BattleHud.tsx';
import { MatchModal } from './components/MatchModal.tsx';
import { OnlineLobbyModal } from './components/OnlineLobbyModal.tsx';
import { RosterSelectScreen } from './components/RosterSelectScreen.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';
import { computeBotInput, createBotBrain } from './game/ai.ts';
import { soundEngine } from './game/audio.ts';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  GRAVITY,
  GROUND_Y,
  createMatchState,
  emptyInput,
  getStagePlatforms,
  stepMatch,
} from './game/engine.ts';
import { ParticlePool } from './game/particles.ts';
import {
  preloadStageAssets,
  renderEntranceTransition,
  renderMatchFrame,
  renderTitleIntroFrame,
} from './game/renderer.ts';
import { FIGHTER_ROSTER, getFighterSpec } from './game/roster.ts';
import type {
  AiDifficulty,
  FighterId,
  GameMode,
  InputState,
  MatchState,
  RoomSnapshot,
  ScreenState,
  ServerMessage,
  StageTheme,
} from './game/types.ts';
import { RoomSocketClient } from './net/roomSocket.ts';
import { normalizeRoomCode } from './shared/roomLogic.ts';

function buildHudSnapshot(
  state: MatchState,
  ghostHp: [number, number],
  p1Label: string,
  p2Label: string,
  pingMs: number | null = null,
  fps: number | null = null
): HudSnapshot {
  const t0 = state.fighters.filter((f) => (f.team ?? f.slot % 2) === 0);
  const t1 = state.fighters.filter((f) => (f.team ?? f.slot % 2) === 1);
  const f0 = t0[0] ?? state.fighters[0];
  const f1 = t1[0] ?? f0;
  const isTeamBar = state.fighters.length !== 2 || t0.length !== 1 || t1.length !== 1;
  const team0Hp = t0.reduce((s, f) => s + f.hp, 0);
  const team0Max = Math.max(1, t0.reduce((s, f) => s + f.maxHp, 0));
  const team1Hp = t1.reduce((s, f) => s + f.hp, 0);
  const team1Max = Math.max(1, t1.reduce((s, f) => s + f.maxHp, 0));
  return {
    p1Id: f0.fighterId,
    p2Id: f1.fighterId,
    p1Name: isTeamBar ? `TEAM XANH (${t0.length})` : p1Label,
    p2Name: isTeamBar ? `TEAM ĐỎ (${t1.length})` : p2Label,
    p1Hp: team0Hp,
    p1MaxHp: team0Max,
    p1GhostHp: ghostHp[0],
    p1Energy: f0.energy,
    p1Combo: f0.comboCount,
    p1Cd1: f0.cdSkill1,
    p1Cd2: f0.cdSkill2,
    p1Confused: f0.confuseTimer > 0,
    p2Hp: team1Hp,
    p2MaxHp: team1Max,
    p2GhostHp: ghostHp[1],
    p2Energy: f1.energy,
    p2Combo: f1.comboCount,
    p2Cd1: f1.cdSkill1,
    p2Cd2: f1.cdSkill2,
    p2Confused: f1.confuseTimer > 0,
    round: state.round,
    wins: [state.wins[0], state.wins[1]],
    roundTimer: state.roundTimer,
    phase: state.phase,
    phaseTimer: state.phaseTimer,
    ultBannerText: (state.ultIntroTimer ?? 0) > 0 ? '' : state.ultBannerText,
    ultFlashTimer: state.ultFlashTimer,
    pingMs,
    fps,
  };
}

function inputsEqual(a: InputState, b: InputState): boolean {
  return (
    a.left === b.left &&
    a.right === b.right &&
    a.jump === b.jump &&
    a.block === b.block &&
    a.dash === b.dash &&
    a.attack === b.attack &&
    a.skill1 === b.skill1 &&
    a.skill2 === b.skill2 &&
    a.ult === b.ult
  );
}

export default function App() {
  const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
  const autostart = params.get('autostart') === '1';
  const initialRoomParam = normalizeRoomCode(params.get('room') ?? '');

  const [screen, setScreen] = useState<ScreenState>(() => {
    if (autostart) return 'playing';
    if (initialRoomParam.length >= 4) return 'lobby';
    return 'title';
  });
  const [mode, setMode] = useState<GameMode>(() => (initialRoomParam.length >= 4 ? 'online' : 'ai'));
  const [p1Id, setP1Id] = useState<FighterId>('bo_khang');
  const [p2Id, setP2Id] = useState<FighterId>('chi_nho');
  const [p3Id, setP3Id] = useState<FighterId>('thu_nginh');
  const [p4Id, setP4Id] = useState<FighterId>('james_jesp');
  const [hpMultiplier, setHpMultiplier] = useState<number>(1);
  const [stageTheme, setStageTheme] = useState<StageTheme>('sunset');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('normal');
  const [activePickSlot, setActivePickSlot] = useState<number>(0);
  const [muted, setMuted] = useState(false);
  const [bgmMuted, setBgmMuted] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [touchScale, setTouchScale] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('k24_touch_scale'));
      return v >= 0.8 && v <= 1.2 ? v : 1;
    } catch { return 1; }
  });
  const [touchOpacity, setTouchOpacity] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('k24_touch_opacity'));
      return v >= 0.3 && v <= 1 ? v : 0.85;
    } catch { return 0.85; }
  });
  const [stats, setStats] = useState<{ wins: number; losses: number; streak: number; bestStreak: number }>(() => {
    try {
      const raw = localStorage.getItem('k24_stats');
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return { wins: 0, losses: 0, streak: 0, bestStreak: 0 };
  });
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 900 || 'ontouchstart' in window;
  });

  // Online room state
  const [onlineRoom, setOnlineRoom] = useState<RoomSnapshot | null>(null);
  const [onlineSlot, setOnlineSlot] = useState<number | null>(null);
  const [lobbyConnecting, setLobbyConnecting] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [lobbyCustomDefault, setLobbyCustomDefault] = useState(false);
  const pingMsRef = useRef<number | null>(null);

  // Match end frozen snapshot
  const [endSummary, setEndSummary] = useState<{
    winnerText: string;
    subText: string;
    wins: [number, number];
    damageDealt: [number, number];
    maxCombo: [number, number];
    p1Name: string;
    p2Name: string;
  } | null>(null);

  // Refs for decoupled 60Hz loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenRef = useRef<ScreenState>(screen);
  const modeRef = useRef<GameMode>(mode);
  const onlineSlotRef = useRef<number | null>(onlineSlot);
  const onlineRoomRef = useRef<RoomSnapshot | null>(onlineRoom);
  const stageThemeRef = useRef<StageTheme>(stageTheme);
  const aiDifficultyRef = useRef<AiDifficulty>(aiDifficulty);

  const matchRef = useRef<MatchState>(createMatchState('bo_khang', 'chi_nho'));
  const demoMatchRef = useRef<MatchState>(createMatchState('chanh_tho', 'thu_nginh'));
  const demoBrain0Ref = useRef(createBotBrain());
  const demoBrain1Ref = useRef(createBotBrain());
  const aiBrainRef = useRef(createBotBrain());
  const aiBrain2Ref = useRef(createBotBrain());
  const aiBrain3Ref = useRef(createBotBrain());
  const particlesRef = useRef(new ParticlePool());
  const ghostHpRef = useRef<[number, number]>([104, 112]);

  const keysPressedRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<InputState>(emptyInput());
  const touchLatchRef = useRef<Partial<Record<keyof InputState, number>>>({});
  const lastSentOnlineInputRef = useRef<InputState>(emptyInput());
  const socketRef = useRef<RoomSocketClient | null>(null);
  const onlineTargetRef = useRef<{ x: number; y: number }[]>([]);
  const predictedActionUntilRef = useRef<number>(0);
  const localComboChainRef = useRef<number>(0);
  const entranceTimerRef = useRef<number>(0);
  const entranceFighterRef = useRef<FighterId>('bo_khang');
  const lowQualityRef = useRef<boolean>(false);
  const fpsRef = useRef<number | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(
      matchRef.current,
      ghostHpRef.current,
      getFighterSpec('bo_khang').name,
      getFighterSpec('chi_nho').name
    )
  );

  // Sync refs & body[data-state]
  useEffect(() => {
    screenRef.current = screen;
    document.body.dataset.state = screen;
    if (screen === 'playing') {
      keysPressedRef.current.clear();
      touchInputRef.current = emptyInput();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      soundEngine.startBgm();
    } else {
      soundEngine.stopBgm();
    }
  }, [screen]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    onlineSlotRef.current = onlineSlot;
  }, [onlineSlot]);

  useEffect(() => {
    onlineRoomRef.current = onlineRoom;
  }, [onlineRoom]);

  useEffect(() => {
    stageThemeRef.current = stageTheme;
  }, [stageTheme]);

  useEffect(() => {
    aiDifficultyRef.current = aiDifficulty;
  }, [aiDifficulty]);

  const getPlayerLabels = useCallback((): [string, string] => {
    const state = matchRef.current;
    const f0Name = getFighterSpec(state.fighters[0].fighterId).name;
    const f1Name = getFighterSpec(state.fighters[1].fighterId).name;
    if (modeRef.current === 'online' && onlineRoomRef.current) {
      const n0 = onlineRoomRef.current.players[0]?.name;
      const n1 = onlineRoomRef.current.players[1]?.name;
      return [n0 ? `${f0Name} (${n0})` : f0Name, n1 ? `${f1Name} (${n1})` : f1Name];
    }
    return [f0Name, modeRef.current === 'ai' ? `${f1Name} (AI)` : f1Name];
  }, []);

  const freezeMatchSummary = useCallback(
    (state: MatchState) => {
      const [p1Name, p2Name] = getPlayerLabels();
      const winSlot = state.winnerSlot ?? (state.wins[0] >= state.wins[1] ? 0 : 1);
      const winnerLabel = winSlot === 0 ? p1Name : p2Name;
      const winFighterName = getFighterSpec(
        (state.fighters[winSlot] ?? state.fighters[0]).fighterId
      ).name;
      const boName = winFighterName.startsWith('Bố ') ? `${winFighterName} vĩ đại` : `Bố ${winFighterName} vĩ đại`;

      let headline = boName;
      let sub = 'Bá chủ Đại chiến bố đời K24!';
      let iWonForStats: boolean | null = null;
      if (modeRef.current === 'online' && onlineSlotRef.current !== null) {
        const myF = state.fighters.find((f) => f.slot === onlineSlotRef.current);
        const myTeam = myF?.team ?? onlineSlotRef.current % 2;
        const winTeam = winSlot % 2;
        const iWon = winTeam === myTeam;
        iWonForStats = iWon;
        headline = iWon ? boName : 'Gà vậy ba';
        sub = `${winnerLabel} giành chiến thắng chung cuộc ${state.wins[0]} - ${state.wins[1]}.`;
      } else if (modeRef.current === 'ai' || modeRef.current === '2v2') {
        const winTeam = winSlot % 2;
        iWonForStats = winTeam === 0;
        headline = winTeam === 0 ? boName : 'Gà vậy ba';
        sub = `${winnerLabel} thống trị Đại chiến bố đời K24.`;
      }

      if (iWonForStats !== null) {
        setStats((prev) => {
          const next = iWonForStats
            ? { wins: prev.wins + 1, losses: prev.losses, streak: prev.streak + 1, bestStreak: Math.max(prev.bestStreak, prev.streak + 1) }
            : { wins: prev.wins, losses: prev.losses + 1, streak: 0, bestStreak: prev.bestStreak };
          try { localStorage.setItem('k24_stats', JSON.stringify(next)); } catch { /* ignore */ }
          return next;
        });
      }

      if (iWonForStats === false) {
        soundEngine.playSoundType('defeat');
      } else if (iWonForStats === true) {
        soundEngine.playSoundType('victory');
      }
      soundEngine.setBgmIntensity(false);

      setEndSummary({
        winnerText: headline,
        subText: sub,
        wins: [state.wins[0], state.wins[1]],
        damageDealt: [state.damageDealt[0], state.damageDealt[1]],
        maxCombo: [state.maxCombo[0], state.maxCombo[1]],
        p1Name,
        p2Name,
      });
      setScreen('gameover');
    },
    [getPlayerLabels]
  );

  // Initialize autostart state cleanly on mount
  useEffect(() => {
    preloadStageAssets();
    if (autostart) {
      const fresh = createMatchState('bo_khang', 'chi_nho');
      fresh.phase = 'fighting';
      fresh.phaseTimer = 0;
      matchRef.current = fresh;
      ghostHpRef.current = [fresh.fighters[0].maxHp, fresh.fighters[1].maxHp];
      setHud(buildHudSnapshot(fresh, ghostHpRef.current, 'Bố Khang', 'Chí Nho (AI)'));
    }
  }, [autostart]);

  // WebSocket setup for real online multiplayer
  const ensureSocket = useCallback(() => {
    if (socketRef.current) return socketRef.current;
    const client = new RoomSocketClient(
      (msg: ServerMessage) => {
        if (msg.type === 'server_pong') {
          const rtt = Math.max(1, Math.round(performance.now() - msg.ts));
          pingMsRef.current = pingMsRef.current === null ? rtt : Math.round(pingMsRef.current * 0.6 + rtt * 0.4);
          return;
        }
        if (msg.type === 'room_error') {
          setLobbyConnecting(false);
          setLobbyError(msg.message);
          return;
        }
        if (msg.type === 'room_joined') {
          setLobbyConnecting(false);
          setLobbyError(null);
          setMode('online');
          setOnlineSlot(msg.slot);
          setOnlineRoom(msg.room);
          if (msg.room.hpMultiplier) setHpMultiplier(msg.room.hpMultiplier);
          if (msg.room.stageTheme) setStageTheme(msg.room.stageTheme);
          if (msg.room.players[0]) setP1Id(msg.room.players[0].fighterId);
          if (msg.room.players[1]) setP2Id(msg.room.players[1].fighterId);
          if (msg.room.status === 'selecting') {
            setScreen('select');
          } else {
            setScreen('lobby');
          }
          client.send({ type: 'client_ping', ts: performance.now() });
          return;
        }
        if (msg.type === 'room_update') {
          setOnlineRoom(msg.room);
          if (msg.room.hpMultiplier) setHpMultiplier(msg.room.hpMultiplier);
          if (msg.room.stageTheme) setStageTheme(msg.room.stageTheme);
          if (msg.room.players[0]) setP1Id(msg.room.players[0].fighterId);
          if (msg.room.players[1]) setP2Id(msg.room.players[1].fighterId);
          if (msg.room.status === 'selecting' && screenRef.current !== 'select') {
            setScreen('select');
          } else if (msg.room.status === 'playing' && screenRef.current !== 'playing') {
            particlesRef.current.clear();
            setEndSummary(null);
            const mySlot = onlineSlotRef.current ?? 0;
            entranceFighterRef.current = msg.room.players[mySlot]?.fighterId ?? 'bo_khang';
            entranceTimerRef.current = 1.2;
            setScreen('playing');
          } else if (msg.room.status === 'waiting') {
            setScreen('lobby');
          }
          return;
        }
        if (msg.type === 'opponent_disconnected') {
          setLobbyError(msg.message);
          setScreen('lobby');
          return;
        }
        if (msg.type === 'match_state') {
          const prevPhase = matchRef.current.phase;
          const prevFighters = matchRef.current.fighters;
          const mySlot = onlineSlotRef.current;

          // Store true authoritative server coords BEFORE blending so native-Hz rAF glides smoothly toward them!
          onlineTargetRef.current = msg.state.fighters.map((f) => ({ x: f.x, y: f.y }));

          // First frame or phase change: snap cleanly
          if (msg.state.phase !== prevPhase || msg.state.tick <= 2 || prevFighters.length !== msg.state.fighters.length) {
            predictedActionUntilRef.current = 0;
            matchRef.current = msg.state;
          } else {
            // Smooth reconciliation for ALL slots (0ms local action prediction + smooth remote dead-reckoning!)
            const nextState = msg.state;
            const nowMs = performance.now();
            for (let i = 0; i < nextState.fighters.length; i++) {
              const prev = prevFighters.find((pf) => pf.slot === nextState.fighters[i].slot);
              const cur = nextState.fighters[i];
              if (!prev) continue;
              const driftX = Math.abs(cur.x - prev.x);
              const driftY = Math.abs(cur.y - prev.y);
              if (cur.slot === mySlot) {
                // Preserve local prevInput so server snapshots never cause phantom double-jumps!
                cur.prevInput = prev.prevInput;
                if (cur.action === 'hurt' || cur.action === 'ko' || cur.action === 'victory') {
                  predictedActionUntilRef.current = 0;
                } else if (cur.action === prev.action && (cur.action === 'dash' || cur.action === 'attack' || cur.action === 'skill1' || cur.action === 'skill2')) {
                  // Server confirmed our predicted action — release lock smoothly!
                  predictedActionUntilRef.current = 0;
                } else if (
                  nowMs < predictedActionUntilRef.current &&
                  (cur.action === 'idle' || cur.action === 'walk' || cur.action === 'jump' || cur.action === 'block') &&
                  (prev.action === 'dash' || prev.action === 'attack' || prev.action === 'skill1' || prev.action === 'skill2')
                ) {
                  // Keep local swing/dash/skill playing smoothly while stale snapshot catches up at high ping!
                  cur.action = prev.action;
                  cur.actionTimer = prev.actionTimer;
                  cur.actionDuration = prev.actionDuration;
                  cur.comboStep = prev.comboStep;
                  cur.squashX = prev.squashX;
                  cur.squashY = prev.squashY;
                  if (driftX < 180 && driftY < 130) {
                    cur.x = prev.x + (cur.x - prev.x) * 0.08;
                    cur.y = prev.y + (cur.y - prev.y) * 0.1;
                    cur.vx = prev.vx;
                  }
                } else if (driftX < 160 && driftY < 120 && (cur.action === 'idle' || cur.action === 'walk' || cur.action === 'jump' || cur.action === 'block')) {
                  cur.x = prev.x + (cur.x - prev.x) * 0.08;
                  cur.y = prev.y + (cur.y - prev.y) * 0.1;
                  cur.vy = prev.vy + (cur.vy - prev.vy) * 0.18;
                  cur.walkCycle = prev.walkCycle;
                }
              } else if (driftX < 220 && driftY < 220) {
                // Blend gently without dragging opponents backward during fast movement
                cur.x = prev.x + (cur.x - prev.x) * 0.55;
                cur.y = prev.y + (cur.y - prev.y) * 0.55;
              }
            }
            matchRef.current = nextState;
          }

          for (const ev of msg.events) {
            particlesRef.current.burstFromEvent(ev);
            soundEngine.playEvent(ev);
          }
          if (msg.state.phase === 'match_end' && prevPhase !== 'match_end') {
            freezeMatchSummary(msg.state);
          }
        }
      },
      () => {
        setLobbyConnecting(false);
        if (modeRef.current === 'online' && screenRef.current !== 'title') {
          setLobbyError('Mất kết nối tới máy chủ phòng đấu. Vui lòng thử lại.');
          setOnlineRoom(null);
          setOnlineSlot(null);
          setScreen('lobby');
        }
      }
    );
    socketRef.current = client;
    return client;
  }, [freezeMatchSummary]);

  useEffect(() => {
    return () => {
      socketRef.current?.close();
      soundEngine.stopBgm();
    };
  }, []);

  // Build keyboard + touch InputState (with 80ms fast-tap latch so quick mobile taps never drop!)
  const readLocalInputs = useCallback((): [InputState, InputState] => {
    const keys = keysPressedRef.current;
    const rawTouch = touchInputRef.current;
    const now = performance.now();
    const latch = touchLatchRef.current;
    const t = (k: keyof InputState) => rawTouch[k] || (latch[k] ?? 0) > now;
    const touch: InputState = {
      left: rawTouch.left,
      right: rawTouch.right,
      block: rawTouch.block,
      jump: t('jump'),
      dash: t('dash'),
      attack: t('attack'),
      skill1: t('skill1'),
      skill2: t('skill2'),
      ult: t('ult'),
    };

    if (modeRef.current === 'local') {
      const p1: InputState = {
        left: keys.has('KeyA') || touch.left,
        right: keys.has('KeyD') || touch.right,
        jump: keys.has('KeyW') || touch.jump,
        block: keys.has('KeyS') || touch.block,
        dash: keys.has('ShiftLeft') || keys.has('KeyQ') || touch.dash,
        attack: keys.has('KeyF') || keys.has('KeyJ') || touch.attack,
        skill1: keys.has('KeyG') || keys.has('KeyK') || touch.skill1,
        skill2: keys.has('KeyH') || keys.has('KeyL') || touch.skill2,
        ult: keys.has('KeyT') || keys.has('KeyU') || touch.ult,
      };
      const p2: InputState = {
        left: keys.has('ArrowLeft'),
        right: keys.has('ArrowRight'),
        jump: keys.has('ArrowUp'),
        block: keys.has('ArrowDown'),
        dash: keys.has('ShiftRight') || keys.has('Numpad0'),
        attack: keys.has('Numpad1') || keys.has('Digit1') || keys.has('Comma'),
        skill1: keys.has('Numpad2') || keys.has('Digit2') || keys.has('Period'),
        skill2: keys.has('Numpad3') || keys.has('Digit3') || keys.has('Slash'),
        ult: keys.has('Numpad4') || keys.has('Digit4') || keys.has('Enter'),
      };
      return [p1, p2];
    }

    // Single player (AI) or Online single-device control: support both WASD+JKLU and Arrows+ZXCV
    const single: InputState = {
      left: keys.has('KeyA') || keys.has('ArrowLeft') || touch.left,
      right: keys.has('KeyD') || keys.has('ArrowRight') || touch.right,
      jump: keys.has('KeyW') || keys.has('ArrowUp') || keys.has('Space') || touch.jump,
      block: keys.has('KeyS') || keys.has('ArrowDown') || touch.block,
      dash: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE') || touch.dash,
      attack: keys.has('KeyJ') || keys.has('KeyZ') || touch.attack,
      skill1: keys.has('KeyK') || keys.has('KeyX') || touch.skill1,
      skill2: keys.has('KeyL') || keys.has('KeyC') || touch.skill2,
      ult: keys.has('KeyU') || keys.has('KeyV') || touch.ult,
    };

    return [single, emptyInput()];
  }, []);

  // Instant zero-delay online input transmitter (bypasses waiting for rAF)
  const flushOnlineInputNow = useCallback(() => {
    if (modeRef.current !== 'online' || screenRef.current !== 'playing') return;
    const [localInput] = readLocalInputs();
    if (!inputsEqual(localInput, lastSentOnlineInputRef.current)) {
      lastSentOnlineInputRef.current = { ...localInput };
      socketRef.current?.send({ type: 'input', input: localInput });
    }
  }, [readLocalInputs]);

  // Global keyboard listeners + focus-loss key clearing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      soundEngine.unlock();

      if (e.code === 'KeyM' && !e.repeat) {
        const nextMuted = !soundEngine.isMuted();
        soundEngine.setMuted(nextMuted);
        setMuted(nextMuted);
        return;
      }

      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (modeRef.current !== 'online') {
          if (screenRef.current === 'playing') {
            setScreen('paused');
            return;
          }
          if (screenRef.current === 'paused') {
            setScreen('playing');
            return;
          }
        }
      }

      if (screenRef.current === 'playing') {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
      }
      keysPressedRef.current.add(e.code);
      flushOnlineInputNow();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
      flushOnlineInputNow();
    };

    const clearInputs = () => {
      keysPressedRef.current.clear();
      touchInputRef.current = emptyInput();
      flushOnlineInputNow();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    // Block iOS Safari pinch-zoom, multi-touch zoom & rapid double-tap zoom globally
    let lastTouchEnd = 0;
    const onGesture = (e: Event) => e.preventDefault();
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const now = Date.now();
      if (now - lastTouchEnd < 320) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };

    document.addEventListener('gesturestart', onGesture, { passive: false });
    document.addEventListener('gesturechange', onGesture, { passive: false });
    document.addEventListener('gestureend', onGesture, { passive: false });
    document.addEventListener('touchstart', onTouchStart, { passive: false });
    document.addEventListener('touchend', onTouchEnd, { passive: false });

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      document.removeEventListener('gesturestart', onGesture);
      document.removeEventListener('gesturechange', onGesture);
      document.removeEventListener('gestureend', onGesture);
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, [flushOnlineInputNow]);

  // Isolated Native-Refresh-Rate Canvas Render Loop (60/90/120/144Hz+ with fixed 60Hz deterministic sim)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      // Only force low quality on genuinely weak hardware; let modern 90/120Hz phones render crisp!
      const isPhoneSize = Math.min(width, height) < 600 || width < 900;
      const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
      const mem = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4 : 4;
      if (cores <= 2 || mem <= 2) {
        lowQualityRef.current = true;
      }
      const dprCap = lowQualityRef.current ? 1 : isPhoneSize ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      staticRenderedScreen = null;
    };

    let staticRenderedScreen: ScreenState | null = null;
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(document.documentElement);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    // Set demo match straight to fighting for living title backdrop
    demoMatchRef.current.phase = 'fighting';
    demoMatchRef.current.phaseTimer = 0;

    let rafId = 0;
    let lastTime = performance.now();
    let simAccum = 0;
    const FIXED_DT = 1 / 60;
    let hudSyncAccum = 0;
    let onlineSendAccum = 0;
    let pingAccum = 0;
    let prevPhaseForHud = matchRef.current.phase;
    let fpsSampleSum = 0;
    let fpsSampleCount = 0;
    let fpsWindowTime = 0;
    let fpsWindowFrames = 0;
    let prevFighterPos: { x: number; y: number; walkCycle: number }[] = [];
    let prevProjPos = new Map<number, { x: number; y: number }>();

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      const timeSec = now / 1000;
      const currentScreen = screenRef.current;

      // Measure real rendered FPS every 0.5s (tracks 60/90/120/144Hz device refresh!)
      if (rawDt > 0.001 && rawDt < 0.5) {
        fpsWindowTime += rawDt;
        fpsWindowFrames += 1;
        if (fpsWindowTime >= 0.5) {
          fpsRef.current = Math.round(fpsWindowFrames / fpsWindowTime);
          fpsWindowTime = 0;
          fpsWindowFrames = 0;
        }
      }

      // Adaptive FPS governor: auto-switches to lean mode ONLY if a device truly dips below ~43fps!
      if (rawDt > 0.001 && rawDt < 0.15 && !lowQualityRef.current) {
        fpsSampleSum += rawDt;
        fpsSampleCount += 1;
        if (fpsSampleCount >= 60) {
          const avgDt = fpsSampleSum / fpsSampleCount;
          fpsSampleSum = 0;
          fpsSampleCount = 0;
          if (avgDt > 0.023) {
            lowQualityRef.current = true;
            resize();
          }
        }
      }

      if (currentScreen === 'playing') {
        staticRenderedScreen = null;
        const state = matchRef.current;
        let restoreInterp: (() => void) | null = null;

        if (modeRef.current === 'online') {
          const [localInput] = readLocalInputs();
          onlineSendAccum += dt;
          pingAccum += dt;
          if (pingAccum >= 1.5) {
            pingAccum = 0;
            socketRef.current?.send({ type: 'client_ping', ts: performance.now() });
          }
          if (!inputsEqual(localInput, lastSentOnlineInputRef.current) || onlineSendAccum >= 0.12) {
            onlineSendAccum = 0;
            lastSentOnlineInputRef.current = { ...localInput };
            socketRef.current?.send({ type: 'input', input: localInput });
          }

          // Full silky 0ms client-side prediction (move, jump, double-jump, dash, block, 3-hit attack, skills!) + remote dead-reckoning!
          const mySlot = onlineSlotRef.current;
          const targetPositions = onlineTargetRef.current;
          const lockMs = Math.min(280, Math.max(95, (pingMsRef.current ?? 110) * 1.15));
          localComboChainRef.current = Math.max(0, localComboChainRef.current - dt);
          if (state.phase === 'fighting' && (state.ultIntroTimer ?? 0) <= 0) {
            const remoteLerp = 1 - Math.exp(-20 * dt);
            const squashDamp = 1 - Math.exp(-16 * dt);
            for (let i = 0; i < state.fighters.length; i++) {
              const f = state.fighters[i];
              f.squashX += (1 - f.squashX) * squashDamp;
              f.squashY += (1 - f.squashY) * squashDamp;
              if (f.slot === mySlot) {
                const spec = getFighterSpec(f.fighterId);
                const effInput = f.confuseTimer > 0
                  ? { ...localInput, left: localInput.right, right: localInput.left }
                  : localInput;
                const jumpJust = effInput.jump && !f.prevInput.jump;
                const dashJust = effInput.dash && !f.prevInput.dash;
                const atkJust = effInput.attack && !f.prevInput.attack;
                const s1Just = effInput.skill1 && !f.prevInput.skill1;
                const s2Just = effInput.skill2 && !f.prevInput.skill2;

                if (f.actionTimer > 0 && (f.action === 'dash' || f.action === 'attack' || f.action === 'skill1' || f.action === 'skill2')) {
                  f.actionTimer = Math.max(0, f.actionTimer - dt);
                  if (f.actionTimer === 0) {
                    f.action = f.grounded ? 'idle' : 'jump';
                  }
                }

                const canPredictAct =
                  f.action === 'idle' || f.action === 'walk' || f.action === 'jump' || f.action === 'block';
                const canCancelAtk = f.action === 'attack' && f.actionDuration > 0 && f.actionTimer < f.actionDuration * 0.55;

                if ((canPredictAct || canCancelAtk) && !(f.hypnotizeTimer && f.hypnotizeTimer > 0)) {
                  if (s1Just && f.cdSkill1 <= 0) {
                    f.action = 'skill1';
                    f.actionDuration = 0.42;
                    f.actionTimer = 0.42;
                    f.squashX = 1.18;
                    f.squashY = 0.86;
                    if (!f.grounded) f.vy = Math.min(f.vy, -135);
                    predictedActionUntilRef.current = now + lockMs;
                  } else if (s2Just && f.cdSkill2 <= 0) {
                    f.action = 'skill2';
                    f.actionDuration = 0.42;
                    f.actionTimer = 0.42;
                    f.squashX = 1.16;
                    f.squashY = 0.88;
                    if (!f.grounded) f.vy = Math.min(f.vy, -110);
                    predictedActionUntilRef.current = now + lockMs;
                  } else if (canPredictAct && atkJust) {
                    const nextStep = !f.grounded ? 2 : localComboChainRef.current <= 0 ? 0 : (f.comboStep + 1) % 3;
                    f.comboStep = nextStep;
                    localComboChainRef.current = 2.0;
                    f.action = 'attack';
                    f.actionDuration = nextStep === 2 ? 0.4 : nextStep === 1 ? 0.28 : 0.24;
                    f.actionTimer = f.actionDuration;
                    f.vx = f.facing * (nextStep === 2 ? 250 : nextStep === 1 ? 165 : 130);
                    f.squashX = nextStep === 2 ? 1.22 : 1.14;
                    f.squashY = nextStep === 2 ? 0.84 : 0.92;
                    if (!f.grounded) f.vy = Math.max(f.vy, 380);
                    predictedActionUntilRef.current = now + lockMs;
                  } else if (canPredictAct && dashJust && f.cdDash <= 0) {
                    const dir: 1 | -1 = effInput.right ? 1 : effInput.left ? -1 : f.facing;
                    f.facing = dir;
                    f.action = 'dash';
                    f.actionDuration = 0.22;
                    f.actionTimer = 0.22;
                    f.vx = dir * 720;
                    f.squashX = 1.24;
                    f.squashY = 0.82;
                    predictedActionUntilRef.current = now + lockMs;
                  } else if (canPredictAct && effInput.block && f.grounded) {
                    f.action = 'block';
                    f.vx *= Math.exp(-18 * dt);
                  } else if (canPredictAct) {
                    const moveDir = (effInput.right ? 1 : 0) - (effInput.left ? 1 : 0);
                    const speedMult = (f.speedBuffTimer > 0 ? 1.42 : 1) * (f.slowTimer > 0 ? 0.58 : 1);
                    const targetVx = moveDir !== 0 ? moveDir * spec.moveSpeed * speedMult : 0;
                    f.vx += (targetVx - f.vx) * (1 - Math.exp(-26 * dt));
                    if (Math.abs(f.vx) < 4) f.vx = 0;

                    if (effInput.jump && f.grounded) {
                      f.vy = -spec.jumpForce;
                      f.grounded = false;
                      f.doubleJumpUsed = false;
                      f.flipTimer = 0;
                      f.action = 'jump';
                    } else if (jumpJust && !f.grounded && !f.doubleJumpUsed) {
                      f.vy = -spec.jumpForce * 0.96;
                      f.doubleJumpUsed = true;
                      f.flipTimer = 0.44;
                      f.action = 'jump';
                    }
                  }
                }

                f.prevInput.jump = effInput.jump;
                f.prevInput.dash = effInput.dash;
                f.prevInput.attack = effInput.attack;
                f.prevInput.skill1 = effInput.skill1;
                f.prevInput.skill2 = effInput.skill2;
                f.flipTimer = Math.max(0, (f.flipTimer ?? 0) - dt);

                if (f.action === 'idle' || f.action === 'walk' || f.action === 'jump' || f.action === 'dash' || f.action === 'attack') {
                  if (f.action === 'attack' && f.grounded) {
                    f.vx *= Math.exp(-10 * dt);
                  }
                  const prevY = f.y;
                  f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x + f.vx * dt));
                  if (!f.grounded) {
                    f.vy += GRAVITY * dt;
                    f.y += f.vy * dt;
                    if (f.vy >= 0 && !effInput.block) {
                      for (const plat of getStagePlatforms(state.stageTheme ?? stageThemeRef.current)) {
                        if (f.x >= plat.x - 16 && f.x <= plat.x + plat.w + 16 && prevY <= plat.y + 8 && f.y >= plat.y) {
                          f.y = plat.y;
                          f.vy = 0;
                          f.grounded = true;
                          f.doubleJumpUsed = false;
                          f.flipTimer = 0;
                          break;
                        }
                      }
                    }
                    if (f.y >= GROUND_Y) {
                      f.y = GROUND_Y;
                      f.vy = 0;
                      f.grounded = true;
                      f.doubleJumpUsed = false;
                      f.flipTimer = 0;
                    }
                  } else if (f.action === 'idle' || f.action === 'walk') {
                    f.walkCycle += Math.abs(f.vx * dt) * 0.065;
                    f.action = Math.abs(f.vx) > 10 ? 'walk' : 'idle';
                  }
                }
              } else {
                const tf = targetPositions[i];
                // Velocity dead-reckoning + smooth exponential catch-up for buttery opponents even at 200ms!
                const exX = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x + f.vx * dt * 0.65));
                const exY = Math.min(GROUND_Y, f.y + f.vy * dt * 0.45);
                if (tf && Math.abs(tf.x - f.x) < 220 && Math.abs(tf.y - f.y) < 220) {
                  f.x = exX + (tf.x - exX) * remoteLerp;
                  f.y = exY + (tf.y - exY) * remoteLerp;
                  f.walkCycle += Math.abs(f.vx * dt) * 0.055;
                }
              }
            }
            for (const p of state.projectiles) {
              p.x += p.vx * dt;
              p.y += p.vy * dt;
            }
          }

          state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 2.2);
          state.crowdExcitement = Math.max(0, (state.crowdExcitement ?? 0) - dt * 0.42);
          state.lastHitZoomTimer = Math.max(0, (state.lastHitZoomTimer ?? 0) - dt);
          particlesRef.current.update(dt);
        } else {
          simAccum += dt;
          let steps = 0;
          while (simAccum >= FIXED_DT && steps < 4) {
            simAccum -= FIXED_DT;
            steps += 1;
            prevFighterPos = state.fighters.map((f) => ({ x: f.x, y: f.y, walkCycle: f.walkCycle }));
            prevProjPos.clear();
            for (const p of state.projectiles) {
              prevProjPos.set(p.id, { x: p.x, y: p.y });
            }

            const [in0, in1Local] = readLocalInputs();
            const diff = aiDifficultyRef.current;
            const stepInputs =
              modeRef.current === '2v2' && state.fighters.length >= 4
                ? [
                    in0,
                    computeBotInput(state, 1, aiBrainRef.current, FIXED_DT, diff),
                    computeBotInput(state, 2, aiBrain2Ref.current, FIXED_DT, diff),
                    computeBotInput(state, 3, aiBrain3Ref.current, FIXED_DT, diff),
                  ]
                : [
                    in0,
                    modeRef.current === 'ai'
                      ? computeBotInput(state, 1, aiBrainRef.current, FIXED_DT, diff)
                      : in1Local,
                  ];

            const events = stepMatch(state, stepInputs, FIXED_DT);
            for (const ev of events) {
              particlesRef.current.burstFromEvent(ev);
              soundEngine.playEvent(ev);
            }

            if (state.phase === 'match_end' && prevPhaseForHud !== 'match_end') {
              freezeMatchSummary(state);
              break;
            }
          }

          // Update particles at native display refresh rate (60/90/120/144Hz)!
          particlesRef.current.update(dt);

          // Sub-frame linear interpolation eliminates 60Hz stutter on 90/120/144Hz displays
          if (
            simAccum > 0.0005 &&
            state.tick > 1 &&
            prevFighterPos.length === state.fighters.length &&
            state.phase === 'fighting' &&
            (state.hitstopTimer ?? 0) <= 0 &&
            (state.ultIntroTimer ?? 0) <= 0
          ) {
            const alpha = Math.max(0, Math.min(1, simAccum / FIXED_DT));
            const savedF = state.fighters.map((f) => ({ x: f.x, y: f.y, walkCycle: f.walkCycle }));
            const savedP = state.projectiles.map((p) => ({ x: p.x, y: p.y }));
            for (let i = 0; i < state.fighters.length; i++) {
              const pf = prevFighterPos[i];
              const cf = state.fighters[i];
              if (Math.abs(cf.x - pf.x) < 180 && Math.abs(cf.y - pf.y) < 180) {
                cf.x = pf.x + (cf.x - pf.x) * alpha;
                cf.y = pf.y + (cf.y - pf.y) * alpha;
                cf.walkCycle = pf.walkCycle + (cf.walkCycle - pf.walkCycle) * alpha;
              }
            }
            for (const p of state.projectiles) {
              const pp = prevProjPos.get(p.id);
              if (pp && Math.abs(p.x - pp.x) < 180 && Math.abs(p.y - pp.y) < 180) {
                p.x = pp.x + (p.x - pp.x) * alpha;
                p.y = pp.y + (p.y - pp.y) * alpha;
              }
            }
            restoreInterp = () => {
              for (let i = 0; i < state.fighters.length; i++) {
                state.fighters[i].x = savedF[i].x;
                state.fighters[i].y = savedF[i].y;
                state.fighters[i].walkCycle = savedF[i].walkCycle;
              }
              for (let i = 0; i < state.projectiles.length; i++) {
                state.projectiles[i].x = savedP[i].x;
                state.projectiles[i].y = savedP[i].y;
              }
            };
          }
        }

        // Smooth trailing ghost HP bar decay (supports 1v1, 2v2 & asymmetric custom teams!)
        let t0Hp = 0;
        let t1Hp = 0;
        for (let i = 0; i < state.fighters.length; i++) {
          const f = state.fighters[i];
          if ((f.team ?? f.slot % 2) === 0) t0Hp += f.hp;
          else t1Hp += f.hp;
        }
        const targets: [number, number] = [t0Hp, t1Hp];
        for (let i = 0; i < 2; i++) {
          const targetHp = targets[i];
          if (ghostHpRef.current[i] > targetHp) {
            ghostHpRef.current[i] = Math.max(targetHp, ghostHpRef.current[i] - dt * 40);
          } else {
            ghostHpRef.current[i] = targetHp;
          }
        }

        try {
          renderMatchFrame(ctx, width, height, state, particlesRef.current, timeSec, {
            stageTheme: stageThemeRef.current,
            localSlot: modeRef.current === 'online' ? onlineSlotRef.current : 0,
            lowQuality: lowQualityRef.current,
          });
        } finally {
          restoreInterp?.();
        }

        // Smooth per-fighter cinematic entrance transition wiping straight into the arena!
        if (entranceTimerRef.current > 0) {
          entranceTimerRef.current = Math.max(0, entranceTimerRef.current - dt);
          const progress = 1 - entranceTimerRef.current / 1.25;
          renderEntranceTransition(ctx, width, height, entranceFighterRef.current, progress, timeSec);
        }

        // Throttled HUD updates (~12Hz on mobile to save CPU for locked max-Hz canvas!)
        hudSyncAccum += dt;
        const hudInterval = width < 900 ? 0.085 : 0.05;
        if (hudSyncAccum >= hudInterval || state.phase !== prevPhaseForHud) {
          hudSyncAccum = 0;
          prevPhaseForHud = state.phase;
          const isPinch =
            state.phase === 'fighting' &&
            state.fighters.some((f) => f.action !== 'ko' && f.hp / Math.max(1, f.maxHp) < 0.3);
          soundEngine.setBgmIntensity(isPinch);
          const [p1Name, p2Name] = getPlayerLabels();
          setHud(buildHudSnapshot(state, ghostHpRef.current, p1Name, p2Name, modeRef.current === 'online' ? pingMsRef.current : null, fpsRef.current));
        }
      } else if (currentScreen === 'title') {
        staticRenderedScreen = null;
        renderTitleIntroFrame(ctx, width, height, timeSec, lowQualityRef.current);
      } else if (currentScreen === 'select' || currentScreen === 'lobby') {
        // Opaque Pick Phase / Lobby covers viewport — skip drawing arena behind it for 0% wasted GPU!
        staticRenderedScreen = currentScreen;
      } else if (staticRenderedScreen !== currentScreen) {
        // Draw one clean static backdrop frame when entering paused/gameover
        staticRenderedScreen = currentScreen;
        renderMatchFrame(ctx, width, height, matchRef.current, particlesRef.current, timeSec);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [freezeMatchSummary, getPlayerLabels, readLocalInputs]);

  // Handlers
  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  }, [muted]);

  const handleStartMatchLocal = useCallback(
    (chosenP1 = p1Id, chosenP2 = p2Id, mult = hpMultiplier) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const extra2v2: [FighterId, FighterId] | undefined =
        modeRef.current === '2v2' ? [p3Id, p4Id] : undefined;
      const fresh = createMatchState(chosenP1, chosenP2, mult, extra2v2);
      fresh.stageTheme = stageThemeRef.current;
      matchRef.current = fresh;
      aiBrainRef.current = createBotBrain();
      aiBrain2Ref.current = createBotBrain();
      aiBrain3Ref.current = createBotBrain();
      particlesRef.current.clear();
      const is2v2 = fresh.fighters.length >= 4;
      ghostHpRef.current = is2v2
        ? [
            fresh.fighters[0].maxHp + fresh.fighters[2].maxHp,
            fresh.fighters[1].maxHp + fresh.fighters[3].maxHp,
          ]
        : [fresh.fighters[0].maxHp, fresh.fighters[1].maxHp];
      setEndSummary(null);
      const [n1, n2] = getPlayerLabels();
      setHud(buildHudSnapshot(fresh, ghostHpRef.current, n1, n2, null));
      entranceFighterRef.current = chosenP1;
      entranceTimerRef.current = 1.25;
      setScreen('playing');
      window.setTimeout(() => canvasRef.current?.focus(), 20);
    },
    [p1Id, p2Id, p3Id, p4Id, hpMultiplier, getPlayerLabels]
  );

  const handleChangeStageTheme = useCallback(
    (theme: StageTheme) => {
      if (mode === 'online' && onlineSlot !== 0) return;
      soundEngine.unlock();
      soundEngine.playClick();
      setStageTheme(theme);
      if (mode === 'online') {
        socketRef.current?.send({ type: 'set_stage_theme', stageTheme: theme });
      }
    },
    [mode, onlineSlot]
  );

  const handleChangeHpMultiplier = useCallback(
    (mult: number) => {
      if (mode === 'online' && onlineSlot !== 0) return;
      soundEngine.unlock();
      soundEngine.playClick();
      setHpMultiplier(mult);
      if (mode === 'online') {
        socketRef.current?.send({ type: 'set_hp_multiplier', hpMultiplier: mult });
      }
    },
    [mode, onlineSlot]
  );

  const handleSelectFighter = useCallback(
    (id: FighterId) => {
      soundEngine.unlock();
      soundEngine.playClick();
      if (mode === 'online') {
        socketRef.current?.send({ type: 'select_fighter', fighterId: id });
        if (onlineSlot === 0) setP1Id(id);
        else if (onlineSlot === 1) setP2Id(id);
        return;
      }
      if (activePickSlot === 0) setP1Id(id);
      else if (activePickSlot === 1) setP2Id(id);
      else if (activePickSlot === 2) setP3Id(id);
      else setP4Id(id);
    },
    [mode, onlineSlot, activePickSlot]
  );

  const handleRandomize = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    const i1 = Math.floor(Math.random() * FIGHTER_ROSTER.length);
    let i2 = Math.floor(Math.random() * FIGHTER_ROSTER.length);
    if (i2 === i1) i2 = (i1 + 1) % FIGHTER_ROSTER.length;
    setP1Id(FIGHTER_ROSTER[i1].id);
    setP2Id(FIGHTER_ROSTER[i2].id);
  }, []);

  const handleCreateRoom = useCallback(
    async (playerName: string, teamSize: 1 | 2 = 1, customMode = false) => {
      soundEngine.unlock();
      soundEngine.playClick();
      setLobbyConnecting(true);
      setLobbyError(null);
      try {
        const sock = ensureSocket();
        await sock.connect();
        sock.send({ type: 'create_room', playerName, teamSize, customMode });
      } catch (err) {
        setLobbyConnecting(false);
        setLobbyError(err instanceof Error ? err.message : 'Không thể tạo phòng.');
      }
    },
    [ensureSocket]
  );

  const handleSetTeam = useCallback((team: 0 | 1) => {
    soundEngine.unlock();
    soundEngine.playClick();
    socketRef.current?.send({ type: 'set_team', team });
  }, []);

  const handleMoveSeat = useCallback((seat: number) => {
    soundEngine.unlock();
    soundEngine.playClick();
    socketRef.current?.send({ type: 'move_seat', seat });
  }, []);

  const handleStartPickPhase = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    socketRef.current?.send({ type: 'start_pick_phase' });
  }, []);

  const handleStartCustomMatch = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    socketRef.current?.send({ type: 'start_custom_match' });
  }, []);

  const handleJoinRoom = useCallback(
    async (code: string, playerName: string) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const cleaned = normalizeRoomCode(code);
      if (cleaned.length < 4) {
        setLobbyError('Vui lòng nhập mã phòng hợp lệ (4–6 ký tự).');
        return;
      }
      setLobbyConnecting(true);
      setLobbyError(null);
      try {
        const sock = ensureSocket();
        await sock.connect();
        sock.send({ type: 'join_room', code: cleaned, playerName });
      } catch (err) {
        setLobbyConnecting(false);
        setLobbyError(err instanceof Error ? err.message : 'Không thể vào phòng.');
      }
    },
    [ensureSocket]
  );

  const handleToggleReady = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    if (!onlineRoom || onlineSlot === null) return;
    const currentReady = Boolean(onlineRoom.players[onlineSlot]?.ready);
    socketRef.current?.send({ type: 'toggle_ready', ready: !currentReady });
  }, [onlineRoom, onlineSlot]);

  const handleLeaveToTitle = useCallback(() => {
    soundEngine.playClick();
    if (modeRef.current === 'online') {
      socketRef.current?.send({ type: 'leave_room' });
      socketRef.current?.close();
      socketRef.current = null;
      setOnlineRoom(null);
      setOnlineSlot(null);
    }
    setLobbyError(null);
    setEndSummary(null);
    setScreen('title');
  }, []);

  const handleRematch = useCallback(() => {
    soundEngine.playClick();
    if (modeRef.current === 'online') {
      socketRef.current?.send({ type: 'request_rematch' });
      setEndSummary(null);
      setScreen('select');
      return;
    }
    handleStartMatchLocal(p1Id, p2Id);
  }, [handleStartMatchLocal, p1Id, p2Id]);

  const handleTouchInputChange = useCallback(
    (key: keyof InputState, pressed: boolean) => {
      soundEngine.unlock();
      if (pressed && (key === 'attack' || key === 'skill1' || key === 'skill2' || key === 'ult' || key === 'dash' || key === 'jump')) {
        touchLatchRef.current[key] = performance.now() + 80;
        // Instant 0ms local visual squash feedback on tap
        const slot = modeRef.current === 'online' && onlineSlotRef.current !== null ? onlineSlotRef.current : 0;
        const f = matchRef.current.fighters.find((ft) => ft.slot === slot);
        if (f && matchRef.current.phase === 'fighting') {
          f.squashX = 1.12;
          f.squashY = 0.9;
        }
      }
      if (touchInputRef.current[key] !== pressed) {
        touchInputRef.current[key] = pressed;
        flushOnlineInputNow();
      }
    },
    [flushOnlineInputNow]
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B161B]">
      {/* Isolated full-viewport game canvas */}
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full block outline-none"
      />

      {screen === 'title' && (
        <TitleScreen
          muted={muted}
          stats={stats}
          onToggleMute={handleToggleMute}
          onStartAI={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('ai');
            setActivePickSlot(0);
            setScreen('select');
          }}
          onOpenCustomRoom={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('online');
            setLobbyCustomDefault(true);
            setLobbyError(null);
            setScreen('lobby');
          }}
          onOpenOnline={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('online');
            setLobbyCustomDefault(false);
            setLobbyError(null);
            setScreen('lobby');
          }}
          onStartLocal2P={() => {
            soundEngine.unlock();
            soundEngine.playClick();
            setMode('local');
            setActivePickSlot(0);
            setScreen('select');
          }}
        />
      )}

      {screen === 'lobby' && (
        <OnlineLobbyModal
          initialCode={initialRoomParam}
          defaultCustomMode={lobbyCustomDefault}
          room={onlineRoom}
          mySlot={onlineSlot}
          connecting={lobbyConnecting}
          error={lobbyError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onSetTeam={handleSetTeam}
          onMoveSeat={handleMoveSeat}
          onToggleReady={handleToggleReady}
          onStartPickPhase={handleStartPickPhase}
          onBack={handleLeaveToTitle}
        />
      )}

      {screen === 'select' && (
        <RosterSelectScreen
          mode={mode}
          p1Id={p1Id}
          p2Id={p2Id}
          p3Id={p3Id}
          p4Id={p4Id}
          activePickSlot={activePickSlot}
          onChangePickSlot={setActivePickSlot}
          onSelectFighter={handleSelectFighter}
          onRandomize={handleRandomize}
          onStartMatch={() => handleStartMatchLocal(p1Id, p2Id, hpMultiplier)}
          onBack={handleLeaveToTitle}
          hpMultiplier={hpMultiplier}
          onChangeHpMultiplier={handleChangeHpMultiplier}
          stageTheme={stageTheme}
          onChangeStageTheme={handleChangeStageTheme}
          aiDifficulty={aiDifficulty}
          onChangeAiDifficulty={setAiDifficulty}
          onlineRoom={onlineRoom}
          onlineSlot={onlineSlot}
          onToggleReady={handleToggleReady}
          onSetTeam={handleSetTeam}
          onStartCustomMatch={handleStartCustomMatch}
        />
      )}

      {(screen === 'playing' || screen === 'paused' || screen === 'gameover') && (
        <BattleHud
          hud={hud}
          mode={mode}
          controlledSlot={mode === 'online' && onlineSlot !== null ? onlineSlot : 0}
          roomCode={mode === 'online' && onlineRoom ? onlineRoom.code : null}
          muted={muted}
          showTouchControls={showTouchControls}
          touchScale={touchScale}
          touchOpacity={touchOpacity}
          onToggleMute={handleToggleMute}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onPause={() => setScreen('paused')}
          onTouchInputChange={handleTouchInputChange}
        />
      )}

      {screen === 'paused' && (
        <MatchModal
          variant="paused"
          mode={mode}
          wins={hud.wins}
          damageDealt={matchRef.current.damageDealt}
          maxCombo={matchRef.current.maxCombo}
          p1Name={hud.p1Name}
          p2Name={hud.p2Name}
          bgmMuted={bgmMuted}
          sfxMuted={sfxMuted}
          touchScale={touchScale}
          touchOpacity={touchOpacity}
          onToggleBgm={() => {
            const next = !bgmMuted;
            soundEngine.setBgmMuted(next);
            setBgmMuted(next);
          }}
          onToggleSfx={() => {
            const next = !sfxMuted;
            soundEngine.setSfxMuted(next);
            setSfxMuted(next);
          }}
          onChangeTouchScale={(v) => {
            setTouchScale(v);
            try { localStorage.setItem('k24_touch_scale', String(v)); } catch { /* ignore */ }
          }}
          onChangeTouchOpacity={(v) => {
            setTouchOpacity(v);
            try { localStorage.setItem('k24_touch_opacity', String(v)); } catch { /* ignore */ }
          }}
          onResume={() => setScreen('playing')}
          onRematch={handleRematch}
          onChangeFighters={() => setScreen('select')}
          onReturnTitle={handleLeaveToTitle}
        />
      )}

      {screen === 'gameover' && endSummary && (
        <MatchModal
          variant="gameover"
          mode={mode}
          winnerText={endSummary.winnerText}
          subText={endSummary.subText}
          wins={endSummary.wins}
          damageDealt={endSummary.damageDealt}
          maxCombo={endSummary.maxCombo}
          p1Name={endSummary.p1Name}
          p2Name={endSummary.p2Name}
          onRematch={handleRematch}
          onChangeFighters={() => setScreen('select')}
          onReturnTitle={handleLeaveToTitle}
        />
      )}
    </div>
  );
}
