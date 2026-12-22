/**
 * In-memory, read-only snapshot of mounted calculator workspaces. Nothing here is
 * persisted, and nothing writes back: the agent API only reads these snapshots.
 * Keyed by workspace storage id (e.g. "conversion"), not by route.
 */
export interface WorkspaceSnapshot {
  readonly values: Readonly<Record<string, string>>;
  readonly ready: boolean;
}

/** localStorage prefix for persisted calculator inputs. Shared with useCalculatorWorkspace. */
export const WORKSPACE_STORAGE_PREFIX = 'decarboxulator-v4:workspace:';

const mounted = new Map<string, WorkspaceSnapshot>();

/**
 * Publishes a snapshot and returns a cleanup. Cleanup removes only the snapshot it
 * published, so an unmount that races a remount cannot delete the newer entry.
 */
export function publishAgentWorkspace(key: string, snapshot: WorkspaceSnapshot): () => void {
  mounted.set(key, snapshot);
  return () => {
    if (mounted.get(key) === snapshot) mounted.delete(key);
  };
}

export function readAgentWorkspace(key: string): WorkspaceSnapshot | null {
  const snapshot = mounted.get(key);
  return snapshot ? { values: { ...snapshot.values }, ready: snapshot.ready } : null;
}
