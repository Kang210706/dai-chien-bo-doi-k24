import { Crown, Gauge, Home, Play, RotateCcw, Skull, Users } from 'lucide-react';
import type { GameMode } from '../game/types.ts';

interface MatchModalProps {
  variant: 'paused' | 'gameover';
  mode: GameMode;
  winnerText?: string;
  subText?: string;
  wins: [number, number];
  damageDealt: [number, number];
  maxCombo: [number, number];
  p1Name: string;
  p2Name: string;
  bgmMuted?: boolean;
  sfxMuted?: boolean;
  touchScale?: number;
  touchOpacity?: number;
  fps?: number | null;
  lowQuality?: boolean;
  onToggleLowQuality?: () => void;
  onToggleBgm?: () => void;
  onToggleSfx?: () => void;
  onChangeTouchScale?: (val: number) => void;
  onChangeTouchOpacity?: (val: number) => void;
  onResume?: () => void;
  onRematch: () => void;
  onChangeFighters: () => void;
  onReturnTitle: () => void;
}

export function MatchModal({
  variant,
  mode,
  winnerText,
  subText,
  wins,
  damageDealt,
  maxCombo,
  p1Name,
  p2Name,
  bgmMuted,
  sfxMuted,
  touchScale = 1,
  touchOpacity = 0.85,
  fps = null,
  lowQuality = false,
  onToggleLowQuality,
  onToggleBgm,
  onToggleSfx,
  onChangeTouchScale,
  onChangeTouchOpacity,
  onResume,
  onRematch,
  onChangeFighters,
  onReturnTitle,
}: MatchModalProps) {
  const isDefeat = winnerText === 'Gà vậy ba';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#071117]/84 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={variant === 'paused' ? 'Tạm dừng trận đấu' : 'Kết quả trận đấu'}
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#0D1E27] border-2 border-[#3E9E98]/65 p-5 sm:p-6 comic-panel text-center animate-k24-slam"
      >
        {variant === 'paused' ? (
          <>
            <h2 className="font-display text-4xl font-extrabold uppercase tracking-wide text-white">
              Tạm Dừng
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-4">
              Cài đặt âm thanh, đồ họa & phím cảm ứng
            </p>

            <div className="mb-4 rounded-xl bg-[#09161D] border border-slate-700/75 p-3 text-left space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleBgm}
                  className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                    bgmMuted ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-teal-900/60 border-teal-400/60 text-teal-200'
                  }`}
                >
                  Nhạc nền: {bgmMuted ? 'TẮT' : 'BẬT'}
                </button>
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                    sfxMuted ? 'bg-slate-900 border-slate-700 text-slate-400' : 'bg-amber-900/60 border-amber-400/60 text-amber-200'
                  }`}
                >
                  Hiệu ứng: {sfxMuted ? 'TẮT' : 'BẬT'}
                </button>
              </div>

              {onToggleLowQuality && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300 pt-1 border-t border-slate-800">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Đồ họa{typeof fps === 'number' && fps > 0 ? ` (${fps} FPS)` : ''}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onToggleLowQuality}
                    className={`px-3 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                      lowQuality
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    }`}
                  >
                    {lowQuality ? 'Siêu Mượt (Nhẹ)' : 'Sắc Nét (Cao)'}
                  </button>
                </div>
              )}

              {onChangeTouchScale && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300 pt-1 border-t border-slate-800">
                  <span className="font-semibold">Cỡ nút ĐT</span>
                  <div className="flex gap-1">
                    {[{ v: 0.85, l: 'Nhỏ' }, { v: 1, l: 'Vừa' }, { v: 1.15, l: 'To' }].map((o) => (
                      <button
                        key={o.v}
                        type="button"
                        onClick={() => onChangeTouchScale(o.v)}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                          touchScale === o.v
                            ? 'bg-[#3E9E98] border-teal-200 text-[#051419]'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        {o.l}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onChangeTouchOpacity && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                  <span className="font-semibold">Độ mờ nút</span>
                  <input
                    type="range"
                    min={0.35}
                    max={1}
                    step={0.05}
                    value={touchOpacity}
                    onChange={(e) => onChangeTouchOpacity(Number(e.target.value))}
                    className="w-32 accent-[#3E9E98]"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Tiếp Tục</span>
              </button>
              <button
                type="button"
                onClick={onRematch}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#162F3C] hover:bg-[#1E4051] text-slate-100 font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Đấu Lại Từ Đầu</span>
              </button>
              <button
                type="button"
                onClick={onChangeFighters}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#162F3C] hover:bg-[#1E4051] text-slate-100 font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Đổi Nhân Vật & Skin</span>
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#09161D] hover:bg-[#122631] border border-slate-700 text-slate-300 font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về Màn Hình Chính</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              className={`mx-auto w-16 h-16 rounded-full border-2 flex items-center justify-center mb-3 ${
                isDefeat
                  ? 'bg-rose-500/20 border-rose-400/70'
                  : 'bg-amber-500/20 border-amber-300/80 shadow-lg shadow-amber-900/40'
              }`}
            >
              {isDefeat ? (
                <Skull className="w-8 h-8 text-rose-300" />
              ) : (
                <Crown className="w-8 h-8 text-amber-300" />
              )}
            </div>

            <h2
              data-testid="match-result-headline"
              className={`font-display text-4xl sm:text-5xl font-extrabold italic uppercase tracking-wide ${
                isDefeat ? 'text-rose-300' : 'text-amber-200'
              }`}
            >
              {winnerText ?? 'Kết Thúc Trận Đấu'}
            </h2>
            {subText && <p className="text-sm text-slate-300 mt-1">{subText}</p>}

            {/* Tabular Match Metrics */}
            <div className="grid grid-cols-3 gap-2.5 my-5">
              <div className="rounded-xl bg-[#09161D] border border-slate-700/70 p-2.5">
                <div className="text-[11px] font-semibold uppercase text-slate-400">Tỉ Số Hiệp</div>
                <div className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                  {wins[0]} - {wins[1]}
                </div>
              </div>
              <div className="rounded-xl bg-[#09161D] border border-slate-700/70 p-2.5">
                <div className="text-[11px] font-semibold uppercase text-slate-400">Sát Thương</div>
                <div className="font-mono-tabular text-lg font-bold text-amber-300 mt-0.5">
                  {damageDealt[0]} / {damageDealt[1]}
                </div>
              </div>
              <div className="rounded-xl bg-[#09161D] border border-slate-700/70 p-2.5">
                <div className="text-[11px] font-semibold uppercase text-slate-400">Max Combo</div>
                <div className="font-mono-tabular text-lg font-bold text-[#67C7C0] mt-0.5">
                  {maxCombo[0]} / {maxCombo[1]}
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-400 mb-5">
              {p1Name} vs {p2Name}
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRematch}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{mode === 'online' ? 'Tái Đấu Online' : 'Đấu Lại Ngay'}</span>
              </button>
              {mode !== 'online' && (
                <button
                  type="button"
                  onClick={onChangeFighters}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#162F3C] hover:bg-[#1E4051] text-slate-100 font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Chọn Nhân Vật & Skin Khác</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#09161D] hover:bg-[#122631] border border-slate-700 text-slate-300 font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Về Màn Hình Chính</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
