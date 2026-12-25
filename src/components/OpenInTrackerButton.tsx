import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { storeTrackerHandoff, type TrackerHandoffResult } from '../lib/trackerHandoff';
import { getTool } from '../lib/site';

/**
 * Confirmation action for the formulation to tracker handoff. On success it
 * stores a one-time payload for the tracker route, which creates a fresh
 * unstarted draft. Unsupported formulations explain why instead of hiding.
 */
export function OpenInTrackerButton({ handoff }: { handoff: TrackerHandoffResult }) {
  const trackerPath = getTool('tracker').path;
  const [storageError, setStorageError] = useState(false);
  if (!handoff.ok) return <div className="tracker-handoff">
    <button type="button" className="action-button action-button-secondary" disabled>
      <ArrowUpRight size={15} aria-hidden="true"/> Open in Progress Tracker</button>
    <p className="fine-print">{handoff.reason}</p>
  </div>;
  return <div className="tracker-handoff">
    <a className="action-button action-button-secondary" href={trackerPath}
      onClick={event => {
        if (!storeTrackerHandoff(handoff.payload)) {
          event.preventDefault();
          setStorageError(true);
        } else {
          setStorageError(false);
        }
      }}>
      <ArrowUpRight size={15} aria-hidden="true"/> Open in Progress Tracker</a>
    <p className="fine-print">Creates a fresh, unstarted tracker draft with the starting acid and other starting mass filled in. Enter the vessel tare and readings in the tracker. Existing runs are not overwritten; if another run is recording, switching to the new draft pauses it with its readings preserved, as when switching runs in the tracker.</p>
    {storageError&&<p className="fine-print" role="alert">The browser could not store this one-time handoff, so the tracker was not opened. Open the tracker manually and enter the setup.</p>}
  </div>;
}
