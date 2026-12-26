import {
  ArrowLeft,
  ArrowLeftRight,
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
import { getSkinDef } from '../game/skins.ts';
import type { RoomSnapshot } from '../game/types.ts';
import { normalizeRoomCode } from '../shared/roomLogic.ts';
import { FighterPortraitCanvas } from './FighterPortraitCanvas.tsx';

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
  onMoveSeat?: (seat: number) => void;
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
  onMoveSeat,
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

  // Full-screen 5v5 / 1v1 clickable seat room
  if (room && room.status === 'waiting') {
    const isCustom = Boolean(room.customMode);
    const topSeats = isCustom ? [0, 1, 2, 3, 4] : [0];
    const bottomSeats = isCustom ? [5, 6, 7, 8, 9] : [1];
    const findOccupant = (seatIdx: number) =>
      room.players.find((p) => p && (p.seat ?? p.slot) === seatIdx) ?? null;

    const activePlayers = room.players.filter((p): p is NonNullable<typeof p> => p !== null);
    const totalInRoom = activePlayers.length;
    const totalConfirmed = activePlayers.filter((p) => p.ready).length;
    const blueCount = topSeats.filter((s) => findOccupant(s)).length;
    const redCount = bottomSeats.filter((s) => findOccupant(s)).length;
    const bothTeamsHavePlayers = blueCount > 0 && redCount > 0;
    const blueAllReady =
      blueCount > 0 &&
      topSeats.every((s) => {
        const occ = findOccupant(s);
        return !occ || occ.ready;
      });
    const redAllReady =
      redCount > 0 &&
      bottomSeats.every((s) => {
        const occ = findOccupant(s);
        return !occ || occ.ready;
      });
    const allReady = bothTeamsHavePlayers && activePlayers.every((p) => p.ready);
    const canStartFromLobby = isCustom
      ? allReady
      : bothTeamsHavePlayers && totalInRoom >= (room.teamSize ?? 1) * 2 && allReady;

    const readinessText = !bothTeamsHavePlayers
      ? 'Cần ít nhất 1 người ở mỗi bên (Team Xanh & Team Đỏ)!'
      : blueAllReady && !redAllReady
        ? 'Team Xanh đã sẵn sàng — Chờ bên kia xác nhận!'
        : redAllReady && !blueAllReady
          ? 'Team Đỏ đã sẵn sàng — Chờ bên kia xác nhận!'
          : !allReady
            ? 'Chờ bên kia xác nhận (tất cả người chơi phải bấm Xác Nhận).'
            : 'Cả 2 bên đã sẵn sàng!';

    const myPlayer = mySlot !== null ? room.players[mySlot] : null;
    const myReady = Boolean(myPlayer?.ready);

    const renderSeat = (seatIdx: number, team: 0 | 1) => {
      const occ = findOccupant(seatIdx);
      const isMe = occ !== null && occ.slot === mySlot;
      const isHost = occ !== null && occ.slot === (room.hostSlot ?? 0);
      const skinDef = occ ? getSkinDef(occ.fighterId, occ.skinId) : null;
      const borderClass = occ
        ? isMe
          ? 'border-[#F0C869] bg-[#16344B]'
          : team === 0
            ? 'border-sky-400/80 bg-[#10293E]'
            : 'border-rose-400/80 bg-[#2C1826]'
        : 'border-slate-500/45 bg-[#081523]/75 hover:border-[#F0C869]/80 hover:bg-[#10263A]/85';

      return (
        <div key={seatIdx} className="flex flex-col items-center gap-1 min-w-0">
          <button
            type="button"
            data-testid={`lobby-seat-${seatIdx}`}
            disabled={Boolean(occ && !isMe)}
            onClick={() => {
              if (!occ) {
                if (onMoveSeat) onMoveSeat(seatIdx);
                else onSetTeam?.(team);
              }
            }}
            aria-label={occ ? occ.name : `Chuyển vào ô ${seatIdx + 1}`}
            className={`relative w-14 h-14 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-md border-2 flex items-center justify-center overflow-hidden ${borderClass} ${!occ ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
          >
            {occ ? (
              <>
                <FighterPortraitCanvas
                  fighterId={occ.fighterId}
                  skinId={occ.skinId ?? 'default'}
                  width={88}
                  height={88}
                />
                {isHost && (
                  <span
                    title="Chủ phòng"
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 rotate-45 w-3.5 h-3.5 bg-amber-400 border border-[#071117]"
                  />
                )}
                {occ.ready && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center border border-[#071117]">
                    <Check className="w-2.5 h-2.5" />
                  </span>
                )}
                {skinDef && skinDef.id !== 'default' && (
                  <span
                    title={skinDef.name}
                    className="absolute top-1 left-1 w-2.5 h-2.5 rounded-full border border-white/80"
                    style={{ backgroundColor: skinDef.accentColor }}
                  />
                )}
              </>
            ) : (
              <>
                <span className="font-display text-3xl sm:text-4xl font-bold text-slate-400/55 select-none">?</span>
                <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-slate-900/90 border border-slate-400/60 text-slate-100 flex items-center justify-center">
                  <ArrowLeftRight className="w-3 h-3" />
                </span>
              </>
            )}
          </button>
          <span
            className={`text-[10px] sm:text-xs font-bold truncate max-w-[66px] sm:max-w-[96px] leading-tight ${
              isMe ? 'text-[#F6DC8C]' : occ ? 'text-slate-100' : 'text-transparent select-none'
            }`}
          >
            {occ ? occ.name : '-'}
          </span>
          {occ && skinDef && (
            <span className="text-[8.5px] sm:text-[9.5px] text-slate-300/80 truncate max-w-[68px] sm:max-w-[96px] leading-none">
              {skinDef.id === 'default' ? 'Mặc định' : skinDef.name}
            </span>
          )}
        </div>
      );
    };

    return (
      <div
        className="fixed inset-0 z-30 flex flex-col lg:flex-row overflow-hidden text-slate-100"
        style={{
          background:
            'radial-gradient(circle at 38% 42%, #244963 0%, #0E2235 54%, #071320 100%)',
        }}
      >
        {/* Left/Center Main Arena Room Stage */}
        <div className="flex-1 flex flex-col min-h-0 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="h-9 px-2.5 rounded-lg bg-[#0A1927]/85 hover:bg-[#143048] border border-slate-500/45 text-slate-100 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Thoát</span>
              </button>
              <div className="min-w-0">
                <div className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-wider text-[#F0E6D2] leading-none truncate">
                  {isCustom ? 'PHÒNG CHỜ TỰ DO 5V5' : 'PHÒNG SOLO 1V1'}
                </div>
                <div className="text-[10px] sm:text-xs text-sky-200/80 truncate mt-0.5">
                  Bấm vào bất kỳ ô trống (?) nào để chuyển chỗ / đổi team!
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyCode}
              className="h-9 px-3 rounded-lg bg-[#0A1927]/90 hover:bg-[#143048] border border-[#F0C869]/55 text-[#F6DC8C] font-mono-tabular text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>ID: {room.code}</span>
              {copiedType === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-2 rounded-lg bg-rose-950/90 border border-rose-400/60 px-3 py-1.5 text-xs text-rose-200 text-center">
              {error}
            </div>
          )}

          {/* Top Row (Team Xanh) — VS — Bottom Row (Team Đỏ) */}
          <div className="flex-1 flex flex-col items-center justify-center gap-3 sm:gap-6">
            <div className="flex flex-col items-center gap-1.5 w-full">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-sky-300">
                <span>Team Xanh ({blueCount}/{topSeats.length})</span>
                {blueAllReady && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-[9.5px]">
                    Sẵn sàng
                  </span>
                )}
              </div>
              <div className={`grid ${isCustom ? 'grid-cols-5 gap-2 sm:gap-4' : 'grid-cols-1'}`}>
                {topSeats.map((s) => renderSeat(s, 0))}
              </div>
            </div>

            <div className="font-display text-3xl sm:text-5xl font-black italic tracking-widest text-[#F6DC8C] leading-none select-none">
              VS
            </div>

            <div className="flex flex-col items-center gap-1.5 w-full">
              <div className={`grid ${isCustom ? 'grid-cols-5 gap-2 sm:gap-4' : 'grid-cols-1'}`}>
                {bottomSeats.map((s) => renderSeat(s, 1))}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-rose-300">
                <span>Team Đỏ ({redCount}/{bottomSeats.length})</span>
                {redAllReady && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-[9.5px]">
                    Sẵn sàng
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Room Meta Strip */}
          <div className="flex items-center justify-center gap-3 pt-2 text-[11px] font-bold text-slate-300">
            <span className="px-2.5 py-1 rounded bg-[#071320]/85 border border-slate-600/50">
              {totalInRoom}/{room.maxPlayers ?? (isCustom ? 10 : 2)} người
            </span>
            <span className="px-2.5 py-1 rounded bg-[#071320]/85 border border-slate-600/50 text-emerald-300">
              Xác nhận: {totalConfirmed}/{totalInRoom}
            </span>
          </div>
        </div>

        {/* Right Slim Invite & Start Sidebar */}
        <aside className="lg:w-64 shrink-0 bg-[#06121D]/92 border-t lg:border-t-0 lg:border-l border-slate-600/40 p-3 sm:p-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] flex flex-col justify-between gap-3">
          <div className="hidden lg:flex flex-col gap-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-300 border-b border-slate-700/70 pb-2">
              Mời bạn vào phòng
            </div>
            <div className="rounded-lg bg-[#0B1E2E] border border-slate-600/50 p-2.5 text-center">
              <div className="text-[10px] uppercase tracking-widest text-sky-300 font-bold">Mã phòng</div>
              <div className="font-mono-tabular text-2xl font-extrabold tracking-[0.2em] text-[#F6DC8C] mt-0.5 select-all">
                {room.code}
              </div>
              <div className="text-[10px] text-slate-400 font-mono-tabular break-all mt-1.5 select-all">
                {getShareUrl()}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[40px] px-3 rounded-lg bg-[#10283D] hover:bg-[#193B58] border border-slate-500/55 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedType === 'link' ? 'Đã chép link' : 'Chép link mời'}</span>
              </button>
              <button
                type="button"
                onClick={canShare ? handleShareInvite : handleCopyCode}
                className="min-h-[40px] px-3 rounded-lg bg-[#173A54] hover:bg-[#204F72] border border-sky-400/50 text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Mời bạn</span>
              </button>
            </div>

            {copiedType === 'fail' && (
              <p className="text-[10px] text-amber-300 text-center">
                Nhấn giữ mã phòng để sao chép thủ công.
              </p>
            )}

            <p
              data-testid="lobby-readiness-status"
              className={`text-[11px] font-bold text-center ${
                allReady ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {readinessText}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                data-testid="lobby-ready-btn"
                onClick={onToggleReady}
                className={`flex-1 min-h-[46px] px-3 rounded-lg font-extrabold text-sm uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer border-2 ${
                  myReady
                    ? 'bg-emerald-600 border-emerald-300 text-white'
                    : 'bg-[#2C6BA0] hover:bg-[#367EBC] border-[#93C5FD] text-white'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{myReady ? 'Đã Xác Nhận' : 'Xác Nhận'}</span>
              </button>
              {isCustom && mySlot === (room.hostSlot ?? 0) && onStartPickPhase && (
                <button
                  type="button"
                  data-testid="lobby-start-btn"
                  disabled={!canStartFromLobby}
                  onClick={onStartPickPhase}
                  title={!canStartFromLobby ? readinessText : 'Vào chọn tướng'}
                  className="min-h-[46px] px-3.5 rounded-lg bg-[#C8AA6E] hover:bg-[#D8BD85] disabled:opacity-40 disabled:cursor-not-allowed border-2 border-[#F6DC8C] text-[#071117] font-extrabold text-sm uppercase cursor-pointer shrink-0"
                >
                  Bắt đầu
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    );
  }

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
      </div>
    </div>
  );
}
