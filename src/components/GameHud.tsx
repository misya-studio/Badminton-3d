import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  RotateCw,
  Smartphone,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getCharacter } from '../game/characters';
import { CameraPreset, HudSnapshot, ShotType } from '../game/types';
import {
  enterFullscreenAndLandscape,
  exitFullscreenAndUnlock,
  isTouchCapable,
  useViewportFlags,
} from '../utils/screen';
import { TouchControls } from './TouchControls';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onToggleMute: () => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onShot: (type: ShotType) => void;
  onTouchMove: (x: number, z: number) => void;
}

const CAMERA_LABELS: Record<CameraPreset, string> = {
  broadcast: 'Broadcast',
  behind: 'Belakang',
  dynamic: 'Dinamis',
};

const CALLOUT_COLORS = {
  amber: 'text-amber-300',
  emerald: 'text-emerald-300',
  crimson: 'text-rose-400',
  cyan: 'text-cyan-300',
  white: 'text-white',
};

const BANNER_STYLES = {
  emerald: 'bg-emerald-700/95 border-emerald-400/50 text-white',
  crimson: 'bg-rose-800/95 border-rose-400/50 text-white',
  amber: 'bg-amber-500/95 border-amber-200/60 text-[#081018]',
  cyan: 'bg-sky-600/95 border-sky-300/60 text-white',
};

