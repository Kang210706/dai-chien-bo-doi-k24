import { memo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Gamepad2,
  Maximize2,
  Pause,
  Shield,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { getFighterSpec } from '../game/roster.ts';
import { getSkinDef } from '../game/skins.ts';
import type { FighterId, GameMode, InputState, RoundPhase, SkinId } from '../game/types.ts';
import { FighterPortraitCanvas } from './FighterPortraitCanvas.tsx';

export interface HudSnapshot {
  p1Id: FighterId;
  p2Id: FighterId;
  p1Skin?: SkinId;
  p2Skin?: SkinId;
  p1Name: string;
  p2Name: string;
  p1Hp: number;
  p1MaxHp: number;
  p1GhostHp: number;
  p1Energy: number;
  p1Combo: number;
  p1Cd1: number;
  p1Cd2: number;
  p1Confused: boolean;
  p2Hp: number;
  p2MaxHp: number;
  p2GhostHp: number;
  p2Energy: number;
  p2Combo: number;
  p2Cd1: number;
  p2Cd2: number;
  p2Confused: boolean;
  /** Snapshot of the exact fighter controlled by this device (slot may be 2..9 in custom rooms). */
  localFighterId: FighterId;
  localSkin?: SkinId;
  localEnergy: number;
  localMaxEnergy: number;
  localCd1: number;
  localCd2: number;
  round: number;
  wins: [number, number];
  roundTimer: number;
  phase: RoundPhase;
  phaseTimer: number;
  ultBannerText: string;
  ultFlashTimer: number;
  pingMs?: number | null;
  fps?: number | null;
}

interface BattleHudProps {
  hud: HudSnapshot;
  mode: GameMode;
  controlledSlot: number;
  roomCode: string | null;
  muted: boolean;
  showTouchControls: boolean;
  touchScale?: number;
  touchOpacity?: number;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onPause: () => void;
  onTouchInputChange: (key: keyof InputState, pressed: boolean) => void;
}

export const BattleHud = memo(function BattleHud({
  hud,
  mode,
  roomCode,
  muted,
  showTouchControls,
  touchScale = 1,
  touchOpacity = 0.85,
  onToggleMute,
  onToggleTouchControls,
  onPause,
  onTouchInputChange,
}: BattleHudProps) {
  const mySpec = getFighterSpec(hud.localFighterId);
  const p1SkinDef = getSkinDef(hud.p1Id, hud.p1Skin);
  const p2SkinDef = getSkinDef(hud.p2Id, hud.p2Skin);
  const mySkinDef = getSkinDef(hud.localFighterId, hud.localSkin);
  const myEnergy = hud.localEnergy;
  const myMaxEnergy = Math.max(1, hud.localMaxEnergy);
  const myEnergyPct = Math.min(100, Math.max(0, (myEnergy / myMaxEnergy) * 100));
  const myCd1 = hud.localCd1;
  const myCd2 = hud.localCd2;
  const ultReady = myEnergy >= myMaxEnergy;

  const activePtrsRef = useRef<Partial<Record<keyof InputState, number>>>({});
  const dpadPtrRef = useRef<number | null>(null);
  const dpadDirRef = useRef<-1 | 0 | 1>(0);
  const [dpadDir, setDpadDir] = useState<-1 | 0 | 1>(0);

  const vibrateLight = (ms = 8) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // ignore unsupported devices
    }
  };

  const p1Pct = Math.max(0, Math.min(100, (hud.p1Hp / hud.p1MaxHp) * 100));
  const p1GhostPct = Math.max(p1Pct, Math.min(100, (hud.p1GhostHp / hud.p1MaxHp) * 100));
  const p2Pct = Math.max(0, Math.min(100, (hud.p2Hp / hud.p2MaxHp) * 100));
  const p2GhostPct = Math.max(p2Pct, Math.min(100, (hud.p2GhostHp / hud.p2MaxHp) * 100));

  const releaseBtn = (key: keyof InputState, pointerId?: number) => {
    if (pointerId !== undefined && activePtrsRef.current[key] !== undefined && activePtrsRef.current[key] !== pointerId) {
      return;
    }
    delete activePtrsRef.current[key];
    onTouchInputChange(key, false);
  };

  const bindTouch = (key: keyof InputState, haptic = false) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePtrsRef.current[key] = e.pointerId;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (haptic) vibrateLight(key === 'ult' ? 16 : 8);
      onTouchInputChange(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      releaseBtn(key, e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => releaseBtn(key, e.pointerId),
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => releaseBtn(key, e.pointerId),
  });

  const setDpadDirection = (next: -1 | 0 | 1) => {
    if (dpadDirRef.current === next) return;
    dpadDirRef.current = next;
    setDpadDir(next);
    onTouchInputChange('left', next === -1);
    onTouchInputChange('right', next === 1);
  };

  const handleDpadSlide = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.44) setDpadDirection(-1);
    else if (relX > 0.56) setDpadDirection(1);
    else setDpadDirection(0);
  };

  const handleToggleLandscapeFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
        if (orient?.lock) {
          await orient.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore unsupported fullscreen/orientation APIs
    }
  };

  const comboStyle = (count: number) =>
    count >= 9
      ? 'text-rose-400 scale-110'
      : count >= 5
        ? 'text-orange-300 scale-105'
        : 'text-amber-300';

  const cd1Ratio = Math.min(1, Math.max(0, myCd1 / Math.max(0.1, mySpec.skill1.cooldown)));
  const cd2Ratio = Math.min(1, Math.max(0, myCd2 / Math.max(0.1, mySpec.skill2.cooldown)));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top Fighting Arcade Bar */}
      <div className="fixed top-0 inset-x-0 z-20 px-2 sm:px-4 pt-[max(0.45rem,env(safe-area-inset-top))] mobile-landscape-top">
        <div className="w-full max-w-6xl mx-auto">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1.5 sm:gap-3.5">
            {/* Player 1 Vitality + Portrait + Nộ */}
            <div className="relative flex items-start gap-1.5 sm:gap-2.5 min-w-0">
              <div
                className="hidden sm:block w-11 h-11 rounded-xl overflow-hidden border-2 bg-[#07151E] shrink-0 shadow-md"
                style={{ borderColor: p1SkinDef.accentColor }}
              >
                <FighterPortraitCanvas fighterId={hud.p1Id} skinId={hud.p1Skin} width={56} height={56} />
              </div>

              <div className="flex-1 flex flex-col gap-1 min-w-0">
                <div className="flex items-baseline justify-between gap-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-display text-sm sm:text-xl font-extrabold uppercase tracking-wide text-white hud-stroke-sm truncate">
                      {hud.p1Name}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0" aria-label={`Hiệp thắng P1: ${hud.wins[0]}`}>
                      {[0, 1].map((i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm border border-[#081319] ${
                            i < hud.wins[0] ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]' : 'bg-[#0D1E27]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[11px] sm:text-xs font-bold text-white hud-stroke-sm shrink-0">
                    {Math.round(hud.p1Hp)}/{hud.p1MaxHp}
                  </span>
                </div>

                {/* Beveled HP Bar with GPU scaleX */}
                <div className="relative h-3.5 sm:h-5 rounded-sm bg-[#09151C] border-2 border-[#081319] overflow-hidden shadow-inner mobile-landscape-hp">
                  <div
                    className="absolute inset-0 bg-amber-300 origin-left"
                    style={{ transform: `scaleX(${p1GhostPct / 100})` }}
                  />
                  <div
                    className="absolute inset-0 origin-left"
                    style={{
                      transform: `scaleX(${p1Pct / 100})`,
                      backgroundColor: p1Pct < 28 ? '#EF4444' : p1Pct < 55 ? '#F59E0B' : '#22C55E',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[36%] bg-white/25" />
                </div>

                {/* Nộ (Ultimate) Gauge + Skin tag */}
                <div className="flex items-center gap-1.5">
                  <div
                    className={`relative flex-1 h-2 sm:h-2.5 rounded-sm bg-[#09151C] border overflow-hidden ${
                      hud.p1Energy >= 100 ? 'border-amber-300 animate-k24-ult-pulse' : 'border-slate-700'
                    }`}
                  >
                    <div
                      className="absolute inset-0 origin-left"
                      style={{
                        transform: `scaleX(${Math.min(1, hud.p1Energy / 100)})`,
                        backgroundColor: hud.p1Energy >= 100 ? '#F43F5E' : '#38BDF8',
                      }}
                    />
                  </div>
                  <span className="font-mono-tabular text-[9.5px] sm:text-[11px] font-bold text-sky-300 hud-stroke-sm shrink-0">
                    NỘ {Math.round(hud.p1Energy)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Center Round Timer Plaque + Real RTT / FPS Pills */}
            <div className="flex flex-col items-center shrink-0">
              <div className="px-2.5 sm:px-4 py-1 rounded-lg bg-[#08151D]/95 border-2 border-[#3E9E98] text-center shadow-lg">
                <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest text-[#67C7C0] leading-none whitespace-nowrap">
                  HIỆP {hud.round}
                </div>
                <div
                  data-testid="round-timer"
                  className="font-mono-tabular text-xl sm:text-3xl font-bold text-white leading-tight"
                >
                  {Math.ceil(hud.roundTimer).toString().padStart(2, '0')}
                </div>
              </div>

              <div className="mt-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono-tabular font-bold text-slate-200 hud-stroke-sm whitespace-nowrap">
                {roomCode && <span>PHÒNG {roomCode}</span>}
                {typeof hud.pingMs === 'number' && (
                  <span
                    data-testid="ping-badge"
                    className={
                      hud.pingMs < 70
                        ? 'text-emerald-300'
                        : hud.pingMs < 140
                          ? 'text-amber-300'
                          : 'text-rose-400'
                    }
                  >
                    {roomCode ? `· ${hud.pingMs}ms` : `${hud.pingMs}ms`}
                  </span>
                )}
              </div>
            </div>

            {/* Player 2 Vitality + Portrait + Nộ (Mirrored) */}
            <div className="relative flex items-start flex-row-reverse gap-1.5 sm:gap-2.5 min-w-0">
              <div
                className="hidden sm:block w-11 h-11 rounded-xl overflow-hidden border-2 bg-[#07151E] shrink-0 shadow-md scale-x-[-1]"
                style={{ borderColor: p2SkinDef.accentColor }}
              >
                <FighterPortraitCanvas fighterId={hud.p2Id} skinId={hud.p2Skin} width={56} height={56} />
              </div>

              <div className="flex-1 flex flex-col gap-1 min-w-0">
                <div className="flex items-baseline justify-between gap-1 min-w-0">
                  <span className="font-mono-tabular text-[11px] sm:text-xs font-bold text-white hud-stroke-sm shrink-0">
                    {Math.round(hud.p2Hp)}/{hud.p2MaxHp}
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex items-center gap-0.5 shrink-0" aria-label={`Hiệp thắng P2: ${hud.wins[1]}`}>
                      {[0, 1].map((i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm border border-[#081319] ${
                            i < hud.wins[1] ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]' : 'bg-[#0D1E27]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-display text-sm sm:text-xl font-extrabold uppercase tracking-wide text-white hud-stroke-sm truncate">
                      {hud.p2Name}
                    </span>
                  </div>
                </div>

                <div className="relative h-3.5 sm:h-5 rounded-sm bg-[#09151C] border-2 border-[#081319] overflow-hidden shadow-inner mobile-landscape-hp">
                  <div
                    className="absolute inset-0 bg-amber-300 origin-right"
                    style={{ transform: `scaleX(${p2GhostPct / 100})` }}
                  />
                  <div
                    className="absolute inset-0 origin-right"
                    style={{
                      transform: `scaleX(${p2Pct / 100})`,
                      backgroundColor: p2Pct < 28 ? '#EF4444' : p2Pct < 55 ? '#F59E0B' : '#22C55E',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[36%] bg-white/25" />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono-tabular text-[9.5px] sm:text-[11px] font-bold text-rose-300 hud-stroke-sm shrink-0">
                    NỘ {Math.round(hud.p2Energy)}%
                  </span>
                  <div
                    className={`relative flex-1 h-2 sm:h-2.5 rounded-sm bg-[#09151C] border overflow-hidden ${
                      hud.p2Energy >= 100 ? 'border-amber-300 animate-k24-ult-pulse' : 'border-slate-700'
                    }`}
                  >
                    <div
                      className="absolute inset-0 origin-right"
                      style={{
                        transform: `scaleX(${Math.min(1, hud.p2Energy / 100)})`,
                        backgroundColor: hud.p2Energy >= 100 ? '#F43F5E' : '#FB7185',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Second Compact Utility Strip: Active Skin Badge + FPS + Buttons */}
          <div className="mt-1.5 flex justify-between items-center gap-2 pointer-events-auto">
            <div
              data-testid="active-skin-badge"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B1922]/85 border border-slate-700/80 text-[10.5px] font-bold text-slate-200 max-w-[230px] truncate"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                style={{ backgroundColor: mySkinDef.accentColor }}
              />
              <span className="truncate">{mySkinDef.name}</span>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              {typeof hud.fps === 'number' && hud.fps > 0 && (
                <div
                  data-testid="fps-badge"
                  className="h-8 sm:h-9 px-2 rounded-md bg-[#0B1922]/88 border border-slate-700/80 text-[10px] font-mono-tabular font-bold flex items-center text-emerald-300"
                >
                  {hud.fps} FPS
                </div>
              )}

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  void handleToggleLandscapeFullscreen();
                }}
                aria-label="Toàn màn hình ngang"
                title="Toàn màn hình / Xoay ngang"
                className="h-8 sm:h-9 px-2.5 lg:hidden rounded-md bg-[#0B1922]/95 active:bg-[#1E3A4C] border border-[#3E9E98]/70 text-[#67C7C0] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="mobile-landscape-hide-label">Xoay ngang</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleTouchControls();
                }}
                aria-label={showTouchControls ? 'Ẩn phím cảm ứng' : 'Hiện phím cảm ứng'}
                title="Phím cảm ứng"
                className={`h-8 w-8 sm:h-9 sm:w-9 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                  showTouchControls
                    ? 'bg-[#3E9E98] border-[#67C7C0] text-[#051419]'
                    : 'bg-[#0B1922]/90 border-slate-600 text-slate-200 hover:bg-[#162C3B]'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
                title="Âm thanh [M]"
                className="h-8 w-8 sm:h-9 sm:w-9 rounded-md bg-[#0B1922]/90 hover:bg-[#162C3B] border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {mode !== 'online' && (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onPause();
                  }}
                  aria-label="Tạm dừng (P)"
                  title="Tạm dừng [P]"
                  className="h-8 w-8 sm:h-9 sm:w-9 rounded-md bg-[#0B1922]/90 hover:bg-[#162C3B] border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Combo Callout Row cleanly beneath the utility strip (zero overlap on any viewport) */}
          {(hud.p1Combo >= 2 || hud.p2Combo >= 2) && (
            <div className="mt-1 flex items-center justify-between gap-2 pointer-events-none">
              <div>
                {hud.p1Combo >= 2 && (
                  <div
                    className={`font-display text-lg sm:text-2xl font-extrabold italic hud-stroke-sm whitespace-nowrap origin-left ${comboStyle(
                      hud.p1Combo
                    )}`}
                  >
                    {hud.p1Combo} HIT COMBO!
                  </div>
                )}
              </div>
              <div>
                {hud.p2Combo >= 2 && (
                  <div
                    className={`font-display text-lg sm:text-2xl font-extrabold italic hud-stroke-sm whitespace-nowrap text-right origin-right ${comboStyle(
                      hud.p2Combo
                    )}`}
                  >
                    {hud.p2Combo} HIT COMBO!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Countdown / Ultimate Flash Banner */}
      <div className="fixed inset-0 z-10 flex flex-col items-center justify-center pointer-events-none">
        {hud.phase === 'countdown' && (
          <div className="text-center animate-k24-slam">
            <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-widest text-[#67C7C0] hud-stroke">
              HIỆP {hud.round}
            </div>
            <div className="font-display text-6xl sm:text-8xl font-extrabold italic text-white hud-stroke">
              {hud.phaseTimer > 0.7 ? 'CHUẨN BỊ' : 'CHIẾN!'}
            </div>
          </div>
        )}

        {hud.ultFlashTimer > 0 && hud.ultBannerText && (
          <div className="px-6 py-2 bg-[#0B1922]/95 border-y-2 border-amber-400">
            <div className="font-display text-2xl sm:text-4xl font-extrabold italic tracking-wide text-amber-300 text-center">
              {hud.ultBannerText}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div
        className="fixed bottom-0 inset-x-0 z-20 px-2.5 sm:px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] mobile-landscape-pad pointer-events-none"
        style={{ opacity: touchOpacity }}
      >
        {showTouchControls ? (
          <div
            style={{ touchAction: 'none', transform: `scale(${touchScale})`, transformOrigin: 'bottom center' }}
            className="w-full max-w-6xl mx-auto flex items-end justify-between gap-2 pb-1 px-1 pointer-events-auto touch-none select-none mobile-landscape-pad"
          >
            {/* Left Slide-Capable Directional Pad */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Nhảy"
                  {...bindTouch('jump')}
                  className="combat-btn w-14 h-11 sm:w-16 sm:h-12 rounded-2xl bg-[#071117]/55 active:bg-[#3E9E98]/90 border-2 border-white/75 text-white flex items-center justify-center"
                >
                  <ArrowUp className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  aria-label="Đỡ đòn"
                  {...bindTouch('block')}
                  className="combat-btn w-13 h-11 sm:w-15 sm:h-12 rounded-2xl bg-[#071117]/55 active:bg-sky-500/90 border-2 border-sky-300/85 text-sky-100 flex items-center justify-center"
                >
                  <Shield className="w-5 h-5" />
                </button>
              </div>

              <div
                className="combat-btn flex items-center gap-2 p-1 rounded-full bg-[#071117]/38 border border-white/40"
                onPointerDown={(e) => {
                  e.preventDefault();
                  dpadPtrRef.current = e.pointerId;
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  handleDpadSlide(e);
                }}
                onPointerMove={(e) => {
                  if (dpadPtrRef.current === e.pointerId) {
                    handleDpadSlide(e);
                  }
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  if (dpadPtrRef.current === e.pointerId) {
                    dpadPtrRef.current = null;
                    setDpadDirection(0);
                  }
                }}
                onPointerCancel={(e) => {
                  if (dpadPtrRef.current === e.pointerId) {
                    dpadPtrRef.current = null;
                    setDpadDirection(0);
                  }
                }}
                onLostPointerCapture={(e) => {
                  if (dpadPtrRef.current === e.pointerId) {
                    dpadPtrRef.current = null;
                    setDpadDirection(0);
                  }
                }}
              >
                <div
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 text-white flex items-center justify-center ${
                    dpadDir === -1 ? 'bg-[#3E9E98]/85 border-cyan-200' : 'bg-[#071117]/50 border-white/80'
                  }`}
                >
                  <ArrowLeft className="w-7 h-7" />
                </div>
                <div
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 text-white flex items-center justify-center ${
                    dpadDir === 1 ? 'bg-[#3E9E98]/85 border-cyan-200' : 'bg-[#071117]/50 border-white/80'
                  }`}
                >
                  <ArrowRight className="w-7 h-7" />
                </div>
              </div>
            </div>

            {/* Right Action Cluster with SVG Radial Cooldowns */}
            <div className="flex flex-col items-end gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Lướt né đòn"
                  {...bindTouch('dash', true)}
                  className="combat-btn h-10 sm:h-11 px-3.5 rounded-full bg-[#071117]/55 active:bg-slate-400/90 border-2 border-white/75 text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1"
                >
                  <Wind className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>Lướt</span>
                </button>
                <button
                  type="button"
                  aria-label={`Tuyệt kỹ ${mySpec.ultimate.shortName}`}
                  {...bindTouch('ult', true)}
                  className={`combat-btn h-10 sm:h-11 px-3.5 rounded-full border-2 text-[11px] sm:text-xs font-extrabold flex items-center gap-1 whitespace-nowrap ${
                    ultReady
                      ? 'bg-[#E11D48]/95 border-amber-300 text-white animate-k24-ult-pulse'
                      : 'bg-[#071117]/55 border-white/45 text-slate-100'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span>{ultReady ? 'TUYỆT KỸ!' : `Nộ ${Math.round(myEnergyPct)}%`}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Chiêu 1 ${mySpec.skill1.shortName}`}
                  {...bindTouch('skill1', true)}
                  className={`relative combat-btn w-13 h-13 sm:w-15 sm:h-15 rounded-full border-2 text-white flex flex-col items-center justify-center leading-tight overflow-hidden ${
                    myCd1 > 0
                      ? 'bg-[#071117]/65 border-amber-400/50 text-amber-200'
                      : 'bg-amber-500/70 active:bg-amber-400/95 border-amber-200'
                  }`}
                >
                  {myCd1 > 0 && (
                    <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 40 40">
                      <circle
                        cx="20"
                        cy="20"
                        r="17"
                        fill="none"
                        stroke="#FBBF24"
                        strokeWidth="3"
                        strokeDasharray={106.8}
                        strokeDashoffset={106.8 * cd1Ratio}
                      />
                    </svg>
                  )}
                  <span className="relative z-10 text-[10px] sm:text-[11px] font-extrabold truncate max-w-[46px]">
                    {myCd1 > 0 ? `${myCd1.toFixed(1)}s` : mySpec.skill1.shortName}
                  </span>
                  <span className="relative z-10 text-[8px] text-amber-100">C1</span>
                </button>

                <button
                  type="button"
                  aria-label={`Chiêu 2 ${mySpec.skill2.shortName}`}
                  {...bindTouch('skill2', true)}
                  className={`relative combat-btn w-13 h-13 sm:w-15 sm:h-15 rounded-full border-2 text-white flex flex-col items-center justify-center leading-tight overflow-hidden ${
                    myCd2 > 0
                      ? 'bg-[#071117]/65 border-teal-400/50 text-teal-200'
                      : 'bg-teal-500/70 active:bg-teal-400/95 border-teal-200'
                  }`}
                >
                  {myCd2 > 0 && (
                    <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 40 40">
                      <circle
                        cx="20"
                        cy="20"
                        r="17"
                        fill="none"
                        stroke="#2DD4BF"
                        strokeWidth="3"
                        strokeDasharray={106.8}
                        strokeDashoffset={106.8 * cd2Ratio}
                      />
                    </svg>
                  )}
                  <span className="relative z-10 text-[10px] sm:text-[11px] font-extrabold truncate max-w-[46px]">
                    {myCd2 > 0 ? `${myCd2.toFixed(1)}s` : mySpec.skill2.shortName}
                  </span>
                  <span className="relative z-10 text-[8px] text-teal-100">C2</span>
                </button>

                <button
                  type="button"
                  aria-label="Đánh thường"
                  {...bindTouch('attack', true)}
                  className="combat-btn w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-[#E11D48]/75 active:bg-rose-400/95 border-2 border-rose-200 text-white font-display text-lg sm:text-xl font-extrabold flex items-center justify-center shadow-lg"
                >
                  ĐÁNH
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-3xl mx-auto hidden sm:flex items-center justify-center gap-2.5 pb-1">
            <div className="px-3 py-1.5 rounded-md bg-[#0B1922]/92 border border-slate-600/80 text-xs flex items-center gap-2">
              <span className="font-mono-tabular font-bold text-sky-300">[J]</span>
              <span className="text-slate-100 font-semibold">{mySpec.normalAttackName}</span>
            </div>
            <div className="px-3 py-1.5 rounded-md bg-[#0B1922]/92 border border-amber-500/50 text-xs flex items-center gap-2">
              <span className="font-mono-tabular font-bold text-amber-300">[K]</span>
              <span className="text-slate-100 font-semibold">{mySpec.skill1.shortName}</span>
              {myCd1 > 0 && <span className="font-mono-tabular text-amber-300">{myCd1.toFixed(1)}s</span>}
            </div>
            <div className="px-3 py-1.5 rounded-md bg-[#0B1922]/92 border border-teal-500/50 text-xs flex items-center gap-2">
              <span className="font-mono-tabular font-bold text-teal-300">[L]</span>
              <span className="text-slate-100 font-semibold">{mySpec.skill2.shortName}</span>
              {myCd2 > 0 && <span className="font-mono-tabular text-teal-300">{myCd2.toFixed(1)}s</span>}
            </div>
            <div
              className={`px-3 py-1.5 rounded-md border text-xs flex items-center gap-2 ${
                ultReady
                  ? 'bg-[#E11D48] border-amber-300 text-white animate-k24-ult-pulse'
                  : 'bg-[#0B1922]/92 border-rose-500/40 text-slate-300'
              }`}
            >
              <span className="font-mono-tabular font-bold">[U]</span>
              <span className="font-bold">{mySpec.ultimate.shortName}</span>
              {!ultReady && <span className="font-mono-tabular text-rose-300">{Math.round(myEnergyPct)}%</span>}
            </div>
            <div className="px-2.5 py-1.5 rounded-md bg-[#0B1922]/92 border border-slate-700 text-xs text-slate-300 flex items-center gap-1.5">
              <ArrowDown className="w-3.5 h-3.5" />
              <span>[S] Thủ · [Shift] Lướt</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
