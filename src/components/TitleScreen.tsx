import { Film, Globe, Swords, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { useEffect } from 'react';

interface TitleScreenProps {
  muted: boolean;
  stats?: { wins: number; losses: number; bestStreak: number };
  onToggleMute: () => void;
  onReplayIntro: () => void;
  onStartAI: () => void;
  onOpenCustomRoom: () => void;
  onOpenOnline: () => void;
  onStartLocal2P: () => void;
}

export function TitleScreen({
  muted,
  stats,
  onToggleMute,
  onReplayIntro,
  onStartAI,
  onOpenCustomRoom,
  onOpenOnline,
  onStartLocal2P,
}: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartAI();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartAI]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between px-4 sm:px-10 pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-[max(2rem,env(safe-area-inset-bottom))] pointer-events-none">
      {/* Vertical open-window scrim on portrait mobile so the middle arena trailer shines clearly */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 sm:hidden"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,15,21,0.92) 0%, rgba(6,15,21,0.52) 20%, rgba(6,15,21,0.06) 36%, rgba(6,15,21,0.06) 64%, rgba(6,15,21,0.72) 81%, rgba(6,15,21,0.95) 100%)',
        }}
      />
      {/* Asymmetric calm dark scrim over left/bottom negative space on landscape & desktop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 hidden sm:block"
        style={{
          background:
            'linear-gradient(110deg, rgba(6,15,21,0.92) 0%, rgba(6,15,21,0.68) 46%, rgba(6,15,21,0.16) 82%, rgba(6,15,21,0.42) 100%)',
        }}
      />

      {/* Top utility row: Win/Loss streak badge + Xem Intro + Mute */}
      <div className="flex items-center justify-between gap-2 pointer-events-auto">
        {stats && (stats.wins > 0 || stats.losses > 0) ? (
          <div className="px-3 py-1.5 rounded-xl bg-[#0B1922]/92 border border-amber-400/55 text-xs font-extrabold text-amber-200 flex items-center gap-2 shadow-lg">
            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-mono-tabular">{stats.wins}T - {stats.losses}B</span>
            {stats.bestStreak >= 2 && (
              <span className="text-emerald-300 font-mono-tabular">· Chuỗi {stats.bestStreak}</span>
            )}
          </div>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="replay-intro-btn"
            onClick={onReplayIntro}
            className="h-10 px-3 rounded-xl bg-[#0B1922]/92 hover:bg-[#16303C] border border-amber-400/50 text-amber-200 text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md"
          >
            <Film className="w-4 h-4 text-amber-300" />
            <span>Xem Intro</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="h-10 w-10 flex items-center justify-center rounded-xl bg-[#0B1922]/92 border border-[#3E9E98]/50 text-slate-100 hover:bg-[#16303C] active:scale-95 transition-all cursor-pointer shadow-md"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Main Title Emblem & 4 Mode Actions */}
      <main className="flex-1 flex flex-col justify-between sm:flex-none sm:my-auto sm:max-w-[350px] md:max-w-xl mt-1 sm:mt-0 pointer-events-auto">
        <div className="mb-2 sm:mb-7 animate-k24-slam">
          <svg
            viewBox="0 0 600 116"
            className="w-full max-w-[340px] sm:max-w-[560px] mx-auto sm:mx-0 h-auto overflow-visible"
            role="img"
            aria-label="Đại chiến bố đời K24"
          >
            <defs>
              <linearGradient id="k24Teal" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3E9E98" />
                <stop offset="100%" stopColor="#67C7C0" />
              </linearGradient>
              <linearGradient id="k24Gold" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FDE047" />
                <stop offset="50%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#F97316" />
              </linearGradient>
              <filter id="titleGlow" x="-10%" y="-20%" width="120%" height="140%">
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity="0.7" />
              </filter>
            </defs>

            <g filter="url(#titleGlow)">
              <text
                x="4"
                y="74"
                fill="#F8FAFC"
                stroke="#071117"
                strokeWidth="12"
                paintOrder="stroke fill"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="800"
                fontStyle="italic"
                fontSize="68"
                letterSpacing="0.8"
              >
                ĐẠI CHIẾN BỐ ĐỜI
              </text>
              <text
                x="472"
                y="76"
                fill="url(#k24Gold)"
                stroke="#071117"
                strokeWidth="12"
                paintOrder="stroke fill"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="800"
                fontStyle="italic"
                fontSize="76"
              >
                K24
              </text>
              <rect x="6" y="92" width="210" height="7" rx="3.5" fill="url(#k24Teal)" />
              <rect x="224" y="92" width="52" height="7" rx="3.5" fill="#E11D48" />
            </g>
          </svg>
        </div>

        {/* 4 Mode Actions */}
        <div className="grid grid-cols-2 sm:flex sm:flex-row sm:flex-wrap gap-2 sm:gap-3 max-w-lg">
          <button
            type="button"
            data-start="true"
            onClick={onStartAI}
            className="sm:flex-1 sm:min-w-[170px] min-h-[50px] sm:min-h-[54px] px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] border-2 border-rose-300/60 text-white font-extrabold text-[12.5px] sm:text-base leading-tight text-center flex items-center justify-center gap-2 shadow-lg shadow-rose-950/55 transition-transform active:scale-[0.97] sm:whitespace-nowrap cursor-pointer"
          >
            <Swords className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span>Đấu Với Máy (AI)</span>
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="sm:flex-1 sm:min-w-[170px] min-h-[50px] sm:min-h-[54px] px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#3E9E98] hover:bg-[#318580] border-2 border-[#67C7C0]/70 text-[#051419] font-extrabold text-[12.5px] sm:text-base leading-tight text-center flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.97] sm:whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span>Đấu Online (Mời Bạn)</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomRoom}
            className="sm:flex-1 sm:min-w-[160px] min-h-[48px] px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 border-2 border-fuchsia-300/60 text-white font-extrabold text-[12.5px] sm:text-sm leading-tight text-center flex items-center justify-center gap-2 transition-transform active:scale-[0.97] sm:whitespace-nowrap cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>Phòng Tự Do (5vs5)</span>
          </button>

          <button
            type="button"
            onClick={onStartLocal2P}
            className="sm:w-auto min-h-[48px] px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-[#0E202B]/95 hover:bg-[#183342] border border-slate-500/70 text-slate-100 font-bold text-[12.5px] sm:text-sm leading-tight text-center flex items-center justify-center gap-2 transition-colors sm:whitespace-nowrap cursor-pointer active:scale-[0.97]"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>2 Người / 1 Máy</span>
          </button>
        </div>
      </main>

      <footer className="hidden sm:flex items-center gap-2 text-xs sm:text-sm text-slate-300/85 font-medium tracking-wide">
        <span>A/D Di chuyển</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span>W Nhảy</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span>S Đỡ đòn</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span>J Đánh 3 nhịp</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span>K / L Chiêu</span>
        <span aria-hidden="true" className="text-slate-500">·</span>
        <span>U Tuyệt Kỹ</span>
      </footer>
    </div>
  );
}
