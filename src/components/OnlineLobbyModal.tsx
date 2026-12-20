import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Loader2,
  LogIn,
  PlusCircle,
  Share2,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RoomSnapshot } from '../game/types.ts';
import { normalizeRoomCode } from '../shared/roomLogic.ts';

interface OnlineLobbyModalProps {
  initialCode: string;
  room: RoomSnapshot | null;
  connecting: boolean;
  error: string | null;
  onCreateRoom: (playerName: string, teamSize: 1 | 2, customMode?: boolean) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onBack: () => void;
}

async function copyTextReliable(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function OnlineLobbyModal({
  initialCode,
  room,
  connecting,
  error,
  onCreateRoom,
  onJoinRoom,
  onBack,
}: OnlineLobbyModalProps) {
  const [playerName, setPlayerName] = useState('Chiến thần K24');
  const [teamSize, setTeamSize] = useState<1 | 2>(1);
  const [customMode, setCustomMode] = useState(false);
  const [codeInput, setCodeInput] = useState(initialCode);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | 'fail' | null>(null);
  const [inviteStatus, setInviteStatus] = useState<'checking' | 'found' | 'missing' | null>(
    initialCode.length >= 4 ? 'checking' : null
  );

  // Verify invite link room code exists on server
  useEffect(() => {
    if (!initialCode || initialCode.length < 4 || room) {
      return;
    }
    let cancelled = false;
    setInviteStatus('checking');
    fetch(`/api/room/${encodeURIComponent(initialCode)}`)
      .then((res) => (res.ok ? res.json() : { exists: false }))
      .then((data) => {
        if (!cancelled) {
          setInviteStatus(data.exists ? 'found' : 'missing');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInviteStatus(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialCode, room]);

  const getShareUrl = () => {
    if (!room) return '';
    return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room.code)}`;
  };

  const handleCopyCode = async () => {
    if (!room) return;
    const ok = await copyTextReliable(room.code);
    setCopiedType(ok ? 'code' : 'fail');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleCopyLink = async () => {
    if (!room) return;
    const ok = await copyTextReliable(getShareUrl());
    setCopiedType(ok ? 'link' : 'fail');
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleShareInvite = async () => {
    if (!room) return;
    const url = getShareUrl();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Đại chiến bố đời K24',
          text: `Vào phòng ${room.code} solo Đại chiến bố đời K24 với tôi nào!`,
          url,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyLink();
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#071117]/88 backdrop-blur-sm">
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#0F2029]/96 border border-[#3E9E98]/50 p-4 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white uppercase leading-tight">
              Đấu Online · Mời Bạn Bè
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Tạo phòng lấy mã hoặc gửi link mời bạn solo ngay trên điện thoại và máy tính.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại màn hình chính"
            className="h-10 px-3 rounded-xl bg-[#172F3C] hover:bg-[#1F3F50] text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Quay lại</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-rose-950/90 border border-rose-500/60 px-4 py-3 text-xs sm:text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {!room && initialCode.length >= 4 && inviteStatus === 'found' && (
          <div className="mb-4 rounded-xl bg-emerald-950/80 border border-emerald-500/50 px-4 py-2.5 text-xs sm:text-sm text-emerald-200 flex items-center gap-2">
            <Users className="w-4 h-4 shrink-0" />
            <span>
              Bạn được mời vào phòng <strong className="font-mono-tabular text-white">{initialCode}</strong>! Nhập tên rồi bấm <strong>Vào Phòng</strong>.
            </span>
          </div>
        )}

        {!room && initialCode.length >= 4 && inviteStatus === 'missing' && (
          <div className="mb-4 rounded-xl bg-amber-950/80 border border-amber-500/50 px-4 py-2.5 text-xs sm:text-sm text-amber-200">
            Phòng <strong>{initialCode}</strong> không còn hoạt động hoặc đã đóng. Bạn có thể tạo phòng mới!
          </div>
        )}

        {room && room.status === 'waiting' ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#09161D] border border-[#3E9E98]/55 p-4 sm:p-5 text-center">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#67C7C0] mb-1">
                Mã Phòng Của Bạn
              </div>
              <div
                data-testid="room-code-display"
                className="font-mono-tabular text-4xl sm:text-5xl font-bold tracking-[0.22em] text-white select-all"
              >
                {room.code}
              </div>

              <div className="mt-3 px-2.5 py-2 rounded-lg bg-[#0E1E26] border border-slate-700/70 text-[11px] text-slate-300 font-mono-tabular break-all select-all">
                {getShareUrl()}
              </div>

              <div className="mt-4 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#3E9E98] hover:bg-[#318580] text-[#061419] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedType === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedType === 'code' ? 'Đã chép mã' : 'Chép mã'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#172F3C] hover:bg-[#214152] text-slate-100 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedType === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                  <span>{copiedType === 'link' ? 'Đã chép link' : 'Chép link mời'}</span>
                </button>
                {canShare && (
                  <button
                    type="button"
                    onClick={handleShareInvite}
                    className="col-span-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Gửi lời mời ngay</span>
                  </button>
                )}
              </div>

              {copiedType === 'fail' && (
                <p className="mt-2 text-xs text-amber-300">
                  Trình duyệt chặn chép tự động — hãy nhấn giữ mã phòng hoặc link ở trên để sao chép.
                </p>
              )}
            </div>

            <div className="flex items-center justify-center gap-2.5 py-2 text-xs sm:text-sm text-slate-200">
              <Loader2 className="w-5 h-5 animate-spin text-[#67C7C0] shrink-0" />
              <span>
                Đang chờ đủ người ({room.players.filter(Boolean).length}/{(room.teamSize ?? 1) * 2}) vào phòng{' '}
                <strong className="font-mono-tabular text-white">{room.code}</strong>...
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {room.players.map((p, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg px-3 py-2 text-xs font-bold border ${
                    idx % 2 === 0
                      ? 'bg-sky-950/50 border-sky-500/40 text-sky-200'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  }`}
                >
                  P{idx + 1} ({idx % 2 === 0 ? 'Xanh' : 'Đỏ'}):{' '}
                  <span className="text-white">{p ? p.name : 'Đang chờ...'}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5">
            <div>
              <label
                htmlFor="player-name-input"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
              >
                Tên hiển thị của bạn
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Nhập tên của bạn..."
                className="w-full h-12 rounded-xl bg-[#09161D] border border-slate-600/70 px-3.5 text-base text-white placeholder-slate-400 focus:outline-none focus:border-[#67C7C0]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => { setTeamSize(1); setCustomMode(false); }}
                className={`min-h-[42px] px-1 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                  !customMode && teamSize === 1
                    ? 'bg-[#3E9E98] border-teal-200 text-[#051419]'
                    : 'bg-[#09161D] border-slate-700 text-slate-300'
                }`}
              >
                Solo 1vs1
              </button>
              <button
                type="button"
                onClick={() => { setTeamSize(2); setCustomMode(false); }}
                className={`min-h-[42px] px-1 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                  !customMode && teamSize === 2
                    ? 'bg-amber-500 border-amber-200 text-[#1C1917]'
                    : 'bg-[#09161D] border-slate-700 text-slate-300'
                }`}
              >
                Đấu 2vs2
              </button>
              <button
                type="button"
                onClick={() => { setTeamSize(2); setCustomMode(true); }}
                className={`min-h-[42px] px-1 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                  customMode
                    ? 'bg-fuchsia-500 border-fuchsia-200 text-white'
                    : 'bg-[#09161D] border-slate-700 text-slate-300'
                }`}
              >
                Tự Do (Team)
              </button>
            </div>
            {customMode && (
              <p className="text-[11px] text-fuchsia-200/90 text-center -mt-2">
                Vào phòng tự chọn Team Xanh / Team Đỏ, không cần đủ đều 2 bên (1v2, 1v3, 2v2 hoặc test solo)!
              </p>
            )}

            <button
              type="button"
              disabled={connecting}
              onClick={() => onCreateRoom(playerName, teamSize, customMode)}
              className="w-full min-h-[52px] px-5 py-3 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-60 text-white font-bold text-base flex items-center justify-center gap-2.5 cursor-pointer shadow-lg shadow-rose-950/40"
            >
              {connecting ? <Loader2 className="w-5 h-5 animate-spin" /> : <PlusCircle className="w-5 h-5" />}
              <span>Tạo Phòng Mới & Lấy Link Mời</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-700" />
              <span className="mx-3 text-[11px] font-semibold uppercase text-slate-400">
                Hoặc vào phòng bằng mã
              </span>
              <div className="flex-grow border-t border-slate-700" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onJoinRoom(codeInput, playerName);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <label htmlFor="room-code-input" className="sr-only">
                Nhập mã phòng
              </label>
              <input
                id="room-code-input"
                type="text"
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                value={codeInput}
                onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
                placeholder="MÃ PHÒNG (VD: K24AB)"
                className="flex-1 h-12 rounded-xl bg-[#09161D] border border-slate-600/70 px-4 font-mono-tabular text-lg font-bold tracking-widest uppercase text-white placeholder-slate-500 focus:outline-none focus:border-[#67C7C0]"
              />
              <button
                type="submit"
                disabled={connecting}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#3E9E98] hover:bg-[#318580] disabled:opacity-60 text-[#051419] font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Vào Phòng</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
