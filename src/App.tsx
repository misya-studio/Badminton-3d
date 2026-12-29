import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { CharacterSelect } from './components/CharacterSelect';
import { GameHud } from './components/GameHud';
import { getCharacter } from './game/characters';
import { BadmintonEngine } from './game/engine';
import { HudSnapshot } from './game/types';
import {
  enterFullscreenAndLandscape,
  exitFullscreenAndUnlock,
  useViewportFlags,
} from './utils/screen';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BadmintonEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const { isFullscreen } = useViewportFlags();

  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;
    const engine = new BadmintonEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const playerChar = hud ? getCharacter(hud.playerId) : null;
  const partnerChar = hud ? getCharacter(hud.partnerId) : null;
  const rivalChar = hud ? getCharacter(hud.aiId) : null;
  const rivalPartnerChar = hud ? getCharacter(hud.aiPartnerId) : null;
  const isDoubles = hud?.matchFormat === 'doubles';
  const playerTeamShort =
    isDoubles && playerChar && partnerChar
      ? `${playerChar.shortName}/${partnerChar.shortName}`
      : playerChar?.shortName;
  const rivalTeamShort =
    isDoubles && rivalChar && rivalPartnerChar
      ? `${rivalChar.shortName}/${rivalPartnerChar.shortName}`
      : rivalChar?.shortName;

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#081018] text-[#f4f7f6]">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* WebGL Error Fallback */}
      {hud?.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#081018] p-6">
          <div className="max-w-md w-full p-6 rounded-xl bg-[#0c1622] border border-white/15 text-center">
            <h1 className="font-display text-3xl font-extrabold text-white">
              Arena 3D Tidak Dapat Dimuat
            </h1>
            <p className="text-sm text-slate-300 mt-2">{hud.webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      )}

      {/* Main Title Overlay over Live 3D Stadium */}
      {hud?.phase === 'menu' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-t from-[#081018]/92 via-[#081018]/32 to-[#081018]/65">
          <header className="flex items-center justify-between gap-3">
            <div className="font-display text-2xl font-extrabold tracking-wide text-white">
              SHUTTLESTRIKE 3D
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <div className="hidden sm:flex items-center gap-2">
                <span>Championship Badminton</span>
                {hud.bestSmashKmh > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums text-amber-300">
                      Rekor Smash {hud.bestSmashKmh} km/h
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  isFullscreen ? exitFullscreenAndUnlock() : enterFullscreenAndLandscape()
                }
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh & landscape'}
                className="px-2.5 py-1.5 rounded-md bg-[#0c1622]/90 hover:bg-[#142436] border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Keluar Penuh</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Layar Penuh</span>
                  </>
                )}
              </button>
            </div>
          </header>

          <main className="max-w-xl pb-4 sm:pb-6">
            <div className="text-xs font-semibold tracking-wider text-amber-400 mb-2">
              Grand Open Series · 3D Arena
            </div>
            <h1 className="font-display text-6xl sm:text-8xl font-extrabold leading-[0.88] tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]">
              KUASAI NET.
              <br />
              <span className="text-emerald-400">LEPASKAN</span> SMASH.
            </h1>
            <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed mt-4 max-w-md">
              Pilih dari 15 legenda &amp; bintang badminton dunia dengan statistik Power, Speed, Backhand, Net Control, Stamina, dan Jump sesuai gaya main aslinya.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-7">
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('select')}
                className="px-6 py-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] transition-all font-display text-2xl font-extrabold tracking-wide text-white flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-5 h-5" />
                PILIH KARAKTER &amp; MAIN
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewMatch('quick', 'doubles')}
                className="px-5 py-3.5 rounded-lg bg-sky-700 hover:bg-sky-600 active:scale-[0.99] transition-colors font-display text-2xl font-bold tracking-wide text-white flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-5 h-5 text-cyan-200" />
                MAIN GANDA 2v2
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewMatch('quick', 'singles')}
                className="px-5 py-3.5 rounded-lg bg-[#0c1622]/90 hover:bg-[#142436] border border-white/20 transition-colors font-display text-2xl font-bold tracking-wide text-white flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 text-amber-400" />
                TUNGGAL 1v1
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300/85 mt-6">
              <span>WASD / Panah: Gerak</span>
              <span aria-hidden="true">·</span>
              <span>J / Spasi: Smash</span>
              <span aria-hidden="true">·</span>
              <span>K: Clear</span>
              <span aria-hidden="true">·</span>
              <span>L: Drop</span>
              <span aria-hidden="true">·</span>
              <span>I: Drive</span>
              <span aria-hidden="true">·</span>
              <span>U: Net</span>
              <span aria-hidden="true">·</span>
              <span>O: Lift</span>
              <span aria-hidden="true">·</span>
              <span>E: Special</span>
            </div>
          </main>
        </div>
      )}

      {/* Character Select Overlay */}
      {hud?.phase === 'select' && (
        <CharacterSelect
          playerId={hud.playerId}
          partnerId={hud.partnerId}
          aiId={hud.aiId}
          aiPartnerId={hud.aiPartnerId}
          playerHand={hud.playerHand}
          mode={hud.mode}
          matchFormat={hud.matchFormat}
          movementMode={hud.movementMode}
          difficulty={hud.difficulty}
          targetPoints={hud.targetPoints}
          onSelectPlayer={(id) => engineRef.current?.selectPlayer(id)}
          onSelectPartner={(id) => engineRef.current?.selectPartner(id)}
          onSelectAi={(id) => engineRef.current?.selectAi(id)}
          onSelectAiPartner={(id) => engineRef.current?.selectAiPartner(id)}
          onSetHand={(hand) => engineRef.current?.setPlayerHand(hand)}
          onSetMode={(m) => engineRef.current?.setMode(m)}
          onSetFormat={(f) => engineRef.current?.setMatchFormat(f)}
          onSetMovementMode={(mv) => engineRef.current?.setMovementMode(mv)}
          onSetDifficulty={(d) => engineRef.current?.setDifficulty(d)}
          onSetPoints={(p) => engineRef.current?.setTargetPoints(p)}
          onStart={() => engineRef.current?.startNewMatch()}
          onBack={() => engineRef.current?.setPhase('menu')}
        />
      )}

      {/* Active Gameplay HUD */}
      {(hud?.phase === 'playing' || hud?.phase === 'paused') && (
        <GameHud
          hud={hud}
          onPause={() => engineRef.current?.triggerPause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleMovementMode={() => engineRef.current?.toggleMovementMode()}
          onChangeCamera={(preset) => engineRef.current?.setCameraPreset(preset)}
          onShot={(type) => engineRef.current?.triggerPlayerShot(type)}
          onTouchMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
        />
      )}

      {/* Pause Overlay */}
      {hud?.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#081018]/78 p-5">
          <div className="w-full max-w-xs p-6 rounded-xl bg-[#0c1622] border border-white/15 text-center">
            <h2 className="font-display text-4xl font-extrabold text-white">
              JEDA
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {playerTeamShort} {hud.playerScore} – {hud.aiScore} {rivalTeamShort}
            </p>
            <div className="flex flex-col gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => engineRef.current?.triggerPause()}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-bold text-white cursor-pointer"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.rematch()}
                className="w-full py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
              >
                Ulangi Pertandingan
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('select')}
                className="w-full py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium text-slate-300 cursor-pointer"
              >
                Ganti Karakter
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('menu')}
                className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Ke Menu Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match End & Tournament Progression Overlay */}
      {hud?.phase === 'matchEnd' && hud.matchStats && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#081018]/86 p-5 overflow-y-auto">
          <div className="w-full max-w-lg p-6 sm:p-8 rounded-xl bg-[#0c1622] border border-white/15">
            <div className="text-center pb-5 border-b border-white/10">
              {hud.matchStats.playerWon ? (
                <Trophy className="w-10 h-10 text-amber-400 mx-auto mb-2" />
              ) : (
                <Swords className="w-10 h-10 text-rose-400 mx-auto mb-2" />
              )}
              <div className="text-xs font-semibold text-slate-400">
                {hud.mode === 'tournament'
                  ? hud.tournamentBracket[hud.tournamentRound]?.roundName
                  : 'Hasil Pertandingan'}
              </div>
              <h2 className="font-display text-5xl font-extrabold text-white mt-1">
                {hud.matchStats.playerWon
                  ? hud.mode === 'tournament' &&
                    hud.tournamentRound === hud.tournamentBracket.length - 1
                    ? 'JUARA TURNAMEN!'
                    : 'KEMENANGAN!'
                  : 'KALAH TIPIS'}
              </h2>
              <div className="font-mono-nums text-2xl sm:text-3xl font-bold mt-2 text-amber-300">
                {playerTeamShort} {hud.matchStats.playerScore} – {hud.matchStats.aiScore} {rivalTeamShort}
              </div>
            </div>

            {/* Key Match Stats */}
            <div className="grid grid-cols-3 gap-3 py-5 text-center border-b border-white/10">
              <div>
                <div className="font-mono-nums text-2xl font-bold text-white">
                  {hud.matchStats.fastestSmashKmh > 0
                    ? `${hud.matchStats.fastestSmashKmh}`
                    : '—'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Smash Terbaik (km/h)
                </div>
              </div>
              <div>
                <div className="font-mono-nums text-2xl font-bold text-white">
                  {hud.matchStats.longestRally}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Reli Terpanjang
                </div>
              </div>
              <div>
                <div className="font-mono-nums text-2xl font-bold text-white">
                  {hud.matchStats.perfectHits}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Hit Perfect
                </div>
              </div>
              <div>
                <div className="font-mono-nums text-xl font-bold text-emerald-300">
                  {hud.matchStats.playerSmashes}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Total Smash</div>
              </div>
              <div>
                <div className="font-mono-nums text-xl font-bold text-sky-300">
                  {hud.matchStats.backhandHits}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Backhand</div>
              </div>
              <div>
                <div className="font-mono-nums text-xl font-bold text-amber-300">
                  {hud.matchStats.playerSpecials}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">Jurus Spesial</div>
              </div>
            </div>

            {/* Tournament Bracket Strip */}
            {hud.mode === 'tournament' && hud.tournamentBracket.length > 0 && (
              <div className="py-4 border-b border-white/10">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  Progres Bagan Turnamen
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {hud.tournamentBracket.map((m) => {
                    const opp = getCharacter(m.opponentId);
                    return (
                      <div
                        key={m.round}
                        className={`p-2 rounded-md border text-center ${
                          m.round === hud.tournamentRound
                            ? 'bg-white/10 border-amber-400/60'
                            : 'bg-white/[0.03] border-white/10'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.roundName}
                        </div>
                        <div className="font-display text-base font-bold text-white mt-0.5">
                          vs {opp.shortName}
                        </div>
                        <div
                          className={`font-mono-nums text-[11px] mt-0.5 ${
                            m.completed
                              ? m.won
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {m.scoreText || 'Menunggu'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 mt-5">
              {hud.mode === 'tournament' &&
              hud.matchStats.playerWon &&
              hud.tournamentRound < hud.tournamentBracket.length - 1 ? (
                <button
                  type="button"
                  onClick={() => engineRef.current?.advanceTournamentRound()}
                  className="flex-1 py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#081018] font-display text-xl font-extrabold cursor-pointer"
                >
                  BABAK BERIKUTNYA
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.rematch()}
                  className="flex-1 py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-display text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  MAIN LAGI
                </button>
              )}

              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('select')}
                className="py-3 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white text-sm font-semibold cursor-pointer"
              >
                Ganti Karakter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
