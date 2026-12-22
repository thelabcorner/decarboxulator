/**
 * Browser agent access preference. Enabled by default; the user can opt out in
 * Settings. Opting out blocks reads of saved calculations, tracker sessions,
 * mixed-sample records, and stored workspace inputs. Pure calculations that use
 * only values passed in by the caller remain available.
 */
export const AGENT_ACCESS_KEY = 'decarboxulator-v4:agent-access';
export const AGENT_ACCESS_EVENT = 'decarboxulator:agent-access-changed';

/**
 * A choice made this page view wins even when storage is unavailable, so an
 * opt-out is never silently ignored. Persistence across reloads needs storage.
 */
let sessionOverride: boolean | null = null;

export function readAgentAccess(): boolean {
  if (sessionOverride !== null) return sessionOverride;
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(AGENT_ACCESS_KEY) !== 'disabled';
  } catch {
    // Storage-restricted browsers keep the documented default.
    return true;
  }
}

export function writeAgentAccess(enabled: boolean): void {
  sessionOverride = enabled;
  if (typeof window === 'undefined') return;
  try {
    if (enabled) window.localStorage.removeItem(AGENT_ACCESS_KEY);
    else window.localStorage.setItem(AGENT_ACCESS_KEY, 'disabled');
  } catch {
    // The session override above still applies for this page view.
  }
  window.dispatchEvent(new Event(AGENT_ACCESS_EVENT));
}
