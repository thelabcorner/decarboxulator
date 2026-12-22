import { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { useDialogFocus } from '../lib/useDialogFocus';
import { AGENT_ACCESS_EVENT, readAgentAccess, writeAgentAccess } from '../lib/agent/settings';
import './AgentSettingsDialog.css';

/** Mounted only while open, so the stored preference is read on the client without a hydration mismatch. */
export function AgentSettingsDialog({ onClose }: { onClose: () => void }) {
  const ref = useDialogFocus<HTMLElement>(true, onClose);
  const [enabled, setEnabled] = useState(readAgentAccess);

  useEffect(() => {
    const sync = () => setEnabled(readAgentAccess());
    window.addEventListener(AGENT_ACCESS_EVENT, sync);
    return () => window.removeEventListener(AGENT_ACCESS_EVENT, sync);
  }, []);

  return <div className="tool-search-layer agent-settings-layer">
    <button type="button" className="tool-search-backdrop" aria-label="Close settings" onClick={onClose}/>
    <section ref={ref} className="agent-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="agent-settings-heading">
      <div className="agent-settings-header">
        <span className="agent-settings-mark"><Bot size={16}/></span>
        <h2 id="agent-settings-heading">Settings</h2>
        <button type="button" className="agent-settings-close" aria-label="Close settings" data-dialog-initial onClick={onClose}><X size={16}/></button>
      </div>
      <div className="agent-settings-body">
        <div className="agent-settings-row">
          <div className="agent-settings-copy">
            <strong id="agent-access-label">Browser agent access</strong>
            <p id="agent-access-hint">
              Lets browser agents on this page read your saved calculations, tracker sessions, mixed-sample records, and stored calculator inputs.
              Calculators still run when this is off, using only the values an agent supplies. These tools only read: they never write, save, or export anything.
            </p>
          </div>
          <label className="agent-settings-switch">
            <input type="checkbox" role="switch" aria-labelledby="agent-access-label" aria-describedby="agent-access-hint"
              checked={enabled} onChange={event => { writeAgentAccess(event.target.checked); setEnabled(event.target.checked); }}/>
            <span>{enabled ? 'On' : 'Off'}</span>
          </label>
        </div>
      </div>
    </section>
  </div>;
}
