import { useEffect, useState } from 'react';

/**
 * Global "Pause motion" preference for decorative artwork animation.
 * Default OFF: decorative animation plays continuously. Opting in pauses
 * every affected surface and persists on this device. This never forces
 * motion: a user's prefers-reduced-motion setting is honored separately by
 * consumers and always wins over this preference.
 */
export const PAUSE_MOTION_KEY = 'decarboxulator-v4:pause-motion';
export const PAUSE_MOTION_EVENT = 'decarboxulator:pause-motion-changed';

/**
 * A choice made this page view wins even when storage is unavailable, so a
 * pause request is never silently ignored. Persistence across reloads
 * needs storage. Mirrors the browser-agent access preference.
 */
let sessionOverride: boolean | null = null;

export function readPauseMotion(): boolean {
  if (sessionOverride !== null) return sessionOverride;
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(PAUSE_MOTION_KEY) === 'paused';
  } catch {
    return false;
  }
}

export function writePauseMotion(paused: boolean): void {
  sessionOverride = paused;
  if (typeof window !== 'undefined') {
    try {
      if (paused) window.localStorage.setItem(PAUSE_MOTION_KEY, 'paused');
      else window.localStorage.removeItem(PAUSE_MOTION_KEY);
    } catch {
      // The session override above still applies for this page view.
    }
    window.dispatchEvent(new Event(PAUSE_MOTION_EVENT));
  }
}

/** Live "Pause motion" state. Also mirrors it onto <html data-pause-motion>
 * so CSS animation surfaces can honor the same choice. */
export function usePauseMotion(): boolean {
  const [paused, setPaused] = useState(readPauseMotion);
  useEffect(() => {
    const sync = () => setPaused(readPauseMotion());
    sync();
    window.addEventListener(PAUSE_MOTION_EVENT, sync);
    return () => window.removeEventListener(PAUSE_MOTION_EVENT, sync);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.pauseMotion = paused ? 'true' : 'false';
  }, [paused]);
  return paused;
}
