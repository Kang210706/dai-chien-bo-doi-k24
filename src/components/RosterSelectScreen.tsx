import { ArrowLeft, CheckCircle2, Lock, Play, Shuffle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ARENA_WIDTH, GROUND_Y, getStagePlatforms } from '../game/engine.ts';
import { FIGHTER_ROSTER, getFighterSpec } from '../game/roster.ts';
import type { AiDifficulty, FighterId, GameMode, RoomSnapshot, StageTheme } from '../game/types.ts';
import { FighterPortraitCanvas } from './FighterPortraitCanvas.tsx';

const ROLE_LABELS: Record<FighterId, string> = {
  chi_nho: 'Cận Chiến · Phá Đỡ',
  thu_nginh: 'Độc Tốc · Kiểm Soát',
  chanh_tho: 'Tốc Độ · Đột Kích',
  bo_khang: 'Chăn Bò · Vé Số',
  james_jesp: 'Khống Chế · Phá Giáp',
  bu_ngao: 'Đỡ Đòn · Húc Điên',
  dat_mit: 'Hồi Máu · Chăm Cháu',
  than_lan: 'Bom Nổ · Đặt Mìn',
  o_chan: 'Triệu Hồi · Truy Đuổi',
  lay: 'Phản Đòn · Bất Tử',
};

const MAPS: { id: StageTheme; label: string; swatch: string; bar: string }[] = [
  { id: 'sunset', label: 'Hoàng Hôn', swatch: 'from-orange-600 to-rose-800', bar: '#FBBF24' },
  { id: 'neon', label: 'Đêm Neon', swatch: 'from-indigo-900 to-fuchsia-800', bar: '#38BDF8' },
  { id: 'pasture', label: 'Đồng Cỏ', swatch: 'from-sky-500 to-emerald-700', bar: '#86EFAC' },
  { id: 'karaoke', label: 'Karaoke', swatch: 'from-fuchsia-800 to-amber-600', bar: '#F472B6' },
  { id: 'wc', label: 'WC Trường', swatch: 'from-cyan-700 to-teal-500', bar: '#E0F2FE' },
  { id: 'traffic', label: 'Kẹt Xe', swatch: 'from-slate-700 to-amber-700', bar: '#FDE047' },
];

interface RosterSelectScreenProps {
  mode: GameMode;
  p1Id: FighterId;
  p2Id: FighterId;
  p3Id?: FighterId;
  p4Id?: FighterId;
  activePickSlot: number;
  onChangePickSlot: (slot: number) => void;
  onSelectFighter: (id: FighterId) => void;
  onRandomize: () => void;
  onStartMatch: () => void;
  onBack: () => void;
  hpMultiplier: number;
  onChangeHpMultiplier: (mult: number) => void;
  stageTheme: StageTheme;
  onChangeStageTheme: (theme: StageTheme) => void;
  aiDifficulty: AiDifficulty;
  onChangeAiDifficulty: (diff: AiDifficulty) => void;
  onlineRoom: RoomSnapshot | null;
  onlineSlot: number | null;
  onToggleReady: () => void;
  onSetTeam?: (team: 0 | 1) => void;
  onStartCustomMatch?: () => void;
}

