import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, Bookmark, Check, Clock3, Download,
  FileDown, FileUp, FolderOpen, Heart, Pencil, RotateCcw, Search,
  Tag, Trash2, X, Star, Calculator, Activity, Database, HardDrive, LayoutList, SlidersHorizontal, FileText, ShieldCheck, LayoutGrid,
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
import { ScrollView } from './ScrollView';
import { CompactSelect } from './CompactSelect';
import { libraryToolIcon } from '../lib/libraryToolIdentity';
import './SavedLibrary.css';
const SavedCalculationPreview=lazy(()=>import('./SavedCalculationPreview').then(m=>({default:m.SavedCalculationPreview})));

const fullDate = new Intl.DateTimeFormat(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});
function dateLabel(timestamp: number) { return fullDate.format(timestamp); }
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function compactDate(timestamp: number) { return shortDate.format(timestamp); }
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

function LibraryRow({ record, active, onInspect, onFavorite }: {
  record: SavedCalculation; active: boolean;
  onInspect: () => void; onFavorite: () => void;
}) {
  const Icon=libraryToolIcon(record);
  return <div className="saved-library-row" data-selected={active} data-kind="calculation">
    <button type="button" className="saved-library-row-main" onClick={onInspect}
      aria-label={'Inspect ' + record.name} aria-pressed={active}>
      <span className="saved-library-row-icon"><Icon size={16} strokeWidth={1.7} aria-hidden="true"/></span>
      <span className="saved-library-row-copy">
        <strong title={record.name}>{record.name}</strong>
        <span className="metadata-badge saved-library-row-result" title={record.result}>{record.result}</span>
        <small title={dateLabel(record.updatedAt)}><span className="metadata-badge saved-library-row-badge">{record.automatic ? "Autosaved" : "Saved"}</span> <span>{compactDate(record.updatedAt)}</span></small>
      </span>
      </button>
    <button type="button" className="saved-library-favorite" aria-label={(record.favorite?'Remove from favorites: ':'Add to favorites: ')+record.name}
      title={record.favorite?'Remove from favorites':'Add to favorites (preserves an autosave)'} aria-pressed={record.favorite} onClick={onFavorite}>
      <Star size={14} fill={record.favorite?'currentColor':'none'}/>
    </button>
  </div>;
}

