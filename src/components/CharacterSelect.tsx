import { ArrowLeft, ChevronRight, Swords, Trophy } from 'lucide-react';
import {
  CHARACTERS,
  getCharacter,
  getDerivedCharacterMetrics,
  getOverallRating,
} from '../game/characters';
import {
  CharacterId,
  CharacterStats,
  Difficulty,
  GameMode,
  MatchFormat,
  MovementMode,
} from '../game/types';
import { RadarChart } from './RadarChart';

interface CharacterSelectProps {
  playerId: CharacterId;
  partnerId: CharacterId;
  aiId: CharacterId;
  aiPartnerId: CharacterId;
  playerHand: 'R' | 'L';
  mode: GameMode;
  matchFormat: MatchFormat;
  movementMode: MovementMode;
  difficulty: Difficulty;
  targetPoints: 11 | 21;
  onSelectPlayer: (id: CharacterId) => void;
  onSelectPartner: (id: CharacterId) => void;
  onSelectAi: (id: CharacterId) => void;
  onSelectAiPartner: (id: CharacterId) => void;
  onSetHand: (hand: 'R' | 'L') => void;
  onSetMode: (mode: GameMode) => void;
  onSetFormat: (format: MatchFormat) => void;
  onSetMovementMode: (mode: MovementMode) => void;
  onSetDifficulty: (diff: Difficulty) => void;
  onSetPoints: (pts: 11 | 21) => void;
  onStart: () => void;
  onBack: () => void;
}

const STAT_ROWS: { key: keyof CharacterStats; label: string }[] = [
  { key: 'power', label: 'Power Smash' },
  { key: 'speed', label: 'Speed & Footwork' },
  { key: 'backhand', label: 'Backhand' },
  { key: 'control', label: 'Net & Control' },
  { key: 'stamina', label: 'Stamina' },
  { key: 'jump', label: 'Jump Height' },
];