export function RosterSelectScreen({
  mode,
  p1Id,
  p2Id,
  activePickSlot,
  onChangePickSlot,
  onSelectFighter,
  onRandomize,
  onStartMatch,
  onBack,
  hpMultiplier,
  onChangeHpMultiplier,
  stageTheme,
  onChangeStageTheme,
  aiDifficulty,
  onChangeAiDifficulty,
  onlineRoom,
  onlineSlot,
  onToggleReady,
  onSetTeam,
  onStartCustomMatch,
}: RosterSelectScreenProps) {
  const isOnline = mode === 'online' && onlineRoom !== null;
  const isCustomOnline = isOnline && Boolean(onlineRoom.customMode);
  const canEditMap = !isOnline || onlineSlot === 0;

  const [p1Locked, setP1Locked] = useState(false);
  const [p2Locked, setP2Locked] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setP1Locked(false);
      setP2Locked(false);
    }
  }, [isOnline, mode]);

  const startRef = useRef(onStartMatch);
  startRef.current = onStartMatch;

  // Countdown ONLY runs in Online Pick Phase (after players confirm in the Team Selection Lobby)!
  const displayTimer = isOnline ? (onlineRoom.pickTimer ?? 30) : null;
  const isFinalCountdown = displayTimer !== null && displayTimer <= 5;

  const myPlayer = isOnline && onlineSlot !== null ? onlineRoom.players[onlineSlot] : null;
  const myTeamLive = myPlayer?.team ?? ((onlineSlot ?? 0) % 2 === 0 ? 0 : 1);
  const myLocked = isOnline
    ? Boolean(myPlayer?.ready)
    : activePickSlot === 1
      ? p2Locked
      : p1Locked;

  const focusedId: FighterId = isOnline
    ? (myPlayer?.fighterId ?? (myTeamLive === 0 ? p1Id : p2Id))
    : activePickSlot === 1
      ? p2Id
      : p1Id;
  const spec = getFighterSpec(focusedId);

  const handleLockToggle = () => {
    if (isOnline) {
      onToggleReady();
      return;
    }
    if (mode === 'ai') {
      // AI mode: lock in and jump straight into battle with pose entrance!
      startRef.current();
      return;
    }
    if (mode === 'local') {
      if (activePickSlot === 0) {
        const next = !p1Locked;
        setP1Locked(next);
        if (next && p2Locked) startRef.current();
        else if (next) onChangePickSlot(1);
      } else {
        const next = !p2Locked;
        setP2Locked(next);
        if (next && p1Locked) startRef.current();
        else if (next) onChangePickSlot(0);
      }
      return;
    }
    startRef.current();
  };

  // Build 5-slot columns matching the LoL Draft screen
  const blueEntries: { key: string; name: string; sub: string; fighterId: FighterId | null; locked: boolean; isMe: boolean }[] = [];
  const redEntries: { key: string; name: string; sub: string; fighterId: FighterId | null; locked: boolean; isMe: boolean }[] = [];

  if (isOnline) {
    const bPlayers = onlineRoom.players.filter((p) => p && (p.team ?? 0) === 0);
    const rPlayers = onlineRoom.players.filter((p) => p && (p.team ?? 0) === 1);
    const maxSlots = isCustomOnline ? 5 : 1;
    for (let i = 0; i < maxSlots; i++) {
      const bp = bPlayers[i] ?? null;
      blueEntries.push({
        key: `b-${i}`,
        name: bp ? bp.name : 'Trống',
        sub: bp ? (bp.slot === 0 ? 'Chủ phòng' : `P${bp.slot + 1}`) : 'Chờ người vào...',
        fighterId: bp ? bp.fighterId : null,
        locked: Boolean(bp?.ready),
        isMe: bp !== null && bp.slot === onlineSlot,
      });
      const rp = rPlayers[i] ?? null;
      redEntries.push({
        key: `r-${i}`,
        name: rp ? rp.name : 'Trống',
        sub: rp ? (rp.slot === 0 ? 'Chủ phòng' : `P${rp.slot + 1}`) : 'Chờ người vào...',
        fighterId: rp ? rp.fighterId : null,
        locked: Boolean(rp?.ready),
        isMe: rp !== null && rp.slot === onlineSlot,
      });
    }
  } else {
    blueEntries.push({
      key: 'b-0',
      name: 'P1 (Bạn)',
      sub: getFighterSpec(p1Id).name,
      fighterId: p1Id,
      locked: mode === 'ai' ? false : p1Locked,
      isMe: activePickSlot === 0,
    });
    redEntries.push({
      key: 'r-0',
      name: mode === 'ai' ? 'Máy (AI)' : 'Người chơi 2',
      sub: getFighterSpec(p2Id).name,
      fighterId: p2Id,
      locked: mode === 'ai' ? false : p2Locked,
      isMe: (mode === 'local' || mode === 'ai') && activePickSlot === 1,
    });
  }

  const totalOnline = isOnline ? onlineRoom.players.filter(Boolean).length : 2;
  const bothOnlineTeamsFilled =
    !isOnline ||
    (onlineRoom.players.some((p) => p && (p.team ?? 0) === 0) &&
      onlineRoom.players.some((p) => p && (p.team ?? 0) === 1));
  const lockedOnline = isOnline ? onlineRoom.players.filter((p) => p?.ready).length : Number(p1Locked) + Number(mode === 'ai' || p2Locked);
  const statusSubtitle = isFinalCountdown
    ? 'Khóa tướng hoàn tất! Chuẩn bị chuyển cảnh vào đấu...'
    : isOnline
      ? `Phòng ${onlineRoom.code} · Đã khóa ${lockedOnline}/${totalOnline}${!canEditMap ? ' · Chủ phòng chọn map' : ''}`
      : mode === 'local'
        ? activePickSlot === 0 ? 'P1 đang chọn tướng...' : 'P2 đang chọn tướng...'
        : activePickSlot === 1 ? 'Đang chọn tướng cho Máy (AI) — bấm Team Xanh để đổi lại!' : 'Đang chọn tướng cho P1 — bấm Máy (AI) để đổi tướng AI!';

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col overflow-hidden text-slate-100"
      style={{
        background: 'radial-gradient(circle at 50% 34%, #0d3340 0%, #061820 55%, #030c12 100%)',
      }}
    >
      {/* Top Hextech Pick Phase Banner + Giant Countdown Numeral */}
      <header className="shrink-0 border-b border-[#C8AA6E]/35 bg-[#041016]/90 px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <div className="w-full max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="h-9 px-2.5 rounded-lg bg-[#0D222C] hover:bg-[#153544] border border-[#3E9E98]/40 text-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
            <div className="hidden sm:block text-[11px] font-bold uppercase tracking-widest text-[#C8AA6E] truncate">
              {isCustomOnline ? 'PHÒNG TỰ DO 5V5' : isOnline ? 'SOLO ONLINE 1V1' : mode === 'local' ? '2 NGƯỜI / 1 MÁY' : 'ĐẤU VỚI MÁY (AI)'}
            </div>
          </div>

          <div className="text-center min-w-0 flex-1">
            <div className={`font-display text-lg sm:text-2xl font-extrabold uppercase tracking-wider leading-none ${isFinalCountdown ? 'text-amber-300' : 'text-[#F0E6D2]'}`}>
              {isFinalCountdown ? 'SẴN SÀNG XUẤT TRẬN!' : 'CHỌN TƯỚNG & MAP ĐẤU'}
            </div>
            <div className="text-[10px] sm:text-xs text-[#79C7C2] truncate mt-0.5">{statusSubtitle}</div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {displayTimer !== null && (
              <div
                data-testid="pick-timer"
                className={`font-display text-4xl sm:text-5xl font-black italic leading-none tabular-nums min-w-[46px] text-center ${
                  isFinalCountdown ? 'text-rose-400' : 'text-amber-400'
                }`}
              >
                {displayTimer}
              </div>
            )}
            {!isOnline && (
              <button
                type="button"
                onClick={onRandomize}
                aria-label="Chọn ngẫu nhiên"
                className="h-9 w-9 rounded-lg bg-[#0D222C] hover:bg-[#153544] border border-[#C8AA6E]/40 text-amber-300 flex items-center justify-center cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main LoL-Style 3-Column Draft Area */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 pt-3 pb-28 lg:pb-5 grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)_248px] gap-3 sm:gap-4 items-start">
          {/* LEFT COLUMN: Team Xanh (up to 5 slots!) */}
          <aside className="order-2 lg:order-1 space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                Team Xanh ({blueEntries.filter((e) => e.fighterId).length}/{isCustomOnline ? 5 : 1})
              </span>
              {isCustomOnline && (
                <button
                  type="button"
                  onClick={() => onSetTeam?.(0)}
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                    myTeamLive === 0
                      ? 'bg-sky-600 border-sky-200 text-white'
                      : 'bg-[#091A22] border-sky-500/40 text-sky-300'
                  }`}
                >
                  {myTeamLive === 0 ? 'Đang ở đây' : 'Vào Xanh'}
                </button>
              )}
              {(mode === 'local' || mode === 'ai') && (
                <button
                  type="button"
                  onClick={() => onChangePickSlot(0)}
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                    activePickSlot === 0 ? 'bg-sky-600 border-sky-200 text-white' : 'bg-[#091A22] border-slate-700 text-slate-300'
                  }`}
                >
                  Chọn P1
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
              {blueEntries.map((entry) => (
                <div
                  key={entry.key}
                  onClick={!isOnline ? () => onChangePickSlot(0) : undefined}
                  role={!isOnline ? 'button' : undefined}
                  tabIndex={!isOnline ? 0 : undefined}
                  onKeyDown={!isOnline ? (e) => { if (e.key === 'Enter' || e.key === ' ') onChangePickSlot(0); } : undefined}
                  className={`flex items-center gap-2 p-1.5 rounded-xl border ${
                    !isOnline ? 'cursor-pointer hover:border-[#C8AA6E]/80' : ''
                  } ${
                    entry.isMe
                      ? 'bg-sky-900/55 border-[#C8AA6E]'
                      : 'bg-[#061820]/85 border-sky-500/25'
                  }`}
                >
                  <div className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-sky-400/80 bg-[#041016] shrink-0">
                    {entry.fighterId ? (
                      <FighterPortraitCanvas fighterId={entry.fighterId} width={64} height={64} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-bold">?</div>
                    )}
                    {entry.locked && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 text-[#071117] flex items-center justify-center border border-[#071117]">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs font-extrabold truncate ${entry.fighterId ? 'text-[#F0E6D2]' : 'text-slate-500'}`}>
                      {entry.name}
                    </div>
                    <div className="text-[10px] text-sky-300/85 truncate">{entry.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* CENTER: Iconic Gold-Rimmed Circular Hero Spotlight + Lock In + 10-Fighter Grid */}
          <section className="order-1 lg:order-2 flex flex-col items-center gap-3">
            {/* Hero Name above ring */}
            <div className="text-center">
              <div className="font-display text-3xl sm:text-4xl font-extrabold italic uppercase tracking-wide text-[#F0E6D2] leading-none">
                {spec.name}
              </div>
              <span
                className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-[#071117]"
                style={{ backgroundColor: spec.accentColor }}
              >
                {ROLE_LABELS[spec.id]}
              </span>
            </div>

            {/* Giant Circular Gold-Rimmed Spotlight Ring (ONLY animated canvas on the screen!) */}
            <div className="relative p-1.5 rounded-full border-[3px] border-[#C8AA6E] bg-[#041016]">
              <div
                className="w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden border-2 bg-[#071A24]"
                style={{ borderColor: spec.accentColor }}
              >
                <FighterPortraitCanvas fighterId={spec.id} width={160} height={160} animated />
              </div>
              {myLocked && (
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-emerald-500 border border-emerald-200 text-[#052e16] text-[10px] font-extrabold uppercase whitespace-nowrap flex items-center gap-1">
                  <Lock className="w-3 h-3" /> Đã khóa
                </div>
              )}
            </div>

            {/* Compact 4-Skill Badges (no verbose prose / no height or gender) */}
            <div className="grid grid-cols-4 gap-1.5 w-full max-w-md">
              {[
                { key: 'J', label: spec.normalAttackName, cls: 'border-slate-600 text-slate-200' },
                { key: 'K', label: spec.skill1.shortName, cls: 'border-amber-500/60 text-amber-200' },
                { key: 'L', label: spec.skill2.shortName, cls: 'border-teal-500/60 text-teal-200' },
                { key: 'U', label: spec.ultimate.shortName, cls: 'border-rose-500/70 text-rose-200' },
              ].map((sk) => (
                <div key={sk.key} className={`rounded-lg bg-[#05161E] border px-1.5 py-1 text-center ${sk.cls}`}>
                  <div className="text-[9px] font-mono-tabular font-bold opacity-80">[{sk.key}]</div>
                  <div className="text-[10px] font-extrabold truncate">{sk.label}</div>
                </div>
              ))}
            </div>

            {/* Desktop Lock-In / Host Force-Start Buttons */}
            <div className="hidden lg:flex items-center gap-2 w-full max-w-sm">
              <button
                type="button"
                data-start="true"
                onClick={handleLockToggle}
                className={`flex-1 min-h-[46px] px-5 py-2.5 rounded-xl font-extrabold text-base uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer border-2 ${
                  myLocked
                    ? 'bg-emerald-600 border-emerald-300 text-white'
                    : 'bg-[#C8AA6E] hover:bg-[#D8BD85] border-[#F0E6D2] text-[#071117]'
                }`}
              >
                {myLocked ? <CheckCircle2 className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                <span>{myLocked ? 'Đã Khóa Tướng' : 'Khóa Tướng!'}</span>
              </button>
              {isCustomOnline && onlineSlot === 0 && onStartCustomMatch && (
                <button
                  type="button"
                  disabled={!bothOnlineTeamsFilled}
                  onClick={onStartCustomMatch}
                  className="min-h-[46px] px-4 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-40 disabled:cursor-not-allowed border-2 border-fuchsia-300 text-white font-extrabold text-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Chơi Luôn</span>
                </button>
              )}
            </div>

            {/* Clean 10-Champion Pick Grid (static dpr=1 portraits!) */}
            <div className="w-full max-w-lg rounded-xl bg-[#041016]/80 border border-[#C8AA6E]/30 p-2">
              <div className="grid grid-cols-5 gap-1.5">
                {FIGHTER_ROSTER.map((f) => {
                  const selected = focusedId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFighter(f.id)}
                      className={`group p-1 rounded-lg border flex flex-col items-center gap-0.5 cursor-pointer ${
                        selected
                          ? 'bg-[#C8AA6E]/20 border-[#C8AA6E]'
                          : 'bg-[#081A22] border-slate-700/80 hover:border-[#3E9E98]'
                      }`}
                    >
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border border-slate-600 bg-[#041016]">
                        <FighterPortraitCanvas fighterId={f.id} width={64} height={64} />
                      </div>
                      <span className="text-[9.5px] sm:text-[10.5px] font-bold text-slate-200 truncate max-w-full leading-tight">
                        {f.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RIGHT COLUMN: Team Đỏ (up to 5 slots!) + Minimap Map Picker (Host Only!) */}
          <aside className="order-3 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                {isCustomOnline ? (
                  <button
                    type="button"
                    onClick={() => onSetTeam?.(1)}
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                      myTeamLive === 1
                        ? 'bg-rose-600 border-rose-200 text-white'
                        : 'bg-[#091A22] border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {myTeamLive === 1 ? 'Đang ở đây' : 'Vào Đỏ'}
                  </button>
                ) : mode === 'local' || mode === 'ai' ? (
                  <button
                    type="button"
                    onClick={() => onChangePickSlot(1)}
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer ${
                      activePickSlot === 1 ? 'bg-rose-600 border-rose-200 text-white' : 'bg-[#091A22] border-slate-700 text-slate-300'
                    }`}
                  >
                    {mode === 'ai' ? 'Chọn AI' : 'Chọn P2'}
                  </button>
                ) : <span />}
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
                  Team Đỏ ({redEntries.filter((e) => e.fighterId).length}/{isCustomOnline ? 5 : 1})
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
                {redEntries.map((entry) => (
                  <div
                    key={entry.key}
                    onClick={!isOnline ? () => onChangePickSlot(1) : undefined}
                    role={!isOnline ? 'button' : undefined}
                    tabIndex={!isOnline ? 0 : undefined}
                    onKeyDown={!isOnline ? (e) => { if (e.key === 'Enter' || e.key === ' ') onChangePickSlot(1); } : undefined}
                    className={`flex items-center flex-row-reverse text-right gap-2 p-1.5 rounded-xl border ${
                      !isOnline ? 'cursor-pointer hover:border-[#C8AA6E]/80' : ''
                    } ${
                      entry.isMe
                        ? 'bg-rose-900/55 border-[#C8AA6E]'
                        : 'bg-[#061820]/85 border-rose-500/25'
                    }`}
                  >
                    <div className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-rose-400/80 bg-[#041016] shrink-0 scale-x-[-1]">
                      {entry.fighterId ? (
                        <FighterPortraitCanvas fighterId={entry.fighterId} width={64} height={64} />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-bold scale-x-[-1]">?</div>
                      )}
                      {entry.locked && (
                        <span className="absolute -bottom-0.5 -left-0.5 w-4 h-4 rounded-full bg-amber-400 text-[#071117] flex items-center justify-center border border-[#071117]">
                          <Lock className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-extrabold truncate ${entry.fighterId ? 'text-[#F0E6D2]' : 'text-slate-500'}`}>
                        {entry.name}
                      </div>
                      <div className="text-[10px] text-rose-300/85 truncate">{entry.sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* LoL-Style Minimap Map Picker (Host Only in Online!) */}
            <div className="rounded-xl bg-[#041016]/90 border border-[#C8AA6E]/35 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#C8AA6E]">
                  Bản Đồ (6 Địa Hình)
                </span>
                {!canEditMap && (
                  <span className="text-[9px] text-amber-300 font-bold flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" /> Chủ phòng
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-2 gap-1.5">
                {MAPS.map((m) => {
                  const plats = getStagePlatforms(m.id);
                  const selected = stageTheme === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!canEditMap}
                      onClick={() => onChangeStageTheme(m.id)}
                      className={`p-1 rounded-lg border flex flex-col items-center gap-0.5 ${
                        selected
                          ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                          : 'bg-[#081A22] border-slate-700 text-slate-300'
                      } ${canEditMap ? 'cursor-pointer hover:border-amber-200' : 'opacity-70 cursor-not-allowed'}`}
                    >
                      <div className={`w-full h-6 rounded bg-gradient-to-b ${m.swatch} overflow-hidden`}>
                        <svg viewBox="0 0 100 32" className="w-full h-full block" aria-hidden="true">
                          <rect x="0" y="29" width="100" height="3" fill="rgba(7,17,23,0.75)" />
                          {plats.map((p, idx) => (
                            <rect
                              key={idx}
                              x={(p.x / ARENA_WIDTH) * 100}
                              y={(p.y / GROUND_Y) * 29}
                              width={(p.w / ARENA_WIDTH) * 100}
                              height="2.8"
                              rx="1"
                              fill={m.bar}
                            />
                          ))}
                        </svg>
                      </div>
                      <span className="text-[9.5px] font-bold truncate max-w-full leading-tight">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Compact HP tankiness & AI Difficulty */}
              <div className="pt-1 border-t border-slate-700/70 space-y-1.5">
                <div className="grid grid-cols-5 gap-1">
                  {[1, 1.5, 2, 3, 5].map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={!canEditMap}
                      onClick={() => onChangeHpMultiplier(v)}
                      className={`h-6 rounded text-[9.5px] font-extrabold border ${
                        hpMultiplier === v
                          ? 'bg-emerald-500 border-emerald-200 text-[#052e16]'
                          : 'bg-[#081A22] border-slate-700 text-slate-300'
                      } ${canEditMap ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'}`}
                    >
                      x{v}
                    </button>
                  ))}
                </div>
                {mode === 'ai' && (
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { id: 'easy', label: 'Dễ' },
                      { id: 'normal', label: 'Vừa' },
                      { id: 'hard', label: 'Ác Quỷ' },
                    ] as const).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onChangeAiDifficulty(d.id)}
                        className={`h-6 rounded text-[9.5px] font-extrabold border cursor-pointer ${
                          aiDifficulty === d.id
                            ? 'bg-rose-600 border-rose-200 text-white'
                            : 'bg-[#081A22] border-slate-700 text-slate-300'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Sticky Mobile Bottom Lock-In Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#041016]/98 border-t border-[#C8AA6E]/40 px-3.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-2">
          <button
            type="button"
            data-start="true"
            onClick={handleLockToggle}
            className={`flex-1 min-h-[46px] px-4 rounded-xl font-extrabold text-sm uppercase flex items-center justify-center gap-2 cursor-pointer border-2 ${
              myLocked
                ? 'bg-emerald-600 border-emerald-300 text-white'
                : 'bg-[#C8AA6E] border-[#F0E6D2] text-[#071117]'
            }`}
          >
            {myLocked ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>
              {myLocked
                ? displayTimer !== null ? `Đã khóa (${displayTimer}s)` : 'Đã khóa'
                : displayTimer !== null ? `Khóa Tướng (${displayTimer}s)` : mode === 'ai' ? 'Khóa & Vào Trận!' : 'Khóa Tướng!'}
            </span>
          </button>
          {isCustomOnline && onlineSlot === 0 && onStartCustomMatch && (
            <button
              type="button"
              disabled={!bothOnlineTeamsFilled}
              onClick={onStartCustomMatch}
              className="min-h-[46px] px-4 rounded-xl bg-fuchsia-600 disabled:opacity-40 disabled:cursor-not-allowed border-2 border-fuchsia-300 text-white font-extrabold text-xs flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Chơi</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
