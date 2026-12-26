import { Home, RefreshCw, WifiOff } from 'lucide-react';

interface ReconnectOverlayProps {
  connectionState: 'online' | 'reconnecting' | 'lost';
  reconnectAttempt: number;
  roomNotice: string | null;
  onCancelToTitle: () => void;
}

export function ReconnectOverlay({
  connectionState,
  reconnectAttempt,
  roomNotice,
  onCancelToTitle,
}: ReconnectOverlayProps) {
  const showReconnectBanner = connectionState === 'reconnecting' || connectionState === 'lost';

  if (!showReconnectBanner && !roomNotice) {
    return null;
  }

  return (
    <>
      {roomNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="room-notice"
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-50 pointer-events-none animate-k24-toast px-4"
        >
          <div className="px-4 py-2 rounded-full bg-[#07151E]/95 border border-[#3E9E98]/70 text-xs sm:text-sm font-bold text-slate-100 shadow-xl backdrop-blur-md whitespace-nowrap max-w-[92vw] truncate">
            {roomNotice}
          </div>
        </div>
      )}

      {showReconnectBanner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trạng thái kết nối"
          data-testid="reconnect-overlay"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040C12]/70 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0B1922]/96 border-2 border-amber-400/70 p-5 shadow-2xl text-center animate-k24-slam">
            <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/20 border border-amber-400/60 flex items-center justify-center mb-3 text-amber-300">
              {connectionState === 'reconnecting' ? (
                <RefreshCw className="w-6 h-6 animate-spin" />
              ) : (
                <WifiOff className="w-6 h-6 text-rose-400" />
              )}
            </div>

            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
              {connectionState === 'reconnecting' ? 'Đang Kết Nối Lại...' : 'Mất Kết Nối Phòng Đấu'}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
              {connectionState === 'reconnecting' ? (
                <>
                  Hệ thống đang giữ chỗ cho bạn trong cửa sổ <strong className="text-amber-300">30 giây</strong>.
                  <br />
                  <span className="font-mono-tabular text-sky-300 font-bold">
                    Lần thử #{Math.max(1, reconnectAttempt)}
                  </span>
                </>
              ) : (
                'Kết nối tới máy chủ bị gián đoạn quá 30 giây.'
              )}
            </p>

            <button
              type="button"
              onClick={onCancelToTitle}
              className="mt-4 w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#162F3C] hover:bg-[#1E4051] border border-slate-500/60 text-slate-100 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Home className="w-4 h-4" />
              <span>Thoát về trang chủ</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
