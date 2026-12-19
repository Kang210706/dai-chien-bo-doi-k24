import { Globe, Swords, Users, Volume2, VolumeX } from 'lucide-react';
import { useEffect } from 'react';

interface TitleScreenProps {
  muted: boolean;
  onToggleMute: () => void;
  onStartAI: () => void;
  onOpenOnline: () => void;
  onStartLocal2P: () => void;
}

export function TitleScreen({
  muted,
  onToggleMute,
  onStartAI,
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
            'linear-gradient(110deg, rgba(6,15,21,0.92) 0%, rgba(6,15,21,0.74) 48%, rgba(6,15,21,0.22) 82%, rgba(6,15,21,0.48) 100%)',
        }}
      />

      {/* Top row: mute button */}
      <div className="flex justify-end pointer-events-auto">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="h-11 w-11 flex items-center justify-center rounded-xl bg-[#0E1E26]/90 border border-[#3E9E98]/45 text-slate-100 hover:bg-[#16303C] active:scale-95 transition-all cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Title Emblem & Mode Actions */}
      <main className="my-auto max-w-xl pointer-events-auto">
        <div className="mb-5 sm:mb-6">
          <svg
            viewBox="0 0 600 182"
            className="w-full max-w-[540px] h-auto overflow-visible"
            role="img"
            aria-label="Đại chiến bố đời K24"
          >
            <defs>
              <linearGradient id="k24Teal" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#3E9E98" />
                <stop offset="100%" stopColor="#67C7C0" />
              </linearGradient>
              <linearGradient id="k24Gold" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#F97316" />
              </linearGradient>
            </defs>

            {/* Diagonal badge */}
            <polygon points="8,10 340,10 326,44 0,44" fill="#E11D48" />
            <circle cx="26" cy="27" r="9" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <path d="M22 27 L25 30 L31 23" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <text
              x="44"
              y="34"
              fill="#FFFFFF"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="21"
              letterSpacing="1.8"
            >
              ĐẤU TRƯỜNG ĐỐI KHÁNG · 60FPS
            </text>

            {/* Heavy display title */}
            <text
              x="4"
              y="108"
              fill="#F8FAFC"
              stroke="#071117"
              strokeWidth="10"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="62"
              letterSpacing="0.5"
            >
              ĐẠI CHIẾN BỐ ĐỜI
            </text>
            <text
              x="456"
              y="110"
              fill="url(#k24Gold)"
              stroke="#071117"
              strokeWidth="9"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="68"
            >
              K24
            </text>

            {/* Accent bar + subtitle */}
            <rect x="6" y="124" width="248" height="6" rx="3" fill="url(#k24Teal)" />
            <text
              x="6"
              y="156"
              fill="#CBD5E1"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="600"
              fontSize="17"
            >
              10 chiến thần · Combo 3 đòn & Tuyệt kỹ bá đạo · Solo Online
            </text>
          </svg>
        </div>

        {/* 3 Primary Mode Actions */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 max-w-lg">
          <button
            type="button"
            data-start="true"
            onClick={onStartAI}
            className="flex-1 min-w-[190px] min-h-[54px] px-6 py-3 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-base flex items-center justify-center gap-2.5 shadow-lg shadow-rose-950/50 transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <Swords className="w-5 h-5 shrink-0" />
            <span>Đấu Với Máy (AI)</span>
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="flex-1 min-w-[190px] min-h-[54px] px-6 py-3 rounded-xl bg-[#3E9E98] hover:bg-[#318580] text-[#051419] font-extrabold text-base flex items-center justify-center gap-2.5 shadow-lg transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-5 h-5 shrink-0" />
            <span>Đấu Online (Mời Bạn)</span>
          </button>

          <button
            type="button"
            onClick={onStartLocal2P}
            className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#12232D]/95 hover:bg-[#1B3341] border border-slate-600/60 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer active:scale-[0.98]"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>2 Người / 1 Máy</span>
          </button>
        </div>
      </main>

      {/* Bottom control hint (hidden on tiny screens for cleaner mobile layout) */}
      <footer className="hidden sm:block text-xs sm:text-sm text-slate-300/90 font-medium tracking-wide">
        <span>A/D Di chuyển</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>W Nhảy</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>S Đỡ / Chặn hoàn hảo</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>J Combo 3 đòn</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>K / L Chiêu</span>
        <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
        <span>U Tuyệt Kỹ</span>
      </footer>
    </div>
  );
}
