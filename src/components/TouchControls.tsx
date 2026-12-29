import { useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { ShotType } from '../game/types';

interface TouchControlsProps {
  energyReady: boolean;
  specialColor: string;
  compact?: boolean;
  onMove: (x: number, z: number) => void;
  onShot: (type: ShotType) => void;
}

const JOYSTICK_RADIUS = 46;

export function TouchControls({
  energyReady,
  specialColor,
  compact = false,
  onMove,
  onShot,
}: TouchControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const scale = rect.width / 124 || 1;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (clientX - cx) / scale;
    let dy = (clientY - cy) / scale;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_RADIUS) {
      dx = (dx / dist) * JOYSTICK_RADIUS;
      dy = (dy / dist) * JOYSTICK_RADIUS;
    }
    setKnob({ x: dx, y: dy });

    const normX = dx / JOYSTICK_RADIUS;
    const normZ = dy / JOYSTICK_RADIUS;
    const mag = Math.hypot(normX, normZ);
    if (mag < 0.08) {
      onMove(0, 0);
    } else {
      onMove(normX, normZ);
    }
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateFromClient(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const fireShot = (e: React.PointerEvent<HTMLButtonElement>, type: ShotType) => {
    e.stopPropagation();
    e.preventDefault();
    if (navigator.vibrate) {
      navigator.vibrate(type === 'smash' || type === 'special' ? 22 : 10);
    }
    onShot(type);
  };

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-7 touch-none select-none ${
        compact ? 'pb-[max(0.65rem,env(safe-area-inset-bottom))]' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6'
      }`}
    >
      {/* Left Thumb: 360° Analog Virtual Joystick */}
      <div
        ref={baseRef}
        role="application"
        aria-label="Joystick gerak"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyEnd}
        onPointerCancel={handleJoyEnd}
        className={`pointer-events-auto relative w-[124px] h-[124px] rounded-full border-2 flex items-center justify-center touch-none transition-colors ${
          compact ? 'scale-[0.86] origin-bottom-left' : ''
        } ${
          active
            ? 'bg-[#081018]/70 border-emerald-400/75'
            : 'bg-[#081018]/50 border-white/25'
        }`}
      >
        {/* Subtle cardinal direction ticks */}
        <span className="absolute top-2 text-[10px] text-white/40 pointer-events-none">▲</span>
        <span className="absolute bottom-2 text-[10px] text-white/40 pointer-events-none">▼</span>
        <span className="absolute left-2.5 text-[10px] text-white/40 pointer-events-none">◀</span>
        <span className="absolute right-2.5 text-[10px] text-white/40 pointer-events-none">▶</span>

        {/* Thumb nub */}
        <div
          className={`w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none transition-colors ${
            active
              ? 'bg-emerald-500/90 border-emerald-200'
              : 'bg-white/25 border-white/55'
          }`}
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>

      {/* Right Thumb: Ergonomic Multi-Touch Shot Cluster */}
      <div
        className={`pointer-events-auto relative w-[232px] h-[182px] touch-none ${
          compact ? 'scale-[0.82] origin-bottom-right' : ''
        }`}
      >
        {/* Special (top-middle-left) */}
        <button
          type="button"
          onPointerDown={(e) => {
            if (!energyReady) return;
            fireShot(e, 'special');
          }}
          disabled={!energyReady}
          aria-label="Jurus Spesial"
          className="absolute top-0 left-[68px] w-[50px] h-[50px] rounded-full border-2 flex flex-col items-center justify-center text-[9px] font-extrabold tracking-tight transition-transform active:scale-90 disabled:opacity-35 touch-none cursor-pointer"
          style={
            energyReady
              ? {
                  backgroundColor: specialColor,
                  borderColor: '#ffffff',
                  color: '#081018',
                }
              : {
                  backgroundColor: 'rgba(8,16,24,0.65)',
                  borderColor: 'rgba(255,255,255,0.2)',
                  color: '#cbd5e1',
                }
          }
        >
          <Zap className="w-3.5 h-3.5" />
          <span className="leading-none mt-0.5">SPCL</span>
        </button>

        {/* Clear (top-right) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'clear')}
          aria-label="Pukulan Clear"
          className="absolute top-0 right-[6px] w-[52px] h-[52px] rounded-full bg-sky-600/85 active:bg-sky-500 border-2 border-sky-200/70 text-white text-[10px] font-extrabold tracking-tight flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          CLEAR
        </button>

        {/* Drive (mid-left, flat straight shot) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'drive')}
          aria-label="Pukulan Drive"
          className="absolute top-[56px] left-[16px] w-[50px] h-[50px] rounded-full bg-cyan-600/85 active:bg-cyan-500 border-2 border-cyan-200/75 text-white text-[10px] font-extrabold tracking-tight flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          DRIVE
        </button>

        {/* Lift (mid-center, raise shuttle high from net to backcourt) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'lift')}
          aria-label="Pukulan Lift Angkat Belakang"
          className="absolute top-[58px] left-[86px] w-[50px] h-[50px] rounded-full bg-indigo-600/85 active:bg-indigo-500 border-2 border-indigo-200/75 text-white text-[10px] font-extrabold tracking-tight flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          LIFT
        </button>

        {/* Net (bottom-left) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'net')}
          aria-label="Pukulan Net"
          className="absolute bottom-0 left-0 w-12 h-12 rounded-full bg-slate-700/85 active:bg-slate-600 border-2 border-slate-300/60 text-white text-[10px] font-extrabold tracking-tight flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          NET
        </button>

        {/* Drop (bottom-middle) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'drop')}
          aria-label="Pukulan Drop"
          className="absolute bottom-0 left-[72px] w-[50px] h-[50px] rounded-full bg-teal-600/85 active:bg-teal-500 border-2 border-teal-200/70 text-white text-[10px] font-extrabold tracking-tight flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          DROP
        </button>

        {/* Primary Big SMASH Button (bottom-right thumb sweet spot) */}
        <button
          type="button"
          onPointerDown={(e) => fireShot(e, 'smash')}
          aria-label="Pukulan Smash"
          className="absolute bottom-0 right-0 w-[68px] h-[68px] rounded-full bg-rose-600/95 active:bg-rose-500 border-2 border-rose-200 text-white text-xs font-extrabold tracking-wide shadow-lg flex items-center justify-center active:scale-90 transition-transform touch-none cursor-pointer"
        >
          SMASH
        </button>
      </div>
    </div>
  );
}
