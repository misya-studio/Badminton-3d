import { useEffect, useState } from 'react';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface OrientationWithLock {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
  unlock?: () => void;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

export async function enterFullscreenAndLandscape(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  let entered = isFullscreenActive();

  try {
    if (!entered) {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        entered = true;
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        entered = true;
      }
    }
  } catch {
    // Fullscreen can be blocked by browser policies (e.g. some iOS iframes).
  }

  try {
    const orientation = window.screen?.orientation as OrientationWithLock | undefined;
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is only supported on installed PWAs / fullscreen Android browsers.
  }

  return entered;
}

export async function exitFullscreenAndUnlock(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    const orientation = window.screen?.orientation as OrientationWithLock | undefined;
    orientation?.unlock?.();
  } catch {
    // Ignore unsupported unlock.
  }
  try {
    if (doc.fullscreenElement && doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors.
  }
}

export function useViewportFlags() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [isPortrait, setIsPortrait] = useState<boolean>(() => isPortraitViewport());
  const [isCompactLandscape, setIsCompactLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth > window.innerHeight && window.innerHeight <= 520
      : false,
  );

  useEffect(() => {
    const sync = () => {
      setIsFullscreen(isFullscreenActive());
      const portrait = isPortraitViewport();
      setIsPortrait(portrait);
      setIsCompactLandscape(!portrait && window.innerHeight <= 520);
    };
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  return { isFullscreen, isPortrait, isCompactLandscape };
}