export function GameHud({
  hud,
  onPause,
  onToggleMute,
  onChangeCamera,
  onShot,
  onTouchMove,
}: GameHudProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const [touchMode, setTouchMode] = useState<boolean>(() => isTouchCapable());
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const { isFullscreen, isPortrait, isCompactLandscape } = useViewportFlags();
  const player = getCharacter(hud.playerId);
  const rival = getCharacter(hud.aiId);
  const energyReady = hud.playerEnergy >= 99.5;

  const cycleCamera = () => {
    const order: CameraPreset[] = ['broadcast', 'behind', 'dynamic'];
    onChangeCamera(order[(order.indexOf(hud.cameraPreset) + 1) % order.length]);
  };

  const toggleTouchMode = () => {
    setTouchMode((prev) => {
      if (prev) onTouchMove(0, 0);
      return !prev;
    });
  };

  const handleToggleFullscreen = async () => {
    if (isFullscreen) {
      await exitFullscreenAndUnlock();
    } else {
      await enterFullscreenAndLandscape();
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Top Left Utility Controls */}
      <div className="pointer-events-auto absolute top-[max(0.6rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] sm:top-4 sm:left-4 flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onPause}
          aria-label="Jeda permainan"
          className="h-9 px-2.5 sm:px-3 rounded-md bg-[#081018]/85 border border-white/15 hover:border-white/35 text-slate-200 hover:text-white flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Jeda</span>
        </button>
        <button
          type="button"
          onClick={cycleCamera}
          aria-label="Ganti sudut kamera"
          className="h-9 px-2.5 sm:px-3 rounded-md bg-[#081018]/85 border border-white/15 hover:border-white/35 text-slate-200 hover:text-white flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
        >
          <Camera className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{CAMERA_LABELS[hud.cameraPreset]}</span>
        </button>
        <button
          type="button"
          onClick={toggleTouchMode}
          aria-label={touchMode ? 'Ganti ke kontrol keyboard' : 'Ganti ke kontrol sentuh HP'}
          title={touchMode ? 'Mode Sentuh HP Aktif' : 'Mode Keyboard Aktif'}
          className={`h-9 px-2.5 rounded-md border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            touchMode
              ? 'bg-emerald-700/85 border-emerald-400/60 text-white'
              : 'bg-[#081018]/85 border-white/15 hover:border-white/35 text-slate-200 hover:text-white'
          }`}
        >
          {touchMode ? <Smartphone className="w-3.5 h-3.5" /> : <Gamepad2 className="w-3.5 h-3.5" />}
          <span className="hidden lg:inline">{touchMode ? 'Kontrol HP' : 'Keyboard'}</span>
        </button>
        <button
          type="button"
          onClick={handleToggleFullscreen}
          aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh & landscape'}
          title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh & Landscape'}
          className={`h-9 w-9 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
            isFullscreen
              ? 'bg-sky-700/85 border-sky-400/60 text-white'
              : 'bg-[#081018]/85 border-white/15 hover:border-white/35 text-slate-200 hover:text-white'
          }`}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={hud.muted ? 'Nyalakan suara' : 'Matikan suara'}
          className="h-9 w-9 rounded-md bg-[#081018]/85 border border-white/15 hover:border-white/35 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Top Center Broadcast Scoreboard */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center ${
          isPortrait
            ? 'top-[calc(max(0.6rem,env(safe-area-inset-top))+2.75rem)]'
            : 'top-[max(0.6rem,env(safe-area-inset-top))] sm:top-3'
        }`}
      >
        <div className="flex items-stretch rounded-lg overflow-hidden border border-white/15 bg-[#081018]/92 shadow-lg">
          {/* Player Side */}
          <div className="flex items-center gap-2 sm:gap-2.5 pl-2.5 sm:pl-3 pr-2 sm:pr-2.5 py-1.5">
            <span
              className="w-1.5 h-6 rounded-sm shrink-0"
              style={{ backgroundColor: player.jerseyColor }}
            />
            <div className="min-w-[56px] sm:min-w-[84px]">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base sm:text-xl font-extrabold leading-none text-white">
                  {player.shortName}
                </span>
                {hud.server === 'player' && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                    title="Giliran servis"
                  />
                )}
              </div>
              <div className="hidden sm:block text-[10px] text-slate-400 leading-none mt-0.5">
                {player.countryCode}
              </div>
            </div>
            <div className="font-mono-nums text-xl sm:text-3xl font-bold text-white leading-none pl-0.5 sm:pl-1">
              {hud.playerScore}
            </div>
          </div>

          {/* Center Divider */}
          <div className="w-px bg-white/15 my-2" />

          {/* AI Side */}
          <div className="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 pr-2.5 sm:pr-3 py-1.5">
            <div className="font-mono-nums text-xl sm:text-3xl font-bold text-white leading-none pr-0.5 sm:pr-1">
              {hud.aiScore}
            </div>
            <div className="min-w-[56px] sm:min-w-[84px] text-right">
              <div className="flex items-center justify-end gap-1.5">
                {hud.server === 'ai' && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                    title="Giliran servis lawan"
                  />
                )}
                <span className="font-display text-base sm:text-xl font-extrabold leading-none text-white">
                  {rival.shortName}
                </span>
              </div>
              <div className="hidden sm:block text-[10px] text-slate-400 leading-none mt-0.5">
                {rival.countryCode}
              </div>
            </div>
            <span
              className="w-1.5 h-6 rounded-sm shrink-0"
              style={{ backgroundColor: rival.jerseyColor }}
            />
          </div>
        </div>

        {(hud.gamePointLabel || hud.mode === 'tournament') && (
          <div className="mt-1 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-amber-300 drop-shadow">
            {hud.mode === 'tournament' && (
              <span>
                {hud.tournamentBracket[hud.tournamentRound]?.roundName ?? ''}
              </span>
            )}
            {hud.mode === 'tournament' && hud.gamePointLabel && (
              <span aria-hidden="true">·</span>
            )}
            {hud.gamePointLabel && <span>{hud.gamePointLabel}</span>}
          </div>
        )}
      </div>

      {/* Top Right Shot Speed Radar & Rally Counter */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-3 text-right">
        <div className="hidden sm:block bg-[#081018]/85 border border-white/15 rounded-md px-3 py-1.5">
          <div className="text-[10px] text-slate-400 leading-none">
            {hud.lastShotLabel || 'RALLY'}
          </div>
          <div className="font-mono-nums text-lg font-bold text-amber-400 leading-tight mt-0.5">
            {hud.lastShotSpeedKmh > 0 ? `${hud.lastShotSpeedKmh} km/h` : `${hud.rallyCount}`}
          </div>
        </div>
      </div>

      {/* Transient Top Banner */}
      {hud.banner && (
        <div
          key={hud.banner.id}
          className={`animate-banner absolute top-20 left-1/2 px-5 py-1.5 rounded-md border font-display text-lg font-extrabold tracking-wide whitespace-nowrap ${BANNER_STYLES[hud.banner.tone]}`}
        >
          {hud.banner.text}
        </div>
      )}

      {/* Brief Center Action Callout (Smash / Perfect / Backhand / Point) */}
      {hud.callout && (
        <div
          key={hud.callout.id}
          className="animate-callout absolute top-[34%] left-1/2 text-center select-none"
        >
          <div
            className={`font-display text-4xl sm:text-6xl font-extrabold italic tracking-wide drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] whitespace-nowrap ${CALLOUT_COLORS[hud.callout.tone]}`}
          >
            {hud.callout.label}
          </div>
          {hud.callout.sublabel && (
            <div className="font-mono-nums text-sm sm:text-base font-bold text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] mt-0.5">
              {hud.callout.sublabel}
            </div>
          )}
        </div>
      )}

      {/* Serve Prompt Hint */}
      {hud.playerInServe && (
        <div className="absolute top-[24%] left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-md bg-[#081018]/85 border border-emerald-400/40 text-xs font-medium text-emerald-200 whitespace-nowrap">
          {touchMode
            ? 'Ketuk SMASH untuk Servis · CLEAR Tinggi · DROP Pendek'
            : 'Tekan J / Spasi untuk Servis · K Tinggi · L Pendek'}
        </div>
      )}

      {/* Polite Mobile Portrait Prompt: Fullscreen & Landscape */}
      {touchMode && isPortrait && !rotateDismissed && hud.phase === 'playing' && (
        <div className="pointer-events-auto absolute top-[18%] left-1/2 -translate-x-1/2 w-[min(92vw,340px)] rounded-xl bg-[#081018]/94 border border-emerald-400/45 shadow-2xl p-4 text-center z-30">
          <RotateCw className="w-7 h-7 text-emerald-400 mx-auto mb-1.5" />
          <div className="font-display text-xl font-extrabold tracking-wide text-white">
            Main Lebih Nyaman di Landscape
          </div>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            Aktifkan layar penuh &amp; putar HP mendatar agar lapangan dan pemain tampil proporsional.
          </p>
          <div className="flex items-center justify-center gap-2 mt-3.5">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="px-3.5 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Layar Penuh &amp; Landscape
            </button>
            <button
              type="button"
              onClick={() => setRotateDismissed(true)}
              className="px-3 py-2 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Nanti
            </button>
          </div>
        </div>
      )}

      {/* Stamina & Energy Meters: lifted under top bar in Touch Mode so joystick/buttons never overlap */}
      <div
        className={`absolute bg-[#081018]/88 border border-white/15 rounded-lg ${
          isCompactLandscape
            ? 'w-32 p-1.5 top-[3.1rem] left-[max(0.75rem,env(safe-area-inset-left))]'
            : touchMode
              ? isPortrait
                ? 'w-36 p-2 top-[calc(max(0.6rem,env(safe-area-inset-top))+6.1rem)] left-3'
                : 'w-36 sm:w-44 p-2 top-14 left-3 sm:left-4'
              : 'w-36 sm:w-44 p-2 bottom-4 left-4'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1">
          <span className="font-semibold text-white">{player.shortName}</span>
          <span className="font-mono-nums text-slate-300">
            {hud.playerStamina}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden mb-1.5">
          <div
            className="h-full bg-emerald-400 transition-all duration-150"
            style={{ width: `${hud.playerStamina}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] mb-1">
          <span className={energyReady ? 'font-bold text-amber-300' : 'text-slate-400'}>
            {energyReady ? (touchMode ? 'SPECIAL SIAP!' : 'SPECIAL [E]') : 'Special'}
          </span>
          <span className="font-mono-nums text-slate-200">
            {hud.playerEnergy}%
          </span>
        </div>
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full transition-all duration-150"
            style={{
              width: `${hud.playerEnergy}%`,
              backgroundColor: energyReady ? player.specialColor : '#f59e0b',
            }}
          />
        </div>
      </div>

      {/* Rival Stamina & Energy */}
      <div
        className={`hidden sm:block absolute bg-[#081018]/88 border border-white/15 rounded-lg ${
          isCompactLandscape
            ? 'w-32 p-1.5 top-[3.8rem] right-[max(0.75rem,env(safe-area-inset-right))]'
            : touchMode
              ? 'w-40 sm:w-44 p-2 top-[4.6rem] right-4'
              : 'w-40 sm:w-44 p-2 bottom-4 right-4'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1">
          <span className="font-mono-nums text-slate-300">{hud.aiStamina}%</span>
          <span className="font-semibold text-white">{rival.shortName}</span>
        </div>
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden mb-1.5">
          <div
            className="h-full bg-sky-400 transition-all duration-150 ml-auto"
            style={{ width: `${hud.aiStamina}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] mb-1">
          <span className="font-mono-nums text-slate-200">{hud.aiEnergy}%</span>
          <span className="text-slate-400">Special Lawan</span>
        </div>
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-rose-500 transition-all duration-150 ml-auto"
            style={{ width: `${hud.aiEnergy}%` }}
          />
        </div>
      </div>

      {/* Desktop Keyboard Legend */}
      {!touchMode && (
        <div className="hidden lg:flex pointer-events-none absolute top-[4.65rem] right-4 items-center gap-2 text-[11px] text-slate-400">
          <span>Gerak: WASD / Panah</span>
          <span aria-hidden="true">·</span>
          <span>Kamera: C</span>
          {hud.playerCanHit && hud.rallyState === 'rally' && (
            <>
              <span aria-hidden="true">·</span>
              <span className={hud.playerNextIsBackhand ? 'text-sky-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                {hud.playerNextIsBackhand ? 'Backhand' : 'Forehand'}
              </span>
            </>
          )}
        </div>
      )}

      {/* Touch Mode: Analog Joystick + Ergonomic Thumb Buttons */}
      {touchMode ? (
        <TouchControls
          energyReady={energyReady}
          specialColor={player.specialColor}
          compact={isCompactLandscape}
          onMove={onTouchMove}
          onShot={onShot}
        />
      ) : (
        /* Desktop Collapsible Bottom Center Shot Control Dock */
        <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="px-2.5 py-0.5 rounded-t-md bg-[#081018]/90 border border-b-0 border-white/15 text-[10px] font-medium text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3 h-3" /> Sembunyikan Kontrol
              </>
            ) : (
              <>
                <ChevronUp className="w-3 h-3" /> Tampilkan Kontrol
              </>
            )}
          </button>

          {dockOpen && (
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 rounded-lg bg-[#081018]/92 border border-white/15 shadow-xl">
              <button
                type="button"
                onClick={() => onShot('smash')}
                className="px-3 sm:px-3.5 py-2 rounded-md bg-rose-600/90 hover:bg-rose-500 active:scale-95 transition-all text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Smash <span className="font-mono-nums opacity-80 ml-0.5">[J]</span>
              </button>
              <button
                type="button"
                onClick={() => onShot('clear')}
                className="px-3 sm:px-3.5 py-2 rounded-md bg-sky-700/90 hover:bg-sky-600 active:scale-95 transition-all text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Clear <span className="font-mono-nums opacity-80 ml-0.5">[K]</span>
              </button>
              <button
                type="button"
                onClick={() => onShot('drop')}
                className="px-3 sm:px-3.5 py-2 rounded-md bg-teal-700/90 hover:bg-teal-600 active:scale-95 transition-all text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Drop <span className="font-mono-nums opacity-80 ml-0.5">[L]</span>
              </button>
              <button
                type="button"
                onClick={() => onShot('drive')}
                className="px-3 sm:px-3.5 py-2 rounded-md bg-cyan-700/90 hover:bg-cyan-600 active:scale-95 transition-all text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Drive <span className="font-mono-nums opacity-80 ml-0.5">[I]</span>
              </button>
              <button
                type="button"
                onClick={() => onShot('net')}
                className="px-3 sm:px-3.5 py-2 rounded-md bg-slate-700/90 hover:bg-slate-600 active:scale-95 transition-all text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Net <span className="font-mono-nums opacity-80 ml-0.5">[U]</span>
              </button>
              <button
                type="button"
                onClick={() => onShot('special')}
                disabled={!energyReady}
                className={`px-3 sm:px-4 py-2 rounded-md text-xs font-bold whitespace-nowrap flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  energyReady
                    ? 'bg-amber-400 hover:bg-amber-300 text-[#081018] active:scale-95'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Special <span className="font-mono-nums opacity-80">[E]</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
