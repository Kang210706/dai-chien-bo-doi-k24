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
import type { FighterId, GameMode, InputState, RoundPhase } from '../game/types.ts';

export interface HudSnapshot {
  p1Id: FighterId;
  p2Id: FighterId;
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
  round: number;
  wins: [number, number];
  roundTimer: number;
  phase: RoundPhase;
  phaseTimer: number;
  ultBannerText: string;
  ultFlashTimer: number;
  pingMs?: number | null;
}

interface BattleHudProps {
  hud: HudSnapshot;
  mode: GameMode;
  controlledSlot: number;
  roomCode: string | null;
  muted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onPause: () => void;
  onTouchInputChange: (key: keyof InputState, pressed: boolean) => void;
}

export function BattleHud({
  hud,
  mode,
  controlledSlot,
  roomCode,
  muted,
  showTouchControls,
  onToggleMute,
  onToggleTouchControls,
  onPause,
  onTouchInputChange,
}: BattleHudProps) {
  const p1Spec = getFighterSpec(hud.p1Id);
  const p2Spec = getFighterSpec(hud.p2Id);
  const mySpec = controlledSlot === 0 ? p1Spec : p2Spec;
  const myEnergy = controlledSlot === 0 ? hud.p1Energy : hud.p2Energy;
  const myCd1 = controlledSlot === 0 ? hud.p1Cd1 : hud.p2Cd1;
  const myCd2 = controlledSlot === 0 ? hud.p1Cd2 : hud.p2Cd2;
  const ultReady = myEnergy >= 100;

  const p1Pct = Math.max(0, Math.min(100, (hud.p1Hp / hud.p1MaxHp) * 100));
  const p1GhostPct = Math.max(p1Pct, Math.min(100, (hud.p1GhostHp / hud.p1MaxHp) * 100));
  const p2Pct = Math.max(0, Math.min(100, (hud.p2Hp / hud.p2MaxHp) * 100));
  const p2GhostPct = Math.max(p2Pct, Math.min(100, (hud.p2GhostHp / hud.p2MaxHp) * 100));

  const bindTouch = (key: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onTouchInputChange(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onTouchInputChange(key, false);
    },
    onPointerCancel: () => onTouchInputChange(key, false),
  });

  // Slide-friendly directional touch handler for Left/Right thumb smoothness
  const handleDpadSlide = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    onTouchInputChange('left', relX < 0.42);
    onTouchInputChange('right', relX > 0.58);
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

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between px-2.5 sm:px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {/* Top Fighting Arcade Bar */}
      <div className="w-full max-w-6xl mx-auto">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-1.5 sm:gap-4">
          {/* Player 1 Vitality + Nộ */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-baseline justify-between gap-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-display text-base sm:text-2xl font-extrabold uppercase tracking-wide text-white hud-stroke-sm truncate">
                  {hud.p1Name}
                </span>
                <div className="flex items-center gap-0.5 shrink-0" aria-label={`Hiệp thắng P1: ${hud.wins[0]}`}>
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm border border-[#081319] ${
                        i < hud.wins[0] ? 'bg-amber-400' : 'bg-[#0D1E27]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="font-mono-tabular text-[11px] sm:text-sm font-bold text-white hud-stroke-sm shrink-0">
                {Math.round(hud.p1Hp)}/{hud.p1MaxHp}
              </span>
            </div>

            {/* Beveled HP Bar with trailing damage ghost */}
            <div className="relative h-4 sm:h-6 rounded-sm bg-[#09151C] border-2 border-[#081319] overflow-hidden shadow-md">
              <div
                className="absolute inset-y-0 left-0 bg-amber-400"
                style={{ width: `${p1GhostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-emerald-500"
                style={{
                  width: `${p1Pct}%`,
                  backgroundColor: p1Pct < 28 ? '#EF4444' : p1Pct < 55 ? '#F59E0B' : '#22C55E',
                }}
              />
            </div>

            {/* Nộ (Ultimate) Energy Gauge */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 h-2 sm:h-2.5 rounded-sm bg-[#09151C] border border-slate-700 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0"
                  style={{
                    width: `${Math.min(100, hud.p1Energy)}%`,
                    backgroundColor: hud.p1Energy >= 100 ? '#F43F5E' : '#38BDF8',
                  }}
                />
              </div>
              <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold text-sky-300 hud-stroke-sm shrink-0">
                NỘ {Math.round(hud.p1Energy)}%
              </span>
            </div>

            {hud.p1Combo >= 2 && (
              <div className="font-display text-lg sm:text-2xl font-extrabold italic text-amber-300 hud-stroke-sm">
                {hud.p1Combo} HIT COMBO!
              </div>
            )}
          </div>

          {/* Center Round Timer Plaque */}
          <div className="flex flex-col items-center shrink-0">
            <div className="px-2 sm:px-4 py-1 rounded-md bg-[#0B1922] border-2 border-[#3E9E98] text-center shadow-lg">
              <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-[#67C7C0] leading-none whitespace-nowrap">
                HIỆP {hud.round}
              </div>
              <div
                data-testid="round-timer"
                className="font-mono-tabular text-xl sm:text-3xl font-bold text-white leading-tight"
              >
                {Math.ceil(hud.roundTimer).toString().padStart(2, '0')}
              </div>
            </div>
            {roomCode && (
              <div className="mt-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono-tabular font-bold text-slate-200 hud-stroke-sm whitespace-nowrap">
                <span>PHÒNG {roomCode}</span>
                {typeof hud.pingMs === 'number' && (
                  <span
                    className={
                      hud.pingMs < 70
                        ? 'text-emerald-300'
                        : hud.pingMs < 140
                          ? 'text-amber-300'
                          : 'text-rose-400'
                    }
                  >
                    · {hud.pingMs}ms
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Player 2 Vitality + Nộ (Mirrored) */}
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-baseline justify-between gap-1 min-w-0">
              <span className="font-mono-tabular text-[11px] sm:text-sm font-bold text-white hud-stroke-sm shrink-0">
                {Math.round(hud.p2Hp)}/{hud.p2MaxHp}
              </span>
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="flex items-center gap-0.5 shrink-0" aria-label={`Hiệp thắng P2: ${hud.wins[1]}`}>
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-sm border border-[#081319] ${
                        i < hud.wins[1] ? 'bg-amber-400' : 'bg-[#0D1E27]'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-display text-base sm:text-2xl font-extrabold uppercase tracking-wide text-white hud-stroke-sm truncate">
                  {hud.p2Name}
                </span>
              </div>
            </div>

            <div className="relative h-4 sm:h-6 rounded-sm bg-[#09151C] border-2 border-[#081319] overflow-hidden shadow-md">
              <div
                className="absolute inset-y-0 right-0 bg-amber-400"
                style={{ width: `${p2GhostPct}%` }}
              />
              <div
                className="absolute inset-y-0 right-0"
                style={{
                  width: `${p2Pct}%`,
                  backgroundColor: p2Pct < 28 ? '#EF4444' : p2Pct < 55 ? '#F59E0B' : '#22C55E',
                }}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold text-rose-300 hud-stroke-sm shrink-0">
                NỘ {Math.round(hud.p2Energy)}%
              </span>
              <div className="relative flex-1 h-2 sm:h-2.5 rounded-sm bg-[#09151C] border border-slate-700 overflow-hidden">
                <div
                  className="absolute inset-y-0 right-0"
                  style={{
                    width: `${Math.min(100, hud.p2Energy)}%`,
                    backgroundColor: hud.p2Energy >= 100 ? '#F43F5E' : '#FB7185',
                  }}
                />
              </div>
            </div>

            {hud.p2Combo >= 2 && (
              <div className="font-display text-lg sm:text-2xl font-extrabold italic text-amber-300 hud-stroke-sm text-right">
                {hud.p2Combo} HIT COMBO!
              </div>
            )}
          </div>
        </div>

        {/* Top-Right Compact Utility Buttons */}
        <div className="mt-1.5 flex justify-end gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              void handleToggleLandscapeFullscreen();
            }}
            aria-label="Toàn màn hình ngang"
            title="Toàn màn hình / Xoay ngang"
            className="h-9 w-9 sm:hidden rounded-md bg-[#0B1922]/90 hover:bg-[#162C3B] border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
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
            className={`h-9 w-9 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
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
            className="h-9 w-9 rounded-md bg-[#0B1922]/90 hover:bg-[#162C3B] border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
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
              className="h-9 w-9 rounded-md bg-[#0B1922]/90 hover:bg-[#162C3B] border border-slate-600 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Center Countdown / Ultimate Flash Banner */}
      <div className="my-auto flex flex-col items-center justify-center pointer-events-none">
        {hud.phase === 'countdown' && (
          <div className="text-center">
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

      {/* Bottom Area: Large Ergonomic Mobile Touch Pad (Portrait & Landscape!) */}
      {showTouchControls ? (
        <div className="w-full max-w-6xl mx-auto flex items-end justify-between gap-2 pb-1 px-1 pointer-events-auto touch-none select-none">
          {/* Left Slide-Capable Directional Pad */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Nhảy"
                {...bindTouch('jump')}
                className="w-16 h-14 sm:w-18 sm:h-15 rounded-2xl bg-[#0E202B]/80 backdrop-blur-sm active:bg-[#3E9E98] active:scale-95 border-2 border-slate-300/75 text-white flex items-center justify-center shadow-lg transition-transform"
              >
                <ArrowUp className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label="Đỡ đòn"
                {...bindTouch('block')}
                className="w-14 h-14 sm:w-16 sm:h-15 rounded-2xl bg-[#0E202B]/80 backdrop-blur-sm active:bg-sky-500 active:scale-95 border-2 border-sky-400/85 text-sky-200 flex items-center justify-center shadow-lg transition-transform"
              >
                <Shield className="w-6 h-6" />
              </button>
            </div>

            <div
              className="flex items-center gap-2.5 p-1 rounded-full bg-[#09161D]/45 border border-slate-600/40"
              onPointerDown={(e) => {
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                handleDpadSlide(e);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pointerType === 'touch') {
                  handleDpadSlide(e);
                }
              }}
              onPointerUp={() => {
                onTouchInputChange('left', false);
                onTouchInputChange('right', false);
              }}
              onPointerCancel={() => {
                onTouchInputChange('left', false);
                onTouchInputChange('right', false);
              }}
            >
              <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-[#0E202B]/88 border-2 border-slate-300/80 text-white flex items-center justify-center shadow-lg">
                <ArrowLeft className="w-8 h-8" />
              </div>
              <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-full bg-[#0E202B]/88 border-2 border-slate-300/80 text-white flex items-center justify-center shadow-lg">
                <ArrowRight className="w-8 h-8" />
              </div>
            </div>
          </div>

          {/* Right BIG Action Buttons */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Lướt né đòn"
                {...bindTouch('dash')}
                className="h-12 sm:h-13 px-4 rounded-full bg-[#0E202B]/85 backdrop-blur-sm active:bg-slate-600 active:scale-95 border-2 border-slate-300/80 text-slate-100 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-lg transition-transform"
              >
                <Wind className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>Lướt</span>
              </button>
              <button
                type="button"
                aria-label={`Tuyệt kỹ ${mySpec.ultimate.shortName}`}
                {...bindTouch('ult')}
                className={`h-12 sm:h-13 px-4 rounded-full border-2 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap shadow-lg active:scale-95 transition-transform ${
                  ultReady
                    ? 'bg-[#E11D48] border-amber-300 text-white animate-pulse'
                    : 'bg-[#1A131A]/85 backdrop-blur-sm border-slate-600 text-slate-300'
                }`}
              >
                <Zap className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>{ultReady ? 'TUYỆT KỸ!' : `Nộ ${Math.round(myEnergy)}%`}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={`Chiêu 1 ${mySpec.skill1.shortName}`}
                {...bindTouch('skill1')}
                className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full border-2 text-white flex flex-col items-center justify-center leading-tight shadow-lg active:scale-95 transition-transform ${
                  myCd1 > 0
                    ? 'bg-amber-950/85 border-amber-700/60 text-amber-200/80'
                    : 'bg-amber-600/92 active:bg-amber-500 border-amber-200'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-extrabold truncate max-w-[56px]">
                  {myCd1 > 0 ? `${myCd1.toFixed(1)}s` : mySpec.skill1.shortName}
                </span>
                <span className="text-[9px] text-amber-100">Chiêu 1</span>
              </button>

              <button
                type="button"
                aria-label={`Chiêu 2 ${mySpec.skill2.shortName}`}
                {...bindTouch('skill2')}
                className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full border-2 text-white flex flex-col items-center justify-center leading-tight shadow-lg active:scale-95 transition-transform ${
                  myCd2 > 0
                    ? 'bg-teal-950/85 border-teal-700/60 text-teal-200/80'
                    : 'bg-teal-600/92 active:bg-teal-500 border-teal-200'
                }`}
              >
                <span className="text-[11px] sm:text-xs font-extrabold truncate max-w-[56px]">
                  {myCd2 > 0 ? `${myCd2.toFixed(1)}s` : mySpec.skill2.shortName}
                </span>
                <span className="text-[9px] text-teal-100">Chiêu 2</span>
              </button>

              <button
                type="button"
                aria-label="Đánh thường"
                {...bindTouch('attack')}
                className="w-[74px] h-[74px] sm:w-20 sm:h-20 rounded-full bg-[#E11D48]/95 active:bg-rose-500 active:scale-95 border-3 border-rose-200 text-white font-display text-xl sm:text-2xl font-extrabold flex items-center justify-center shadow-xl transition-transform"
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
                ? 'bg-[#E11D48] border-amber-300 text-white'
                : 'bg-[#0B1922]/92 border-rose-500/40 text-slate-300'
            }`}
          >
            <span className="font-mono-tabular font-bold">[U]</span>
            <span className="font-bold">{mySpec.ultimate.shortName}</span>
            {!ultReady && <span className="font-mono-tabular text-rose-300">{Math.round(myEnergy)}%</span>}
          </div>
          <div className="px-2.5 py-1.5 rounded-md bg-[#0B1922]/92 border border-slate-700 text-xs text-slate-300 flex items-center gap-1.5">
            <ArrowDown className="w-3.5 h-3.5" />
            <span>[S] Thủ · [Shift] Lướt</span>
          </div>
        </div>
      )}
    </div>
  );
}