function Inspector({ record, onClose, onRemove, onUpdate, message }: {
  record: SavedCalculation; onClose: () => void;
  onRemove: (record: SavedCalculation) => void;
  onUpdate: (record: SavedCalculation, patch: {name?:string;note?:string;tags?:string[];favorite?:boolean}) => Promise<boolean>;
  message: (text: string) => void;
}) {
  const Icon=libraryToolIcon(record);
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
      <button type="button" className="saved-library-icon-button" title={record.favorite?'Remove from favorites':'Add to favorites'} aria-label={record.favorite?'Remove from favorites':'Add to favorites'} aria-pressed={record.favorite} onClick={()=>void onUpdate(record,{favorite:!record.favorite})}><Star size={15} fill={record.favorite?'currentColor':'none'}/></button>
    </div>
    <ScrollView className="saved-library-inspector-scroll" viewportLabel="Saved calculation details">
      <div className="saved-library-record-heading">
        <span className="metadata-badge"><Icon size={13} aria-hidden="true"/>{record.tool}</span>
        <h3>{record.name}</h3>
        <div className="saved-library-record-meta"><span className="saved-library-date"><Clock3 size={12}/> {dateLabel(record.savedAt)}</span><span className="metadata-badge saved-library-badge">{record.automatic?"Autosaved":"Saved"}</span></div>
      </div>
      <section className="saved-library-result-panel" aria-label="Saved result">
        <div className="saved-library-result-label"><span>Saved result</span><span className="metadata-badge">Original</span></div>
        <strong>{record.result}</strong>
        <a className="saved-library-primary" href={record.url}>
          <RotateCcw size={15}/> Load in calculator <ArrowUpRight size={14}/>
        </a>
      </section>
      <Suspense fallback={<p className="saved-model-caption">Loading calculation details…</p>}><SavedCalculationPreview record={record}/></Suspense>
      <details className="saved-library-record-properties" open={editing || undefined}><summary>Record details</summary><div className="saved-library-section-title">
        <span>Metadata</span>
        {!editing ? <button type="button" className="saved-library-small" onClick={() => {setName(record.name);setNote(record.note);setTags(record.tags.join(", "));setEditing(true);}}>
          <Pencil size={13}/> Edit
        </button> : null}
      </div>
      {editing ? <form className="saved-library-edit" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();setName(record.name);setNote(record.note);setTags(record.tags.join(", "));setEditing(false);}}} onSubmit={event => {event.preventDefault();void commitEdit();}}>
        <label htmlFor="library-record-name">Name</label>
        <input id="library-record-name" value={name} maxLength={100} onChange={e => setName(e.target.value)} required/>
        <label htmlFor="library-record-tags">Tags <small>Comma separated, up to 10</small></label>
        <input id="library-record-tags" value={tags} maxLength={310} onChange={e => setTags(e.target.value)} placeholder="Experiment, Batch A"/>
        <label htmlFor="library-record-note">Notes</label>
        <textarea id="library-record-note" value={note} maxLength={1500} rows={5}
          onChange={e => setNote(e.target.value)} placeholder="Add observations or a reference for this calculation."/>
        <div className="saved-library-edit-actions">
          <button type="button" className="saved-library-small" onClick={() => {setName(record.name);setNote(record.note);setTags(record.tags.join(", "));setEditing(false);}}>Cancel</button>
          <button type="submit" className="saved-library-primary"><Check size={14}/> Save changes</button>
        </div>
      </form> : <div className="saved-library-properties">
        <div><span>Notes</span><p>{record.note || 'No notes added'}</p></div>
        <div><span>Tags</span><div className="saved-library-tags">
          {record.tags.length ? record.tags.map(tag => <span key={tag}><Tag size={11}/>{tag}</span>) : <small>No tags</small>}
        </div></div>
        <div><span>Updated</span><p>{dateLabel(record.updatedAt)}</p></div>
      </div>}</details>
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
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(()=>{if(open&&window.matchMedia('(max-width:760px)').matches)dialogRef.current?.querySelector<HTMLButtonElement>('[data-dialog-initial]')?.focus({preventScroll:true});},[open]);
  useEffect(()=>{if(requestedId){setSelectedId(requestedId);setSelectedRunId(null);setShowDetail(true);}},[requestedId]);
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
  const [view,setView] = useState<'list'|'grid'>('list');
  useEffect(()=>{try{if(localStorage.getItem('decarboxulator-library-view')==='grid')setView('grid');}catch{/* storage disabled */}},[]);
  function changeView(next:'list'|'grid'){
    setView(next);try{localStorage.setItem('decarboxulator-library-view',next);}catch{/* storage disabled */}
  }
  const [favorites,setFavorites] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement|null>(null);
  const favoriteCount = useMemo(()=>entries.reduce((n,r)=>n+Number(r.favorite),0),[entries]);
  const autoCount = useMemo(()=>entries.reduce((n,r)=>n+Number(Boolean(r.automatic)),0),[entries]);
  const closeDetail=()=>{setShowDetail(false);setSelectedId(null);setSelectedRunId(null); requestAnimationFrame(()=>searchRef.current?.focus({preventScroll:true}));};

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


  const toolOptions = useMemo(() => {
    const options = new Map<string,ReturnType<typeof libraryToolIcon>>();
    for(const entry of entries) if(!options.has(entry.tool))options.set(entry.tool,libraryToolIcon(entry));
    return Array.from(options,([name,icon])=>({value:name,label:name,icon})).sort((a,b)=>a.label.localeCompare(b.label));
  },[entries]);
  const visible = useMemo(() => filterCalculations(entries, {query, tool, sort, favorites}),
    [entries, query, tool, sort, favorites]);
  const selected = entries.find(entry => entry.id === selectedId) ?? null;
  const selectedRun = runs.find(run=>run.id===selectedRunId)??null;
  useEffect(()=>{
    if(!showDetail||(!selectedId&&!selectedRunId)||(dialogRef.current?.clientWidth??0)>=620)return;
    const frame=requestAnimationFrame(()=>dialogRef.current?.querySelector<HTMLButtonElement>('.saved-library-inspector .saved-library-back')?.focus({preventScroll:true}));
    return ()=>cancelAnimationFrame(frame);
  },[showDetail,selectedId,selectedRunId,dialogRef]);
  const visibleItems=useMemo(()=>{
    const q=query.trim().toLowerCase();
    const calculations=(scope==='runs'?[]:visible).map(record=>({
      type:'calculation' as const,id:record.id,name:record.name,tool:record.tool,
      updatedAt:record.updatedAt,record,
    }));
    const sessions=(scope==='calculations'||tool!=='all'||favorites?[]:runs)
      .filter(run=>!q||[run.title,run.notes,run.status,run.fields.cannabinoid??'THCa']
        .some(value=>value.toLowerCase().includes(q)))
      .map(record=>({type:'run' as const,id:record.id,name:record.title,tool:'Tracker',
        updatedAt:record.updatedAt,record}));
    const items=[...calculations,...sessions];
    items.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name)
      :sort==='tool'?a.tool.localeCompare(b.tool)||b.updatedAt-a.updatedAt
        :sort==='oldest'?a.updatedAt-b.updatedAt:b.updatedAt-a.updatedAt);
    return items;
  },[visible,runs,scope,tool,query,sort,favorites]);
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

  async function update(record: SavedCalculation, patch: {name?:string;note?:string;tags?:string[];favorite?:boolean}) {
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
      setRemoved(prev=>[...backup,...prev]);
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
  return <aside ref={dialogRef} className="saved-library-dialog" data-show-detail={showDetail&&Boolean(selected||selectedRun)}
      role="dialog" aria-modal="false" aria-labelledby="saved-library-title" onKeyDown={event=>{
        if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();event.stopPropagation();onClose();return;}
        if ((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='f') {event.preventDefault();if((dialogRef.current?.clientWidth??0)<620&&showDetail)closeDetail();else searchRef.current?.focus();}
        if (['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(event.key) && (event.target===searchRef.current || (event.target instanceof HTMLElement && event.target.classList.contains('saved-library-row-main')))) {
          const rows=Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('.saved-library-row-main')??[]);
          if(!rows.length)return;
          const i=rows.indexOf(event.target as HTMLButtonElement);
          if(i<0&&event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
          if(view==='list'&&(event.key==='ArrowLeft'||event.key==='ArrowRight'))return;
          event.preventDefault();
          let delta=event.key==='ArrowDown'||event.key==='ArrowRight'?1:-1;
          if(i>=0&&view==='grid'&&(event.key==='ArrowDown'||event.key==='ArrowUp')){
            const firstTop=rows[0].offsetParent?.getBoundingClientRect().top??rows[0].getBoundingClientRect().top;
            const columns=rows.findIndex(row=>Math.abs((row.offsetParent?.getBoundingClientRect().top??row.getBoundingClientRect().top)-firstTop)>3);
            delta*=columns<0?rows.length:columns;
          }
          rows[Math.max(0,Math.min(rows.length-1,i+delta))].focus();
        }
      }}>
      <div className="saved-library-header">
        <span className="saved-library-window-icon"><FolderOpen size={19} strokeWidth={1.7}/></span>
        <div className="saved-library-title-block"><span className="metadata-badge-group saved-library-breadcrumb"><span className="metadata-badge"><LayoutList size={11}/> Workspace</span><span aria-hidden="true">/</span><span className="metadata-badge"><FolderOpen size={11}/> Library</span></span>
          <h2 id="saved-library-title">Saved library</h2>
        </div>
        <span className="metadata-badge saved-library-local-badge" title="Stored locally"><HardDrive size={12}/> On device</span>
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
        {selected && <Inspector key={selected.id} record={selected}
           onClose={closeDetail} onUpdate={update} onRemove={remove} message={setNotice}/>}
         {selectedRun && <RunLibraryInspector key={selectedRun.id} run={selectedRun}
           onClose={closeDetail} onAction={runAction} message={setNotice}/>}
         {!selected && !selectedRun && <div className="saved-library-no-selection">
          <div className="saved-library-overview-toolbar"><LayoutList size={14}/> Library overview</div>
          <ScrollView className="saved-library-overview-scroll" viewportLabel="Library overview">
            <div className="saved-library-overview-hero">
              <div className="saved-library-overview-glyph" aria-hidden="true"><FileText size={26} strokeWidth={1.35}/><Bookmark size={15}/></div>
              <h3>Your workspace records</h3>
              <p>Inspect a saved result, resume a recorded run, or find a previous calculation without leaving the studio.</p>
            </div>
            <div className="saved-library-overview-stats">
              <button type="button" aria-label="Browse calculation archive" onClick={()=>{setScope('calculations');setTool('all');setFavorites(false);setQuery('');setLimit(160);}}><Calculator size={15}/><strong>{entries.length.toLocaleString()}</strong><span>Calculations</span></button>
              <button type="button" aria-label="Browse recorded sessions" onClick={()=>{setScope('runs');setTool('all');setFavorites(false);setQuery('');setLimit(160);}}><Activity size={15}/><strong>{runs.length.toLocaleString()}</strong><span>Tracker runs</span></button>
              <button type="button" aria-label="Browse starred records" onClick={()=>{setScope('calculations');setTool('all');setFavorites(true);setQuery('');setLimit(160);}}><Star size={15}/><strong>{favoriteCount.toLocaleString()}</strong><span>Favorites</span></button>
            </div>
            <div className="saved-library-overview-section"><h4>Record storage</h4><div className="saved-library-storage-track" aria-hidden="true"><span style={{width:Math.min(100,(entries.length+runs.length)/MAX_CALCULATIONS*100)+'%'}}/></div>
              <div className="saved-library-storage-caption"><span>{(entries.length+runs.length).toLocaleString()} records stored</span><span>{MAX_CALCULATIONS.toLocaleString()} capacity</span></div>
              <div className="saved-library-overview-property"><span>Working autosaves</span><strong>{autoCount.toLocaleString()}</strong></div>
              <div className="saved-library-overview-property"><span>Saved calculations</span><strong>{(entries.length-autoCount).toLocaleString()}</strong></div>
              <div className="saved-library-overview-property"><span>Storage location</span><strong>This browser</strong></div>
            </div>
          </ScrollView>
          <div className="saved-library-overview-footer">
            <div className="saved-library-overview-footer-privacy"><ShieldCheck size={12}/><span>Local by design. Records stay in this browser; export a backup to preserve them.</span></div>
            <div className="saved-library-overview-footer-shortcuts" aria-label="Keyboard navigation">
              <span><kbd>Ctrl / ⌘ F</kbd> Search</span><span><kbd>↑ ↓</kbd> Browse</span><span><kbd>Enter</kbd> Inspect</span>
            </div>
          </div>
        </div>}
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
                onClick={()=>{setScope(value);setTool('all');setFavorites(false);setSelectedId(null);setSelectedRunId(null);setLimit(160);setShowDetail(false);}}>
                {value==="all"?<LayoutList size={13}/>:value==="calculations"?<Calculator size={13}/>:<Activity size={13}/>} {label} <small className="metadata-badge saved-library-count-badge">{count.toLocaleString()}</small>
              </button>)}
            </div>
            <div className="saved-library-search"><Search size={15}/>
              <input ref={searchRef} type="search" aria-label="Search saved records" placeholder="Search saved work…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(160);}}/>
              {query?<button className="saved-library-search-clear" type="button" aria-label="Clear search" onClick={()=>{setQuery('');searchRef.current?.focus();}}><X size={13}/></button>:<kbd title="Control or Command + F">Ctrl / ⌘ F</kbd>}
            </div>
            <div className="saved-library-filter-row">
              {scope!=='runs'&&<button type="button" className="saved-library-filter-star" data-selected={favorites} aria-pressed={favorites} title="Show favorite calculations" aria-label="Favorite calculations" onClick={()=>{setFavorites(v=>!v);setLimit(160);}}><Star size={14} fill={favorites?'currentColor':'none'}/></button>}
              {scope!=='runs'&&<CompactSelect ariaLabel="Filter by calculator" value={tool} onChange={value=>{setTool(value);setLimit(160);}}
                 options={[{value:'all',label:'All calculators',icon:LayoutGrid},...toolOptions]}/>}
              <CompactSelect ariaLabel="Sort saved records" value={sort} onChange={value=>{setSort(value);setLimit(160);}}
                options={[{value:'recent',label:'Recent'},{value:'oldest',label:'Oldest'},
                  {value:'name',label:'Name'},{value:'tool',label:'Tool'}]}/>
            </div>
          </div>
           <div className="saved-library-results-label"><span><SlidersHorizontal size={12}/> {visibleItems.length.toLocaleString()} {visibleItems.length===1?'record':'records'}{favorites?' · Favorites':''}</span><div className="saved-library-view-tools"><span className="metadata-badge">{visibleItems.length>limit?'Showing '+limit.toLocaleString():'By '+(sort==='recent'||sort==='oldest'?'date':sort)}</span>
              <div className="saved-library-view-switch" role="radiogroup" aria-label="Record layout" onKeyDown={e=>{
                if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
                e.preventDefault();e.stopPropagation();
                const next=e.key==='Home'?'list':e.key==='End'?'grid':view==='list'?'grid':'list';
                changeView(next);e.currentTarget.querySelector<HTMLButtonElement>('[data-view-option="'+next+'"]')?.focus();
              }}>
                {([['list','List view',LayoutList],['grid','Grid view',LayoutGrid]] as const).map(([mode,label,ViewIcon])=><button key={mode} type="button" role="radio" aria-label={label} aria-checked={view===mode} tabIndex={view===mode?0:-1} title={label} data-view-option={mode} onClick={()=>changeView(mode)}><ViewIcon size={14} strokeWidth={1.8} aria-hidden="true"/></button>)}
              </div></div></div>
           <ScrollView className="saved-library-list" data-view={view} viewportLabel="Saved records list" viewportRef={element=>{listRef.current=element;}}>
             {visibleItems.length ? <>
               {visibleItems.slice(0,limit).map(item=>item.type==='calculation'
                 ? <LibraryRow key={'c:'+item.id} record={item.record} active={selectedId===item.id}
                    onInspect={()=>{setSelectedId(item.id);setSelectedRunId(null);setShowDetail(true);}} onFavorite={()=>void update(item.record,{favorite:!item.record.favorite})}/>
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
                  {entries.length+runs.length ? <button type="button" onClick={()=>{setQuery('');setTool('all');setScope('all');setFavorites(false);setLimit(160);}}>Reset filters</button> : null}
               </div>}
           </ScrollView>
         </section>
      </div>
      <div className="saved-library-footer"><Heart size={12}/> <span className="saved-library-footer-local">Stored locally</span><span className="metadata-badge saved-library-footer-capacity" title="Shared record capacity"><Database size={12}/>{(entries.length+runs.length).toLocaleString()} / {MAX_CALCULATIONS.toLocaleString()}</span> <button type="button" disabled={!entries.length&&!runs.length} onClick={()=>void downloadLibrary().then(()=>setNotice("Complete library exported.")).catch(error=>setNotice(error instanceof Error?error.message:"Export unavailable."))}><Download size={12}/> Export a backup</button></div>
    </aside>;
}
