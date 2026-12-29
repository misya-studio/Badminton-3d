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
  playerHand: 'R' | 'L';
  mode: GameMode;
  matchFormat: MatchFormat;
  movementMode: MovementMode;
  difficulty: Difficulty;
  targetPoints: 11 | 21;
  onSelectPlayer: (id: CharacterId) => void;
  onSelectPartner: (id: CharacterId) => void;
  onSelectAi: (id: CharacterId) => void;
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
  playerHand,
  mode,
  matchFormat,
  movementMode,
  difficulty,
  targetPoints,
  onSelectPlayer,
  onSelectPartner,
  onSelectAi,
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
  const metrics = getDerivedCharacterMetrics(player);
  const isDoubles = matchFormat === 'doubles';

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#081018]/86 text-[#f4f7f6] overflow-y-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-6 px-5 sm:px-8 py-4 border-b border-white/10 shrink-0">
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
          <span>6 Karakter</span>
          <span aria-hidden="true">·</span>
          <span>Statistik Unik</span>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-[1260px] mx-auto px-5 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Character Roster + Match Config */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <div>
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-200">
                Pemain Kamu
              </h2>
              <span className="text-xs text-slate-400">
                {player.name} · {player.role}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {CHARACTERS.map((char) => {
                const selected = char.id === playerId;
                const isPartner = isDoubles && char.id === partnerId;
                const isRival = char.id === aiId && mode !== 'tournament';
                const ovr = getOverallRating(char);
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onSelectPlayer(char.id)}
                    className={`group text-left p-3.5 rounded-lg border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#102030] border-amber-400'
                        : 'bg-[#0c1622]/90 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div
                        className="w-8 h-8 rounded-md flex items-center justify-center font-display text-lg font-extrabold text-white shrink-0"
                        style={{ backgroundColor: char.jerseyColor }}
                      >
                        {char.shortName.slice(0, 2)}
                      </div>
                      <div className="text-right leading-none">
                        <div className="font-mono-nums text-base font-bold text-white">
                          {ovr}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {char.countryCode}
                        </div>
                      </div>
                    </div>
                    <div className="font-display text-xl font-bold leading-tight text-white truncate">
                      {char.name}
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">
                      {char.role} · Tangan {char.hand === 'L' ? 'Kiri' : 'Kanan'}
                    </div>
                    {isPartner && (
                      <div className="text-[11px] font-semibold text-emerald-400 mt-1.5">
                        Partner AI
                      </div>
                    )}
                    {isRival && !isPartner && (
                      <div className="text-[11px] font-medium text-sky-400 mt-1.5">
                        Lawan saat ini
                      </div>
                    )}
                    {selected && (
                      <div className="text-[11px] font-semibold text-amber-400 mt-1.5">
                        Dipilih
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format Switcher: Singles vs Doubles + Singles Auto-Chase Option */}
          <div className={`pt-2 border-t border-white/10 grid gap-4 ${isDoubles ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <div>
              <div className="flex items-center justify-between mb-2">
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

            {!isDoubles && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-400">
                    Gerak Pemain (Tunggal)
                  </span>
                  <span className="text-xs text-cyan-300 font-medium">
                    {movementMode === 'auto' ? 'Fokus Pukulan' : 'Kontrol Penuh'}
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
            )}
          </div>

          {/* Match Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/10">
            <div>
              <div className="text-xs font-medium text-slate-400 mb-2">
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
                    className={`py-2 px-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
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
              <div className="text-xs font-medium text-slate-400 mb-2">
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
                    className={`py-2 px-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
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
              <div className="text-xs font-medium text-slate-400 mb-2">
                Target Poin
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0c1622] border border-white/10">
                {([11, 21] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    disabled={mode === 'practice'}
                    onClick={() => onSetPoints(pts)}
                    className={`py-2 px-2 text-xs font-semibold font-mono-nums rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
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
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-emerald-300">
                  Pilih Partner AI
                </span>
                <span className="text-xs text-slate-300">
                  {partner.name} · OVR {getOverallRating(partner)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {CHARACTERS.filter((c) => c.id !== playerId).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectPartner(c.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      c.id === partnerId
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-[#0c1622] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {c.shortName} · {c.role}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Rival picker (hidden in tournament mode where bracket picks escalating rivals) */}
          {mode !== 'tournament' ? (
            <div className="pt-2 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-400">
                  {isDoubles ? 'Pilih Lawan Utama' : 'Pilih Lawan'}
                </span>
                <span className="text-xs text-slate-300">
                  {rival.name} · OVR {getOverallRating(rival)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {CHARACTERS.filter((c) => c.id !== playerId && (!isDoubles || c.id !== partnerId)).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectAi(c.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      c.id === aiId
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0c1622] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {c.shortName} · {c.role}
                  </button>
                ))}
              </div>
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

        {/* Right: Detailed Character Stat Breakdown & Radar Chart */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5 p-5 rounded-xl bg-[#0c1622]/95 border border-white/10">
          <div>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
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
            <div className="flex items-center justify-between gap-3 py-3 border-b border-white/10">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Tangan Raket
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {playerHand === player.hand
                    ? `Alami (${player.hand === 'L' ? 'Kidal' : 'Kanan'})`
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center py-4">
              <RadarChart
                stats={player.stats}
                color={player.accentColor}
                compareStats={rival.stats}
                compareColor="#38bdf8"
                size={184}
              />

              <div className="space-y-2.5">
                {STAT_ROWS.map(({ key, label }) => {
                  const val = player.stats[key];
                  const rVal = rival.stats[key];
                  return (
                    <div key={key}>
                      <div className="flex items-baseline justify-between text-xs mb-1">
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
            <div className="grid grid-cols-3 gap-2 py-3 border-t border-white/10 text-center">
              <div className="rounded-md bg-[#081018]/80 border border-white/10 py-2 px-1.5">
                <div className="font-mono-nums text-sm font-bold text-emerald-400">
                  +{metrics.regenPerSec}/dtk
                </div>
                <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                  Pulih Fisik
                </div>
              </div>
              <div className="rounded-md bg-[#081018]/80 border border-white/10 py-2 px-1.5">
                <div className="font-mono-nums text-sm font-bold text-amber-300">
                  +{metrics.energyPerHit}%
                </div>
                <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                  Energi / Hit
                </div>
              </div>
              <div className="rounded-md bg-[#081018]/80 border border-white/10 py-2 px-1.5">
                <div className="font-mono-nums text-sm font-bold text-sky-300">
                  {metrics.moveSpeed} m/s
                </div>
                <div className="text-[10px] text-slate-400 leading-tight mt-0.5">
                  Kecepatan
                </div>
              </div>
            </div>

            {/* Signature Special Move */}
            <div className="pt-4 border-t border-white/10">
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