export function CharacterSelect({
  playerId,
  partnerId,
  aiId,
  aiPartnerId,
  playerHand,
  mode,
  matchFormat,
  movementMode,
  difficulty,
  targetPoints,
  onSelectPlayer,
  onSelectPartner,
  onSelectAi,
  onSelectAiPartner,
  onSetHand,
  onSetMode,
  onSetFormat,
  onSetMovementMode,
  onSetDifficulty,
  onSetPoints,
  onStart,
  onBack,
}: CharacterSelectProps) {
  const player = getCharacter(playerId);
  const partner = getCharacter(partnerId);
  const rival = getCharacter(aiId);
  const rivalPartner = getCharacter(aiPartnerId);
  const metrics = getDerivedCharacterMetrics(player);
  const isDoubles = matchFormat === 'doubles';

  const playerTeamOvr = Math.round((getOverallRating(player) + getOverallRating(partner)) / 2);
  const rivalTeamOvr = Math.round((getOverallRating(rival) + getOverallRating(rivalPartner)) / 2);

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#081018]/88 text-[#f4f7f6] overflow-y-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-6 px-5 sm:px-8 py-3.5 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali
        </button>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0">
          PILIH PEMAIN &amp; MODE
        </h1>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap shrink-0">
          <span>{CHARACTERS.length} Legenda &amp; Bintang Dunia</span>
          <span aria-hidden="true">·</span>
          <span>Statistik Nyata</span>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-[1320px] mx-auto px-5 sm:px-8 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Character Roster (15 Real Players) + Match Config */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div>
            <div className="flex items-baseline justify-between mb-2.5">
              <h2 className="text-sm font-semibold text-slate-200">
                Pemain Kamu ({CHARACTERS.length} Atlet Dunia)
              </h2>
              <span className="text-xs text-slate-400">
                {player.name} · {player.role}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[310px] lg:max-h-[330px] overflow-y-auto pr-1">
              {CHARACTERS.map((char) => {
                const selected = char.id === playerId;
                const isPartner = isDoubles && char.id === partnerId;
                const isRival1 = char.id === aiId && mode !== 'tournament';
                const isRival2 = isDoubles && char.id === aiPartnerId && mode !== 'tournament';
                const ovr = getOverallRating(char);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onSelectPlayer(char.id)}
                    className={`group text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#102030] border-amber-400'
                        : isPartner
                          ? 'bg-[#0b1f1c]/90 border-emerald-500/60'
                          : isRival1
                            ? 'bg-[#0c1b2c]/90 border-sky-500/50'
                            : isRival2
                              ? 'bg-[#1f1220]/90 border-rose-500/50'
                              : 'bg-[#0c1622]/90 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div
                        className="w-7 h-7 rounded-md flex items-center justify-center font-display text-sm font-extrabold text-white shrink-0"
                        style={{ backgroundColor: char.jerseyColor }}
                      >
                        {char.shortName.slice(0, 2)}
                      </div>
                      <div className="text-right leading-none">
                        <div className="font-mono-nums text-sm font-bold text-white">
                          {ovr}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {char.countryCode}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-base font-bold leading-tight text-white truncate">
                      {char.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {char.role} · {char.hand === 'L' ? 'Kidal' : 'Kanan'}
                    </div>
                    {selected && (
                      <div className="text-[10px] font-semibold text-amber-400 mt-1">
                        Kamu
                      </div>
                    )}
                    {isPartner && !selected && (
                      <div className="text-[10px] font-semibold text-emerald-400 mt-1">
                        Partner AI
                      </div>
                    )}
                    {isRival1 && !isPartner && !selected && (
                      <div className="text-[10px] font-medium text-sky-400 mt-1">
                        {isDoubles ? 'Lawan 1' : 'Lawan'}
                      </div>
                    )}
                    {isRival2 && !isRival1 && !isPartner && !selected && (
                      <div className="text-[10px] font-medium text-rose-400 mt-1">
                        Lawan 2
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format Switcher: Singles vs Doubles + Auto-Chase Option */}
          <div className="pt-2 border-t border-white/10 grid gap-3.5 grid-cols-1 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-400">
                  Format Pertandingan
                </span>
                <span className="text-xs text-emerald-300 font-medium">
                  {isDoubles ? '2 vs 2 · Partner AI' : '1 vs 1'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {(
                  [
                    { id: 'singles', label: 'Tunggal (1v1)' },
                    { id: 'doubles', label: 'Ganda (2v2 · AI)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSetFormat(f.id)}
                    className={`py-2 px-3 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      matchFormat === f.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-400">
                  Gerak Pemain
                </span>
                <span className="text-xs text-cyan-300 font-medium">
                  {movementMode === 'auto'
                    ? isDoubles
                      ? 'Kejar & Rotasi'
                      : 'Fokus Pukulan'
                    : 'Kontrol Penuh'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {(
                  [
                    { id: 'manual', label: 'Manual' },
                    { id: 'auto', label: 'Auto Kejar Bola' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetMovementMode(m.id)}
                    className={`py-2 px-3 text-xs font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      movementMode === m.id
                        ? 'bg-cyan-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Match Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-white/10">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">
                Mode Permainan
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {(
                  [
                    { id: 'quick', label: 'Cepat' },
                    { id: 'tournament', label: 'Turnamen' },
                    { id: 'practice', label: 'Latihan' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSetMode(m.id)}
                    className={`py-1.5 px-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      mode === m.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">
                Tingkat Lawan
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {(
                  [
                    { id: 'easy', label: 'Pemula' },
                    { id: 'medium', label: 'Pro' },
                    { id: 'hard', label: 'Juara' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={mode === 'tournament'}
                    onClick={() => onSetDifficulty(d.id)}
                    className={`py-1.5 px-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                      difficulty === d.id
                        ? 'bg-amber-500 text-[#081018]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-400 mb-1.5">
                Target Poin
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {([11, 21] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    disabled={mode === 'practice'}
                    onClick={() => onSetPoints(pts)}
                    className={`py-1.5 px-2 text-xs font-semibold font-mono-nums rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                      targetPoints === pts
                        ? 'bg-white text-[#081018]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {pts} Poin
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Partner AI picker when playing Doubles */}
          {isDoubles && (
            <div className="pt-2 border-t border-white/10">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-emerald-300">
                  Pilih Partner AI (Kawan)
                </span>
                <span className="text-xs text-slate-300">
                  {partner.name} · OVR {getOverallRating(partner)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CHARACTERS.filter(
                  (c) => c.id !== playerId && c.id !== aiId && c.id !== aiPartnerId,
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectPartner(c.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      c.id === partnerId
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-[#0c1622] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {c.shortName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Rival picker(s): 1 rival in singles, 2 rivals in doubles */}
          {mode !== 'tournament' ? (
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-sky-300">
                    {isDoubles ? 'Pilih Lawan 1' : 'Pilih Lawan'}
                  </span>
                  <span className="text-xs text-slate-300">
                    {rival.name} · OVR {getOverallRating(rival)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CHARACTERS.filter(
                    (c) =>
                      c.id !== playerId &&
                      (!isDoubles || (c.id !== partnerId && c.id !== aiPartnerId)),
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onSelectAi(c.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        c.id === aiId
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-[#0c1622] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {c.shortName}
                    </button>
                  ))}
                </div>
              </div>

              {isDoubles && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-rose-300">
                      Pilih Lawan 2
                    </span>
                    <span className="text-xs text-slate-300">
                      {rivalPartner.name} · OVR {getOverallRating(rivalPartner)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CHARACTERS.filter(
                      (c) => c.id !== playerId && c.id !== partnerId && c.id !== aiId,
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onSelectAiPartner(c.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          c.id === aiPartnerId
                            ? 'bg-rose-500/20 border-rose-400 text-white'
                            : 'bg-[#0c1622] border-white/10 text-slate-300 hover:text-white'
                        }`}
                      >
                        {c.shortName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-3 border-t border-white/10 flex items-center gap-3 text-sm text-slate-300">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                Mode Turnamen terdiri dari 3 babak sistem gugur: Perempat Final, Semifinal, dan Final Juara.
              </span>
            </div>
          )}
        </div>

        {/* Right: Detailed Radar Charts (Singles: 1v1 Overlay, Doubles: All 4 Players!) */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 p-4 sm:p-5 rounded-xl bg-[#0c1622]/95 border border-white/10">
          {isDoubles ? (
            <div className="space-y-3">
              {/* Doubles Team Header */}
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-300">
                    TIM KAMU · OVR {playerTeamOvr}
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white leading-tight">
                    {player.shortName} / {partner.shortName}
                  </div>
                </div>
                <span className="font-display text-lg font-bold text-slate-500">VS</span>
                <div className="text-right">
                  <div className="text-[11px] font-semibold text-rose-300">
                    TIM LAWAN · OVR {rivalTeamOvr}
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white leading-tight">
                    {rival.shortName} / {rivalPartner.shortName}
                  </div>
                </div>
              </div>

              {/* Racket Handedness Selector for Human Player */}
              <div className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg bg-[#081018]/80 border border-white/10">
                <div className="text-xs text-slate-200">
                  Tangan Raket <span className="font-semibold text-white">{player.shortName}</span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#0c1622] border border-white/10 shrink-0">
                  {(
                    [
                      { id: 'L', label: 'Kiri' },
                      { id: 'R', label: 'Kanan' },
                    ] as const
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onSetHand(h.id)}
                      className={`py-1 px-3 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                        playerHand === h.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4-Player Team Radar Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    roleTag: 'KAMU',
                    char: player,
                    borderClass: 'border-amber-400/60',
                    tagClass: 'text-amber-300',
                    color: '#f59e0b',
                  },
                  {
                    roleTag: 'PARTNER AI',
                    char: partner,
                    borderClass: 'border-emerald-400/60',
                    tagClass: 'text-emerald-300',
                    color: '#10b981',
                  },
                  {
                    roleTag: 'LAWAN 1',
                    char: rival,
                    borderClass: 'border-sky-400/60',
                    tagClass: 'text-sky-300',
                    color: '#38bdf8',
                  },
                  {
                    roleTag: 'LAWAN 2',
                    char: rivalPartner,
                    borderClass: 'border-rose-400/60',
                    tagClass: 'text-rose-300',
                    color: '#fb7185',
                  },
                ].map(({ roleTag, char, borderClass, tagClass, color }) => (
                  <div
                    key={roleTag}
                    className={`p-2 rounded-lg bg-[#081018]/90 border ${borderClass}`}
                  >
                    <div className="flex items-start justify-between gap-1 mb-0.5">
                      <div className="min-w-0">
                        <div className={`text-[9px] font-bold tracking-wider ${tagClass}`}>
                          {roleTag}
                        </div>
                        <div className="font-display text-sm font-bold text-white leading-tight truncate">
                          {char.name}
                        </div>
                      </div>
                      <span className="font-mono-nums text-xs font-bold text-white shrink-0">
                        {getOverallRating(char)}
                      </span>
                    </div>
                    <RadarChart stats={char.stats} color={color} size={118} compact />
                    <div className="flex items-center justify-between text-[9px] text-slate-400 mt-0.5 font-mono-nums">
                      <span>PWR {char.stats.power}</span>
                      <span>SPD {char.stats.speed}</span>
                      <span>CTL {char.stats.control}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Player Special Move Summary */}
              <div className="pt-2.5 border-t border-white/10">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>Jurus Spesial Kamu ({player.shortName} · [E])</span>
                  <span className="font-semibold" style={{ color: player.specialColor }}>
                    {player.specialTag}
                  </span>
                </div>
                <div className="font-display text-xl font-bold text-white leading-tight mt-0.5">
                  {player.specialName}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-300 mt-0.5">
                  {player.specialDesc}
                </p>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/10">
                <div>
                  <div className="text-xs text-slate-400">
                    {player.country} · {player.role}
                  </div>
                  <h2 className="font-display text-4xl font-extrabold leading-none text-white mt-1">
                    {player.name}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className="font-mono-nums text-3xl font-bold leading-none"
                    style={{ color: player.accentColor }}
                  >
                    {getOverallRating(player)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Overall</div>
                </div>
              </div>

              {/* Racket Handedness Selector */}
              <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/10">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    Tangan Raket
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {playerHand === player.hand
                      ? `Asli (${player.hand === 'L' ? 'Kidal' : 'Kanan'})`
                      : `Diubah dari ${player.hand === 'L' ? 'Kiri' : 'Kanan'}`}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#081018] border border-white/10 shrink-0">
                  {(
                    [
                      { id: 'L', label: 'Kiri' },
                      { id: 'R', label: 'Kanan' },
                    ] as const
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onSetHand(h.id)}
                      className={`py-1.5 px-3.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        playerHand === h.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center py-3">
                <RadarChart
                  stats={player.stats}
                  color={player.accentColor}
                  compareStats={rival.stats}
                  compareColor="#38bdf8"
                  size={180}
                />

                <div className="space-y-2">
                  {STAT_ROWS.map(({ key, label }) => {
                    const val = player.stats[key];
                    const rVal = rival.stats[key];
                    return (
                      <div key={key}>
                        <div className="flex items-baseline justify-between text-xs mb-0.5">
                          <span className="text-slate-300">{label}</span>
                          <span className="font-mono-nums font-bold text-white">
                            {val}
                            {mode !== 'tournament' && (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                / {rVal}
                              </span>
                            )}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${val}%`,
                              backgroundColor: player.accentColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Derived Impact from Character Graph */}
              <div className="grid grid-cols-3 gap-2 py-2.5 border-t border-white/10 text-center">
                <div className="rounded-md bg-[#081018]/80 border border-white/10 py-1.5 px-1.5">
                  <div className="font-mono-nums text-sm font-bold text-emerald-400">
                    +{metrics.regenPerSec}/dtk
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    Pulih Fisik
                  </div>
                </div>
                <div className="rounded-md bg-[#081018]/80 border border-white/10 py-1.5 px-1.5">
                  <div className="font-mono-nums text-sm font-bold text-amber-300">
                    +{metrics.energyPerHit}%
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    Energi / Hit
                  </div>
                </div>
                <div className="rounded-md bg-[#081018]/80 border border-white/10 py-1.5 px-1.5">
                  <div className="font-mono-nums text-sm font-bold text-sky-300">
                    {metrics.moveSpeed} m/s
                  </div>
                  <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                    Kecepatan
                  </div>
                </div>
              </div>

              {/* Signature Special Move */}
              <div className="pt-3 border-t border-white/10">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Jurus Spesial (Tekan E saat energi 100%)</span>
                  <span
                    className="font-semibold"
                    style={{ color: player.specialColor }}
                  >
                    {player.specialTag}
                  </span>
                </div>
                <div className="font-display text-2xl font-bold text-white mt-0.5">
                  {player.specialName}
                </div>
                <p className="text-xs leading-relaxed text-slate-300 mt-1">
                  {player.specialDesc}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onStart}
            className="w-full py-3.5 px-6 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] transition-all font-display text-2xl font-extrabold tracking-wide text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Swords className="w-5 h-5" />
            MULAI PERTANDINGAN
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
