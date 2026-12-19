import { Globe, Swords, Users, Volume2, VolumeX } from 'lucide-react';
import { useEffect } from 'react';

interface TitleScreenProps {
  muted: boolean;
  stats?: { wins: number; losses: number; bestStreak: number };
  onToggleMute: () => void;
  onStartAI: () => void;
  onStart2v2AI: () => void;
  onOpenOnline: () => void;
  onStartLocal2P: () => void;
}

export function TitleScreen({
  muted,
  stats,
  onToggleMute,
  onStartAI,
  onStart2v2AI,
  onOpenOnline,
  onStartLocal2P,
}: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartAI();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartAI]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-10 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pointer-events-none">
      {/* Asymmetric calm dark scrim over left/bottom negative space */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(110deg, rgba(6,15,21,0.9) 0%, rgba(6,15,21,0.68) 46%, rgba(6,15,21,0.16) 82%, rgba(6,15,21,0.42) 100%)',
        }}
      />

      {/* Top row: Win streak badge + mute button */}
      <div className="flex items-center justify-between pointer-events-auto">
        {stats && (stats.wins > 0 || stats.losses > 0) ? (
          <div className="px-3 py-1.5 rounded-xl bg-[#0E1E26]/90 border border-amber-400/50 text-xs font-bold text-amber-200 flex items-center gap-2">
            <span>🏆 {stats.wins}T - {stats.losses}B</span>
            {stats.bestStreak >= 2 && <span className="text-emerald-300">· Chuỗi {stats.bestStreak}</span>}
          </div>
        ) : <div />}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="h-11 w-11 flex items-center justify-center rounded-xl bg-[#0E1E26]/90 border border-[#3E9E98]/45 text-slate-100 hover:bg-[#16303C] active:scale-95 transition-all cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Title Emblem & Mode Actions — clean game name only */}
      <main className="my-auto max-w-xl pointer-events-auto">
        <div className="mb-5 sm:mb-7">
          <svg
            viewBox="0 0 600 116"
            className="w-full max-w-[560px] h-auto overflow-visible"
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
                <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#000000" floodOpacity="0.65" />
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

        {/* 3 Primary Mode Actions */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 max-w-lg">
          <button
            type="button"
            data-start="true"
            onClick={onStartAI}
            className="flex-1 min-w-[180px] min-h-[54px] px-6 py-3 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-rose-950/50 transition-transform active:scale-[0.97] whitespace-nowrap cursor-pointer"
          >
            <Swords className="w-5 h-5 shrink-0" />
            <span>Đấu Với Máy (AI)</span>
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="flex-1 min-w-[180px] min-h-[54px] px-6 py-3 rounded-xl bg-[#3E9E98] hover:bg-[#318580] text-[#051419] font-extrabold text-base flex items-center justify-center gap-2.5 shadow-lg transition-transform active:scale-[0.97] whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-5 h-5 shrink-0" />
            <span>Đấu Online (Mời Bạn)</span>
          </button>

          <button
            type="button"
            onClick={onStart2v2AI}
            className="flex-1 min-w-[160px] min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1C1917] font-extrabold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.97] whitespace-nowrap cursor-pointer shadow-lg"
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span>Đấu 2vs2 (Đồng Đội)</span>
          </button>

          <button
            type="button"
            onClick={onStartLocal2P}
            className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#12232D]/95 hover:bg-[#1B3341] border border-slate-600/60 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer active:scale-[0.97]"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>2 Người / 1 Máy</span>
          </button>
        </div>
      </main>

      <footer className="hidden sm:block text-xs sm:text-sm text-slate-300/80 font-medium tracking-wide">
        <span>A/D Di chuyển</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>W Nhảy</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>S Đỡ / Chặn hoàn hảo</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>J Đánh / Nhảy đập</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>K / L Chiêu</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>U Tuyệt Kỹ</span>
      </footer>
    </div>
  );
}
