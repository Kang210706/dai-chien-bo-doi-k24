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
  defaultCustomMode?: boolean;
  room: RoomSnapshot | null;
  mySlot?: number | null;
  connecting: boolean;
  error: string | null;
  onCreateRoom: (playerName: string, teamSize: 1 | 2, customMode?: boolean) => void;
  onJoinRoom: (code: string, playerName: string) => void;
  onSetTeam?: (team: 0 | 1) => void;
  onToggleReady?: () => void;
  onStartPickPhase?: () => void;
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
  defaultCustomMode = false,
  room,
  mySlot = null,
  connecting,
  error,
  onCreateRoom,
  onJoinRoom,
  onSetTeam,
  onToggleReady,
  onStartPickPhase,
  onBack,
}: OnlineLobbyModalProps) {
  const [playerName, setPlayerName] = useState('Chiến thần K24');
  const [teamSize, setTeamSize] = useState<1 | 2>(1);
  const [customMode, setCustomMode] = useState(defaultCustomMode);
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
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#071117]/94">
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

            {/* Team Selection BEFORE Pick Phase! */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span className="font-extrabold uppercase tracking-wider text-amber-300">
                  Bước 1: Chọn Bên ({room.players.filter(Boolean).length}/{room.maxPlayers ?? (room.teamSize ?? 1) * 2})
                </span>
                <span className="text-[11px] text-slate-300">
                  Đã xác nhận {room.players.filter((p) => p?.ready).length}/{room.players.filter(Boolean).length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {([0, 1] as const).map((tm) => {
                  const maxPerTeam = room.customMode ? 5 : 1;
                  const members = room.players.filter((p) => p && (p.team ?? 0) === tm);
                  const myPlayer = mySlot !== null ? room.players[mySlot] : null;
                  const isMyTeam = myPlayer ? (myPlayer.team ?? 0) === tm : false;
                  return (
                    <div
                      key={tm}
                      className={`rounded-xl border p-2.5 flex flex-col gap-2 ${
                        tm === 0
                          ? 'bg-sky-950/50 border-sky-400/50'
                          : 'bg-rose-950/50 border-rose-400/50'
                      }`}
                    >
                      <div className={`text-xs font-extrabold uppercase flex items-center justify-between ${tm === 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                        <span>{tm === 0 ? 'Team Xanh' : 'Team Đỏ'}</span>
                        <span>{members.length}/{maxPerTeam}</span>
                      </div>
                      <div className="space-y-1 min-h-[38px]">
                        {members.length > 0 ? members.map((m) => (
                          <div key={m!.slot} className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-[#071117]/70 text-[11px] font-bold text-white">
                            <span className="truncate">{m!.name}{m!.slot === 0 ? ' ★' : ''}</span>
                            {m!.ready && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          </div>
                        )) : (
                          <div className="text-[11px] text-slate-400 italic py-1 text-center">Chưa có ai</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSetTeam?.(tm)}
                        className={`min-h-[36px] rounded-lg text-xs font-extrabold cursor-pointer border ${
                          isMyTeam
                            ? tm === 0
                              ? 'bg-sky-500 border-sky-200 text-[#051419]'
                              : 'bg-rose-500 border-rose-200 text-white'
                            : 'bg-[#09161D] border-slate-600 text-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {isMyTeam ? 'Đang ở bên này' : tm === 0 ? 'Chọn Team Xanh' : 'Chọn Team Đỏ'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleReady}
                  className={`flex-1 min-h-[46px] px-4 rounded-xl font-extrabold text-sm cursor-pointer flex items-center justify-center gap-2 ${
                    mySlot !== null && room.players[mySlot]?.ready
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {mySlot !== null && room.players[mySlot]?.ready
                      ? 'Đã xác nhận (Chờ đối thủ...)'
                      : 'Xác Nhận Vào Pick Tướng'}
                  </span>
                </button>
                {room.customMode && mySlot === 0 && onStartPickPhase && (
                  <button
                    type="button"
                    onClick={onStartPickPhase}
                    className="min-h-[46px] px-3.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-extrabold text-xs cursor-pointer shrink-0"
                  >
                    Pick Ngay
                  </button>
                )}
              </div>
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

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setTeamSize(1); setCustomMode(false); }}
                className={`min-h-[46px] px-2 rounded-xl font-extrabold text-xs sm:text-sm border cursor-pointer ${
                  !customMode
                    ? 'bg-[#3E9E98] border-teal-200 text-[#051419]'
                    : 'bg-[#09161D] border-slate-700 text-slate-300'
                }`}
              >
                Solo 1vs1 (2 người)
              </button>
              <button
                type="button"
                onClick={() => { setTeamSize(2); setCustomMode(true); }}
                className={`min-h-[46px] px-2 rounded-xl font-extrabold text-xs sm:text-sm border cursor-pointer ${
                  customMode
                    ? 'bg-fuchsia-600 border-fuchsia-200 text-white'
                    : 'bg-[#09161D] border-slate-700 text-slate-300'
                }`}
              >
                Phòng Tự Do (5vs5)
              </button>
            </div>
            {customMode && (
              <p className="text-[11px] text-fuchsia-200/90 text-center -mt-2">
                Tối đa 10 người (mỗi bên 5/5) — vào bao nhiêu chơi bấy nhiêu, tự bấm chọn Team Xanh / Team Đỏ!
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
