import { ArrowLeft, CheckCircle2, Play, Shuffle } from 'lucide-react';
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
  p3Id = 'thu_nginh',
  p4Id = 'james_jesp',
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
  const isOnline = mode === 'online';
  const is2v2Local = mode === '2v2';
  const effectiveSlot = isOnline && onlineSlot !== null ? (onlineSlot % 2 === 0 ? 0 : 1) : activePickSlot;
  const focusedId = effectiveSlot === 0 ? p1Id : effectiveSlot === 1 ? p2Id : effectiveSlot === 2 ? p3Id : p4Id;
  const spec = getFighterSpec(focusedId);

  const p1Spec = getFighterSpec(p1Id);
  const p2Spec = getFighterSpec(p2Id);
  const p3Spec = getFighterSpec(p3Id);
  const p4Spec = getFighterSpec(p4Id);

  const myPlayer = isOnline && onlineRoom && onlineSlot !== null ? onlineRoom.players[onlineSlot] : null;
  const myTeamLive = myPlayer?.team ?? ((onlineSlot ?? 0) % 2 === 0 ? 0 : 1);
  const myReady = Boolean(myPlayer?.ready);
  const readyCount = isOnline && onlineRoom ? onlineRoom.players.filter((p) => p?.ready).length : 0;
  const totalCount =
    isOnline && onlineRoom
      ? onlineRoom.customMode
        ? onlineRoom.players.filter(Boolean).length
        : (onlineRoom.teamSize ?? 1) * 2
      : 2;
  const oppReady = readyCount >= totalCount && totalCount > 0;

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#081319]/98 overflow-hidden">
      {/* Scrollable main content */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))] pb-28 lg:pb-6 flex flex-col gap-4">
          {/* Top bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-700/70 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="h-10 px-3 rounded-xl bg-[#142732] hover:bg-[#1E3949] text-slate-100 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Quay lại</span>
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white leading-none truncate">
                  Chọn Tướng · Đại chiến bố đời K24
                </h1>
                <p className="text-[11px] sm:text-sm text-slate-300 mt-0.5 truncate">
                  {isOnline && onlineRoom
                    ? onlineRoom.customMode
                      ? `Phòng Tự Do 5v5: ${onlineRoom.code} · ${onlineRoom.players.filter(Boolean).length}/${onlineRoom.maxPlayers ?? 10} người · Team ${myTeamLive === 0 ? 'Xanh' : 'Đỏ'}`
                      : `Phòng 1v1: ${onlineRoom.code} · Bạn là P${(onlineSlot ?? 0) + 1} (Team ${myTeamLive === 0 ? 'Xanh' : 'Đỏ'})`
                    : mode === '2v2'
                      ? 'Chế độ 2vs2 · Bạn + Đồng Đội AI vs 2 Máy!'
                      : mode === 'local'
                        ? '2 Người / 1 Máy · Chọn nhân vật cho P1 và P2'
                        : 'Đấu Với Máy (AI) · Chọn chiến thần của bạn'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {!isOnline && (
                <div className="flex items-center flex-wrap p-1 rounded-xl bg-[#0D1B23] border border-slate-700 flex-1 sm:flex-none gap-0.5">
                  <button
                    type="button"
                    onClick={() => onChangePickSlot(0)}
                    className={`flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      activePickSlot === 0 ? 'bg-[#0284C7] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    P1: {p1Spec.name}
                  </button>
                  {is2v2Local && (
                    <button
                      type="button"
                      onClick={() => onChangePickSlot(2)}
                      className={`flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                        activePickSlot === 2 ? 'bg-sky-500 text-white' : 'text-sky-300 hover:text-white'
                      }`}
                    >
                      Đồng đội: {p3Spec.name}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onChangePickSlot(1)}
                    className={`flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      activePickSlot === 1 ? 'bg-[#E11D48] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode === 'ai' ? 'Máy' : is2v2Local ? 'Địch 1' : 'P2'}: {p2Spec.name}
                  </button>
                  {is2v2Local && (
                    <button
                      type="button"
                      onClick={() => onChangePickSlot(3)}
                      className={`flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                        activePickSlot === 3 ? 'bg-rose-500 text-white' : 'text-rose-300 hover:text-white'
                      }`}
                    >
                      Địch 2: {p4Spec.name}
                    </button>
                  )}
                </div>
              )}

              {!isOnline && (
                <button
                  type="button"
                  onClick={onRandomize}
                  aria-label="Chọn ngẫu nhiên nhân vật"
                  className="h-10 px-3 rounded-xl bg-[#142732] hover:bg-[#1E3949] text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <Shuffle className="w-4 h-4" />
                  <span className="hidden sm:inline">Ngẫu nhiên</span>
                </button>
              )}
            </div>
          </div>

          {/* Main 2-column selection area */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            {/* Left: 10 Fighters Grid (clean cards without height/gender) */}
            <div className="lg:col-span-7">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5">
                {FIGHTER_ROSTER.map((fighter) => {
                  const isP1 = p1Id === fighter.id;
                  const isP2 = p2Id === fighter.id;
                  const isFocused = focusedId === fighter.id;

                  return (
                    <button
                      key={fighter.id}
                      type="button"
                      onClick={() => onSelectFighter(fighter.id)}
                      aria-pressed={isFocused}
                      className={`group relative rounded-xl p-2 text-left transition-all cursor-pointer border-2 active:scale-[0.97] ${
                        isFocused
                          ? 'bg-[#17303D] border-[#67C7C0] shadow-lg shadow-teal-950/50'
                          : 'bg-[#0E1E26] border-slate-700/70 hover:border-slate-500'
                      }`}
                    >
                      <div className="w-full aspect-square rounded-lg overflow-hidden bg-[#09141A] mb-1.5 relative">
                        <FighterPortraitCanvas fighterId={fighter.id} width={140} height={140} />
                        {(isP1 || isP2) && (
                          <div className="absolute top-1 left-1 flex items-center gap-1">
                            {isP1 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#0284C7] text-[10px] font-extrabold text-white shadow">
                                P1
                              </span>
                            )}
                            {isP2 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#E11D48] text-[10px] font-extrabold text-white shadow">
                                {mode === 'ai' ? 'AI' : 'P2'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="font-display text-lg font-bold text-white leading-tight truncate">
                        {fighter.name}
                      </div>
                      <div
                        className="h-1 w-8 rounded-full mt-1"
                        style={{ backgroundColor: fighter.accentColor }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Dramatic Arcade VS Duel Showcase & Skill Breakdown */}
            <div className="lg:col-span-5 rounded-2xl bg-[#0E1E26] border border-[#3E9E98]/45 p-4 sm:p-5 flex flex-col gap-3.5 shadow-xl">
              {/* Live VS Face-Off Banner (both fighters animated & facing each other!) */}
              <div className="relative rounded-xl bg-gradient-to-r from-sky-950/90 via-[#0B161B] to-rose-950/90 border border-slate-700/80 p-2 flex items-center justify-between overflow-hidden">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-12 h-12 rounded-lg overflow-hidden border-2 border-sky-400 bg-[#09141A] shrink-0">
                    <FighterPortraitCanvas fighterId={p1Id} width={80} height={80} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-sky-300">P1</div>
                    <div className="font-display text-lg font-extrabold text-white truncate leading-none">{p1Spec.name}</div>
                  </div>
                </div>
                <div className="font-display text-2xl font-black italic text-amber-400 px-2 shrink-0">VS</div>
                <div className="flex items-center gap-2 min-w-0 flex-row-reverse text-right">
                  <div className="w-12 h-12 rounded-lg overflow-hidden border-2 border-rose-400 bg-[#09141A] shrink-0 scale-x-[-1]">
                    <FighterPortraitCanvas fighterId={p2Id} width={80} height={80} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-rose-300">{mode === 'ai' ? 'AI' : 'P2'}</div>
                    <div className="font-display text-lg font-extrabold text-white truncate leading-none">{p2Spec.name}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div
                  className="w-24 h-24 sm:w-32 sm:h-32 rounded-xl overflow-hidden border-2 bg-[#09141A] shrink-0 shadow-lg"
                  style={{ borderColor: spec.accentColor }}
                >
                  <FighterPortraitCanvas fighterId={spec.id} width={160} height={160} animated />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-[#071117]"
                      style={{ backgroundColor: spec.accentColor }}
                    >
                      {ROLE_LABELS[spec.id]}
                    </span>
                  </div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#67C7C0]">
                    {spec.nickname}
                  </div>
                  <h2 className="font-display text-3xl font-extrabold text-white leading-tight">
                    {spec.name}
                  </h2>
                  <div className="mt-1.5 space-y-1 max-w-[230px]">
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="w-10 text-emerald-300">MÁU</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${Math.min(100, ((spec.maxHp - 85) / 40) * 100)}%` }} />
                      </div>
                      <span className="w-7 text-right font-mono-tabular text-slate-300">{spec.maxHp}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="w-10 text-sky-300">TỐC</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-sky-400 rounded-full" style={{ width: `${Math.min(100, ((spec.moveSpeed - 280) / 150) * 100)}%` }} />
                      </div>
                      <span className="w-7 text-right font-mono-tabular text-slate-300">{spec.moveSpeed}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold">
                      <span className="w-10 text-amber-300">CÔNG</span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${Math.min(100, (spec.attackDamage / 11) * 100)}%` }} />
                      </div>
                      <span className="w-7 text-right font-mono-tabular text-slate-300">{spec.attackDamage}+</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{spec.tagline}</p>
                </div>
              </div>

              {/* Skill list */}
              <div className="space-y-2 border-t border-slate-700/70 pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Bộ Chiêu Thức Độc Quyền
                </div>

                <div className="rounded-xl bg-[#09161D] p-2.5 border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">[J] Combo 3 Đòn · {spec.normalAttackName}</span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">ST {spec.attackDamage}+</span>
                  </div>
                </div>

                <div className="rounded-xl bg-[#09161D] p-2.5 border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300">[K] Chiêu 1 · {spec.skill1.name}</span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">{spec.skill1.cooldown}s</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{spec.skill1.description}</p>
                </div>

                <div className="rounded-xl bg-[#09161D] p-2.5 border border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-300">[L] Chiêu 2 · {spec.skill2.name}</span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">{spec.skill2.cooldown}s</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{spec.skill2.description}</p>
                </div>

                <div className="rounded-xl bg-[#1A1018] p-2.5 border border-rose-500/45">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-rose-300">[U] Tuyệt Kỹ · {spec.ultimate.name}</span>
                    <span className="text-[11px] font-mono-tabular text-rose-300">100% Nộ</span>
                  </div>
                  <p className="text-xs text-slate-200 mt-1">{spec.ultimate.description}</p>
                </div>
              </div>

              {/* HP, Stage Map & AI Difficulty Selectors */}
              <div className="border-t border-slate-700/70 pt-3 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1">
                    <span>Độ Trâu Bò (Thanh Máu)</span>
                    <span className="font-mono-tabular text-white">x{hpMultiplier} HP</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[{ v: 1, label: 'x1' }, { v: 1.5, label: 'x1.5' }, { v: 2, label: 'x2' }, { v: 3, label: 'x3' }, { v: 5, label: 'x5' }].map((opt) => (
                      <button
                        key={opt.v}
                        type="button"
                        onClick={() => onChangeHpMultiplier(opt.v)}
                        className={`min-h-[32px] rounded-lg text-xs font-extrabold transition-all cursor-pointer border ${
                          hpMultiplier === opt.v
                            ? 'bg-emerald-500 border-emerald-200 text-[#052e16]'
                            : 'bg-[#09161D] border-slate-700 text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                    Chọn Map Đấu (6 Địa Hình Riêng)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'sunset', label: 'Hoàng Hôn', swatch: 'from-orange-500 to-rose-700', bar: '#FBBF24' },
                      { id: 'neon', label: 'Đêm Neon', swatch: 'from-indigo-900 to-fuchsia-700', bar: '#38BDF8' },
                      { id: 'pasture', label: 'Đồng Cỏ', swatch: 'from-sky-400 to-emerald-600', bar: '#86EFAC' },
                      { id: 'karaoke', label: 'Karaoke', swatch: 'from-fuchsia-700 to-amber-500', bar: '#F472B6' },
                      { id: 'wc', label: 'WC Trường', swatch: 'from-cyan-700 to-teal-400', bar: '#E0F2FE' },
                      { id: 'traffic', label: 'Kẹt Xe', swatch: 'from-slate-700 to-amber-600', bar: '#FDE047' },
                    ] as const).map((m) => {
                      const plats = getStagePlatforms(m.id);
                      const selected = stageTheme === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeStageTheme(m.id)}
                          className={`p-1.5 rounded-lg text-[10.5px] font-extrabold cursor-pointer border flex flex-col items-center gap-1 transition-colors ${
                            selected
                              ? 'bg-amber-400/20 border-amber-300 text-amber-200 ring-1 ring-amber-300/60'
                              : 'bg-[#09161D] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className={`w-full h-7 rounded bg-gradient-to-b ${m.swatch} relative overflow-hidden`}>
                            <svg viewBox="0 0 100 32" className="w-full h-full block" aria-hidden="true">
                              <rect x="0" y="29" width="100" height="3" fill="rgba(7,17,23,0.75)" />
                              {plats.map((p, idx) => (
                                <rect
                                  key={idx}
                                  x={(p.x / ARENA_WIDTH) * 100}
                                  y={(p.y / GROUND_Y) * 29}
                                  width={(p.w / ARENA_WIDTH) * 100}
                                  height="2.6"
                                  rx="1"
                                  fill={m.bar}
                                />
                              ))}
                            </svg>
                          </div>
                          <span className="truncate max-w-full leading-none">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(mode === 'ai' || mode === '2v2') && (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300 mb-1">
                      Độ Khó Máy (AI)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'easy', label: 'Dễ' },
                        { id: 'normal', label: 'Vừa' },
                        { id: 'hard', label: 'Ác Quỷ' },
                      ] as const).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onChangeAiDifficulty(d.id)}
                          className={`min-h-[32px] rounded-lg text-xs font-extrabold cursor-pointer border ${
                            aiDifficulty === d.id
                              ? 'bg-[#E11D48] border-rose-200 text-white'
                              : 'bg-[#09161D] border-slate-700 text-slate-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop CTA inside panel */}
              <div className="hidden lg:flex border-t border-slate-700/70 pt-3 flex-col gap-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                  <span>
                    P1: <strong className="text-sky-300">{p1Spec.name}</strong>
                    {isOnline && onlineRoom?.players[0]?.ready ? ' (Sẵn sàng)' : ''}
                  </span>
                  <span className="text-slate-500 font-display text-base">VS</span>
                  <span>
                    {mode === 'ai' ? 'AI' : 'P2'}: <strong className="text-rose-300">{p2Spec.name}</strong>
                    {isOnline && onlineRoom?.players[1]?.ready ? ' (Sẵn sàng)' : ''}
                  </span>
                </div>

                {isOnline && onlineRoom?.customMode && (
                  <div className="rounded-xl bg-[#09161D] border border-fuchsia-400/50 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-fuchsia-300 uppercase">Phòng Tự Do 5v5 · Mã {onlineRoom.code}</span>
                      <span className="text-slate-300 font-mono-tabular">{onlineRoom.players.filter(Boolean).length}/{onlineRoom.maxPlayers ?? 10} người</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([0, 1] as const).map((tm) => {
                        const myTeam = myTeamLive;
                        const members = onlineRoom.players.filter((p) => p && (p.team ?? 0) === tm);
                        return (
                          <button
                            key={tm}
                            type="button"
                            onClick={() => onSetTeam?.(tm)}
                            className={`p-2 rounded-lg border text-left cursor-pointer ${
                              myTeam === tm
                                ? tm === 0
                                  ? 'bg-sky-900/70 border-sky-300 text-sky-100'
                                  : 'bg-rose-900/70 border-rose-300 text-rose-100'
                                : 'bg-[#0E1E26] border-slate-700 text-slate-300'
                            }`}
                          >
                            <div className="text-[10px] font-extrabold uppercase">
                              {tm === 0 ? 'Vào Team Xanh' : 'Vào Team Đỏ'} ({members.length}/5)
                            </div>
                            <div className="text-[10px] text-slate-200 truncate mt-0.5">
                              {members.length > 0 ? members.map((m) => m!.name).join(', ') : 'Trống'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {onlineSlot === 0 && onStartCustomMatch && (
                      <button
                        type="button"
                        onClick={onStartCustomMatch}
                        className="w-full min-h-[38px] rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-extrabold text-xs cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Bắt Đầu Ngay (Không Cần Đủ Đều)</span>
                      </button>
                    )}
                  </div>
                )}

                {isOnline ? (
                  <button
                    type="button"
                    onClick={onToggleReady}
                    className={`w-full min-h-[50px] px-5 py-3 rounded-xl font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      myReady
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {myReady
                        ? oppReady
                          ? 'Đang vào trận...'
                          : 'Đã Sẵn Sàng (Chờ đối thủ...)'
                        : 'Sẵn Sàng Chiến Đấu'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-start="true"
                    onClick={onStartMatch}
                    className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Vào Trận Ngay</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Bottom CTA Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#081319]/98 border-t border-slate-700/80 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300 mb-2">
          <span className="truncate">
            P1: <strong className="text-sky-300">{p1Spec.name}</strong>
          </span>
          <span className="text-slate-500 font-display text-sm px-2">VS</span>
          <span className="truncate">
            {mode === 'ai' ? 'AI' : 'P2'}: <strong className="text-rose-300">{p2Spec.name}</strong>
          </span>
        </div>
        {isOnline && onlineRoom?.customMode && (
          <div className="mb-2 grid grid-cols-2 gap-1.5">
            {([0, 1] as const).map((tm) => {
              const myTeam = onlineSlot !== null ? (onlineRoom.players[onlineSlot]?.team ?? 0) : 0;
              const count = onlineRoom.players.filter((p) => p && (p.team ?? 0) === tm).length;
              return (
                <button
                  key={tm}
                  type="button"
                  onClick={() => onSetTeam?.(tm)}
                  className={`h-9 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                    myTeam === tm
                      ? tm === 0
                        ? 'bg-sky-600 border-sky-200 text-white'
                        : 'bg-rose-600 border-rose-200 text-white'
                      : 'bg-[#0E1E26] border-slate-700 text-slate-300'
                  }`}
                >
                  {tm === 0 ? `Team Xanh (${count}/5)` : `Team Đỏ (${count}/5)`}
                </button>
              );
            })}
          </div>
        )}
        {isOnline ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onToggleReady}
              className={`flex-1 min-h-[48px] px-4 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                myReady
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#E11D48] text-white'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span className="truncate">
                {myReady
                  ? oppReady
                    ? 'Đang vào...'
                    : 'Chờ người...'
                  : 'Sẵn Sàng'}
              </span>
            </button>
            {onlineRoom?.customMode && onlineSlot === 0 && onStartCustomMatch && (
              <button
                type="button"
                onClick={onStartCustomMatch}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-fuchsia-600 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Chơi Luôn</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onStartMatch}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[#E11D48] active:bg-[#BE123C] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Vào Trận Ngay</span>
          </button>
        )}
      </div>
    </div>
  );
}
