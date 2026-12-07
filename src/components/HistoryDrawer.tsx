import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bookmark, Check, ChevronRight, Clock3, Download,
  FileDown, FileUp, FolderOpen, Heart, Pencil, RotateCcw, Search,
  Tag, Trash2, X,
} from 'lucide-react';
import {
  clearCalculationHistory, filterCalculations,
  MAX_CALCULATIONS, removeCalculation, restoreCalculations,
  updateCalculation, useCalculationHistory,
  type CalculationSort, type SavedCalculation,
} from '../lib/history';
import { calculationLibraryCounts } from '../lib/history';
import { cloneUnifiedRun, deleteUnifiedRun, encodeUnifiedLibrary, importUnifiedLibrary,
  readUnifiedLibrary, setUnifiedRunStatus } from '../lib/unifiedLibrary';
import type { TrackerSession } from '../lib/trackerSessions';
import { RunLibraryInspector, RunLibraryRow } from './UnifiedRunLibrary';
import { useDialogFocus } from '../lib/useDialogFocus';
import { ScrollView } from './ScrollView';
import { CompactSelect } from './CompactSelect';
import './SavedLibrary.css';

function dateLabel(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(timestamp);
}
async function downloadLibrary() {
  await calculationLibraryCounts(); // Complete legacy migration before snapshotting both record stores.
  const content=encodeUnifiedLibrary(await readUnifiedLibrary());
  if(new TextEncoder().encode(content).byteLength>64*1024*1024)
    throw new Error('The full backup exceeds 64 MB. Export tracker runs separately.');
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'decarboxulator-library-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LibraryRow({ record, active, onInspect }: {
  record: SavedCalculation; active: boolean;
  onInspect: () => void;
}) {
  return <div className="saved-library-row" data-selected={active}>
    <button type="button" className="saved-library-row-main" onClick={onInspect}
      aria-label={'Inspect ' + record.name}>
      <span className="saved-library-row-icon"><Bookmark size={15} strokeWidth={1.8}/></span>
      <span className="saved-library-row-copy">
        <strong>{record.name}</strong>
        <span className="saved-library-row-result">{record.result}</span>
        <small>{record.tool}<span aria-hidden="true"> · </span>{dateLabel(record.updatedAt)}</small>
      </span>
      <ChevronRight size={15} className="saved-library-row-chevron" aria-hidden="true"/>
    </button>
  </div>;
}

function Inspector({ record, onClose, onRemove, onUpdate, message }: {
  record: SavedCalculation; onClose: () => void;
  onRemove: (record: SavedCalculation) => void;
  onUpdate: (record: SavedCalculation, patch: {name?:string;note?:string;tags?:string[]}) => Promise<boolean>;
  message: (text: string) => void;
}) {
  const [name, setName] = useState(record.name);
  const [note, setNote] = useState(record.note);
  const [tags, setTags] = useState(record.tags.join(', '));
  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function commitEdit() {
    if (!name.trim()) { message('Enter a name before saving.'); return; }
    if(await onUpdate(record, { name, note, tags: tags.split(',') })) setEditing(false);
  }
  return <div className="saved-library-inspector">
    <div className="saved-library-inspector-toolbar">
      <button className="saved-library-back" type="button" onClick={onClose}><ArrowLeft size={15}/> Library</button>
      <span>Calculation details</span>
    </div>
    <ScrollView className="saved-library-inspector-scroll" viewportLabel="Saved calculation details">
      <div className="saved-library-record-heading">
        <span className="saved-library-kicker">{record.tool}</span>
        <h3>{record.name}</h3>
        <span className="saved-library-date"><Clock3 size={12}/> Saved {dateLabel(record.savedAt)}</span>
      </div>
      <section className="saved-library-result-panel" aria-label="Saved result">
        <span>Calculated result</span>
        <strong>{record.result}</strong>
        <small>Values are restored from the saved input link.</small>
        <a className="saved-library-primary" href={record.url}>
          <RotateCcw size={15}/> Load in calculator <ArrowUpRight size={14}/>
        </a>
      </section>
      <div className="saved-library-section-title">
        <span>Record details</span>
        {!editing ? <button type="button" className="saved-library-small" onClick={() => setEditing(true)}>
          <Pencil size={13}/> Edit
        </button> : null}
      </div>
      {editing ? <form className="saved-library-edit" onSubmit={event => {event.preventDefault();void commitEdit();}}>
        <label htmlFor="library-record-name">Name</label>
        <input id="library-record-name" value={name} maxLength={100} onChange={e => setName(e.target.value)} required/>
        <label htmlFor="library-record-tags">Tags <small>Comma separated, up to 10</small></label>
        <input id="library-record-tags" value={tags} maxLength={310} onChange={e => setTags(e.target.value)} placeholder="Experiment, Batch A"/>
        <label htmlFor="library-record-note">Notes</label>
        <textarea id="library-record-note" value={note} maxLength={1500} rows={5}
          onChange={e => setNote(e.target.value)} placeholder="Add observations or a reference for this calculation."/>
        <div className="saved-library-edit-actions">
          <button type="button" className="saved-library-small" onClick={() => setEditing(false)}>Cancel</button>
          <button type="submit" className="saved-library-primary"><Check size={14}/> Save changes</button>
        </div>
      </form> : <div className="saved-library-properties">
        <div><span>Notes</span><p>{record.note || 'No notes added'}</p></div>
        <div><span>Tags</span><div className="saved-library-tags">
          {record.tags.length ? record.tags.map(tag => <span key={tag}><Tag size={11}/>{tag}</span>) : <small>No tags</small>}
        </div></div>
        <div><span>Updated</span><p>{dateLabel(record.updatedAt)}</p></div>
      </div>}
      <div className="saved-library-danger">
        {confirmRemove ? <div className="saved-library-confirm">
          <strong>Delete this calculation?</strong>
          <p>You can undo the deletion until the library closes.</p>
          <div><button type="button" className="saved-library-small" onClick={() => setConfirmRemove(false)}>Cancel</button>
          <button type="button" className="saved-library-destructive" onClick={() => onRemove(record)}>Delete</button></div>
        </div> : <button type="button" className="saved-library-small" onClick={() => setConfirmRemove(true)}>
          <Trash2 size={14}/> Delete calculation
        </button>}
      </div>
    </ScrollView>
  </div>;
}

