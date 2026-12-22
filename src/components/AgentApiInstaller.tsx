import { useEffect } from 'react';
import { installDecarboxulatorAgent } from '../lib/agent/api';

/** Client-only after hydration: exposes window.DecarboxulatorAgent. Renders nothing. */
export function AgentApiInstaller() {
  useEffect(() => {
    installDecarboxulatorAgent();
  }, []);
  return null;
}
