import { useState } from 'react';
import { Activity, ArrowLeft, ArrowUpRight, Check, Clock3, Copy, FileDown, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { TrackerSession } from '../lib/trackerSessions';
import { encodeTrackerSession } from '../lib/trackerBackup';
import { ScrollView } from './ScrollView';

function downloadRun(run: TrackerSession) {
  const url=URL.createObjectURL(new Blob([encodeTrackerSession(run)],{type:'application/json'}));
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download='decarboxulator-run-'+run.id.slice(0,24)+'.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function RunLibraryRow({run,active,onInspect}:{
  run:TrackerSession;active:boolean;onInspect:()=>void;
}) {
  return <div className="saved-library-row" data-selected={active} data-kind="tracker">
    <button type="button" className="saved-library-row-main" onClick={onInspect}
      aria-label={'Inspect tracker run '+run.title}>
      <span className="saved-library-row-icon"><Activity size={15} strokeWidth={1.8}/></span>
      <span className="saved-library-row-copy">
        <strong>{run.title}</strong>
        <span className="saved-library-row-result">{run.readings.length} {run.readings.length===1?'reading':'readings'}</span>
        <small>Tracker run · {run.status} · {new Date(run.updatedAt).toLocaleDateString()}</small>
      </span>
      <ArrowUpRight size={15} aria-hidden="true"/>
    </button>
  </div>;
}

export function RunLibraryInspector({run,onClose,onAction,message}:{
  run:TrackerSession;
  onClose:()=>void;
  onAction:(operation:'clone'|'delete'|'complete'|'reopen',id:string)=>Promise<void>;
  message:(value:string)=>void;
}) {
  const [confirmDelete,setConfirmDelete]=useState(false);
  const href='/tools/decarb-tracker?session='+encodeURIComponent(run.id);
  return <div className="saved-library-inspector">
    <div className="saved-library-inspector-toolbar">
      <button className="saved-library-back" type="button" onClick={onClose}><ArrowLeft size={15}/> Library</button>
      <span>Tracker run details</span>
    </div>
    <ScrollView className="saved-library-inspector-scroll" viewportLabel="Saved tracker run details">
      <div className="saved-library-record-heading">
        <span className="saved-library-kicker">Tracker / {run.status}</span>
        <h3>{run.title}</h3>
        <span className="saved-library-date"><Clock3 size={12}/> Created {new Date(run.createdAt).toLocaleString()}</span>
      </div>
      <section className="saved-library-result-panel" aria-label="Tracker run">
        <span>Recorded measurements</span>
        <strong>{run.readings.length}</strong>
        <small>Preserved in your on-device run history, including timestamps and annotations.</small>
        <a className="saved-library-primary" href={href}>
          <Play size={15}/> Open in tracker <ArrowUpRight size={14}/>
        </a>
      </section>
      <div className="saved-library-section-title"><span>Run details</span></div>
      <div className="saved-library-properties">
        <div><span>Status</span><p>{run.status}</p></div>
        <div><span>Notes</span><p>{run.notes||'No notes added'}</p></div>
        <div><span>Last updated</span><p>{new Date(run.updatedAt).toLocaleString()}</p></div>
        <div><span>Latest weight</span><p>{run.readings.length?run.readings.at(-1)?.weightG+' g':'No measurements'}</p></div>
      </div>
      <div className="saved-run-actions">
        <button type="button" className="saved-library-small" onClick={()=>{
          try { downloadRun(run);message('Run exported as JSON.'); }
          catch {message('Unable to export this run.');}
        }}><FileDown size={14}/> Export run</button>
        <button type="button" className="saved-library-small" onClick={()=>void onAction('clone',run.id)}>
          <Copy size={14}/> Copy setup
        </button>
        {run.status==='completed'
          ? <button type="button" className="saved-library-small" onClick={()=>void onAction('reopen',run.id)}>
              <RotateCcw size={14}/> Reopen
            </button>
          : run.readings.length>0 && <button type="button" className="saved-library-small"
              onClick={()=>void onAction('complete',run.id)}>
              <Check size={14}/> Complete
            </button>}
      </div>
      <div className="saved-library-danger">
        {confirmDelete?<div className="saved-library-confirm">
          <strong>Delete this run and every recorded measurement?</strong>
          <p>This cannot be undone here. Export a backup before deleting.</p>
          <div>
            <button type="button" className="saved-library-small" onClick={()=>setConfirmDelete(false)}>Cancel</button>
            <button type="button" className="saved-library-destructive"
              onClick={()=>void onAction('delete',run.id)}>Delete run</button>
          </div>
        </div>:<button type="button" className="saved-library-small" onClick={()=>setConfirmDelete(true)}>
          <Trash2 size={14}/> Delete run
        </button>}
      </div>
    </ScrollView>
  </div>;
}