export function HistoryDrawer({ open, onClose, requestedId }: {
  open: boolean; onClose: () => void; requestedId?: string | null;
}) {
  const entries = useCalculationHistory();
  const dialogRef = useDialogFocus<HTMLElement>(open, onClose);
  const importRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [tool, setTool] = useState('all');
  const [sort, setSort] = useState<CalculationSort>('recent');
  const [selectedId, setSelectedId] = useState<string | null>(requestedId ?? null);
  const [showDetail, setShowDetail] = useState(Boolean(requestedId));
  const [confirmClear, setConfirmClear] = useState(false);
  const [removed, setRemoved] = useState<SavedCalculation[]>([]);
  const [notice, setNotice] = useState('');
  const [runs,setRuns] = useState<TrackerSession[]>([]);
  const [scope,setScope] = useState<'all'|'calculations'|'runs'>('all');
  const [selectedRunId,setSelectedRunId] = useState<string|null>(null);
  const [limit,setLimit] = useState(160);

  useEffect(()=>{
    if(!open)return;
    let disposed=false;
    const refresh=()=>{
      void readUnifiedLibrary().then(snapshot=>{
        if(!disposed)setRuns(snapshot.sessions);
      }).catch(error=>{
        if(!disposed)setNotice(error instanceof Error?error.message:'Could not read tracker runs.');
      });
    };
    refresh();
    window.addEventListener('decarboxulator:library-changed',refresh);
    let channel:BroadcastChannel|null=null;
    try {
      channel=new BroadcastChannel('decarboxulator-v4:library');
      channel.onmessage=refresh;
    }catch{/* Browser does not support BroadcastChannel */}
    return ()=>{
      disposed=true;
      window.removeEventListener('decarboxulator:library-changed',refresh);
      channel?.close();
    };
  },[open]);


  const toolNames = useMemo(() => [...new Set(entries.map(entry => entry.tool))].sort(), [entries]);
  const visible = useMemo(() => filterCalculations(entries, {query, tool, sort}),
    [entries, query, tool, sort]);
  const selected = entries.find(entry => entry.id === selectedId) ?? null;
  const selectedRun = runs.find(run=>run.id===selectedRunId)??null;
  const visibleItems=useMemo(()=>{
    const q=query.trim().toLowerCase();
    const calculations=(scope==='runs'?[]:visible).map(record=>({
      type:'calculation' as const,id:record.id,name:record.name,tool:record.tool,
      updatedAt:record.updatedAt,record,
    }));
    const sessions=(scope==='calculations'||tool!=='all'?[]:runs)
      .filter(run=>!q||[run.title,run.notes,run.status,run.fields.cannabinoid??'THCa']
        .some(value=>value.toLowerCase().includes(q)))
      .map(record=>({type:'run' as const,id:record.id,name:record.title,tool:'Tracker',
        updatedAt:record.updatedAt,record}));
    const items=[...calculations,...sessions];
    items.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name)
      :sort==='tool'?a.tool.localeCompare(b.tool)||b.updatedAt-a.updatedAt
        :sort==='oldest'?a.updatedAt-b.updatedAt:b.updatedAt-a.updatedAt);
    return items;
  },[visible,runs,scope,tool,query,sort]);
  async function runAction(operation:'clone'|'delete'|'complete'|'reopen',id:string) {
    try {
      if(operation==='delete') await deleteUnifiedRun(id);
      else if(operation==='clone') {
        const result=await cloneUnifiedRun(id);
        setSelectedRunId(result.sessions[0]?.id??id);
      } else await setUnifiedRunStatus(id,operation==='complete'?'completed':'paused');
      const next=await readUnifiedLibrary();
      setRuns(next.sessions);
      if(operation==='delete'){setSelectedRunId(null);setShowDetail(false);}
      setNotice(operation==='delete'?'Run deleted.':operation==='clone'
        ?'Setup copied into a separate run.':'Run status updated.');
    }catch(error){
      setNotice(error instanceof Error?error.message:'Unable to change this run.');
    }
  }

  async function update(record: SavedCalculation, patch: {name?:string;note?:string;tags?:string[]}) {
    const succeeded=await updateCalculation(record.id,patch);
    setNotice(succeeded ? 'Changes saved.' : 'Could not save changes on this device.');
    return succeeded;
  }
  async function remove(record: SavedCalculation) {
    if (await removeCalculation(record.id)) {
      setRemoved(prev => [record, ...prev]);
      setNotice('Calculation deleted. Undo is available.');
      setShowDetail(false);
      setSelectedId(null);
    } else setNotice('Could not delete this calculation.');
  }
  async function clear() {
    const backup = [...entries];
    if (await clearCalculationHistory()) {
      setRemoved(backup);
      setNotice(backup.length + ' calculations deleted. Undo is available.');
      setShowDetail(false); setSelectedId(null); setConfirmClear(false);
    } else setNotice('Could not clear the library.');
  }
  async function undo() {
    // Restore as one IndexedDB transaction, rather than racing separate writes.
    const ok = await restoreCalculations(removed);
    if (ok) {setRemoved([]); setNotice('Calculations restored.');}
    else setNotice('Some records could not be restored; export your library before retrying.');
  }
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error('Choose a JSON file smaller than 64 MB.');
      const result = await importUnifiedLibrary(await file.text());
      setRuns((await readUnifiedLibrary()).sessions);
      setNotice(result.calculations||result.sessions
        ?result.calculations+' calculations and '+result.sessions+' runs imported.'
        :'No new records to import.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Import failed.');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  }

  if (!open) return null;
  return <>
    <button className="saved-library-backdrop" aria-label="Close saved calculations" type="button" onClick={onClose}/>
    <aside ref={dialogRef} className="saved-library-dialog" data-show-detail={showDetail}
      role="dialog" aria-modal="true" aria-labelledby="saved-library-title">
      <div className="saved-library-header">
        <div><span className="saved-library-kicker"><FolderOpen size={13}/> Workspace / Library</span>
          <h2 id="saved-library-title">Saved library</h2>
          <p>{(entries.length+runs.length).toLocaleString()} of {MAX_CALCULATIONS.toLocaleString()} records · {entries.length} calculations · {runs.length} runs</p>
        </div>
        <button className="saved-library-icon-button" data-dialog-initial type="button"
           aria-label="Close saved library" onClick={onClose}><X size={17}/></button>
      </div>
      <div className="saved-library-actions">
        <button type="button" className="saved-library-small" onClick={() => void downloadLibrary()
          .then(()=>setNotice('Complete library exported.'))
          .catch(error=>setNotice(error instanceof Error?error.message:'Export unavailable.'))}
          disabled={!entries.length&&!runs.length}><FileDown size={14}/> Export all</button>
        <button type="button" className="saved-library-small" onClick={() => importRef.current?.click()}>
          <FileUp size={14}/> Import</button>
        <input hidden ref={importRef} type="file" tabIndex={-1} accept=".json,application/json"
          aria-label="Import saved library from JSON" onChange={e => void importFile(e.target.files?.[0])}/>
        <span className="saved-library-actions-spacer"/>
        <button type="button" className="saved-library-small" disabled={!entries.length}
          onClick={() => setConfirmClear(value => !value)}><Trash2 size={14}/> Clear calculations</button>
      </div>
      {confirmClear && <div className="saved-library-clear-confirm" role="group" aria-label="Confirm clear library">
        <span>Delete all {entries.length} saved calculations?</span>
        <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
        <button type="button" onClick={clear}>Delete all</button>
      </div>}
      {(notice || removed.length > 0) && <div className="saved-library-feedback" role="status">
        <span>{notice}</span>{removed.length ? <button type="button" onClick={undo}><RotateCcw size={13}/> Undo</button> : null}
      </div>}
      <div className="saved-library-body">
        <section className="saved-library-list-pane" aria-label="Calculation records">
          <div className="saved-library-filters">
            <div className="saved-library-scopes" role="group" aria-label="Saved record type">
              {([
                ['all','All',entries.length+runs.length],
                ['calculations','Calculations',entries.length],
                ['runs','Tracker runs',runs.length],
              ] as const).map(([value,label,count])=><button type="button" key={value}
                aria-label={value==='all'?'All records':value==='runs'?'Tracker runs':'Calculations'}
                aria-pressed={scope===value}
                onClick={()=>{setScope(value);setSelectedId(null);setSelectedRunId(null);setLimit(160);setShowDetail(false);}}>
                {label} <small>{count}</small>
              </button>)}
            </div>
            <label className="saved-library-search"><Search size={15}/>
              <span className="sr-only">Search saved records</span>
              <input type="search" placeholder="Search saved work…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(160);}}/>
            </label>
            <div className="saved-library-filter-row">
              {scope!=='runs'&&<CompactSelect ariaLabel="Filter by calculator" value={tool} onChange={setTool}
                 options={[{value:'all',label:'All calculators'},...toolNames.map(name=>({value:name,label:name}))]}/>}
              <CompactSelect ariaLabel="Sort saved records" value={sort} onChange={setSort}
                options={[{value:'recent',label:'Recent'},{value:'oldest',label:'Oldest'},
                  {value:'name',label:'Name'},{value:'tool',label:'Tool'}]}/>
            </div>
          </div>
           <div className="saved-library-results-label">{visibleItems.length} {visibleItems.length===1?'record':'records'}</div>
           <ScrollView className="saved-library-list" viewportLabel="Saved records list">
             {visibleItems.length ? <>
               {visibleItems.slice(0,limit).map(item=>item.type==='calculation'
                 ? <LibraryRow key={'c:'+item.id} record={item.record} active={selectedId===item.id}
                    onInspect={()=>{setSelectedId(item.id);setSelectedRunId(null);setShowDetail(true);}}/>
                 : <RunLibraryRow key={'r:'+item.id} run={item.record} active={selectedRunId===item.id}
                    onInspect={()=>{setSelectedRunId(item.id);setSelectedId(null);setShowDetail(true);}}/>)}
               {visibleItems.length>limit&&<button type="button" className="saved-library-show-more"
                 onClick={()=>setLimit(n=>n+160)}>
                 Show next {Math.min(160,visibleItems.length-limit)} records
               </button>}
             </> :
               <div className="saved-library-empty">
                 <Bookmark size={24} strokeWidth={1.2}/>
                 <strong>{entries.length+runs.length ? 'No matching records' : 'Your library is empty'}</strong>
                 <p>{entries.length+runs.length ? 'Adjust your filters or search.' : 'Save any calculator result or create a tracker run to revisit it here.'}</p>
                  {entries.length+runs.length ? <button type="button" onClick={()=>{setQuery('');setTool('all');setScope('all');}}>Reset filters</button> : null}
               </div>}
           </ScrollView>
         </section>
         {selected && <Inspector key={selected.id} record={selected}
           onClose={()=>setShowDetail(false)} onUpdate={update} onRemove={remove} message={setNotice}/>}
         {selectedRun && <RunLibraryInspector key={selectedRun.id} run={selectedRun}
           onClose={()=>setShowDetail(false)} onAction={runAction} message={setNotice}/>}
         {!selected && !selectedRun && <div className="saved-library-no-selection">
           <Bookmark size={26} strokeWidth={1.2}/>
           <strong>Select a saved record</strong><p>Inspect calculations and recorded runs without leaving the studio.</p>
        </div>}
      </div>
      <div className="saved-library-footer"><Heart size={12}/> Stored locally, not synced to an account <span><Download size={12}/> Export a backup</span></div>
    </aside>
  </>;
}
