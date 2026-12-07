// The dashboard is now the only default tracking workspace. Keep the
// historical npm:test-tracker-studio entrypoint, but validate the real
// first-use / measurement / recovery flow instead of obsolete Setup/Monitor tabs.
import { startQASnapshot } from './qa-snapshot-server.mjs';

const snapshot = process.env.SMOKE_URL ? null : await startQASnapshot({
  snapshotName:'qa-snapshot-tracker-dashboard-' + process.pid,
});
process.env.SMOKE_URL ||= snapshot.base;
process.env.QA_WIDTH ||= '390';
process.env.QA_THEME ||= 'dark';
try {
  await import('./qa-tracker-dashboard.mjs');
} finally {
  await snapshot?.close();
}
