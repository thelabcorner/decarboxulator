import {MEASUREMENT_TERMS as T} from '../lib/measurementTerms';
import {useEffect,useState} from 'react';
import {Activity,ArrowRight,ChartNoAxesCombined,ClipboardList,Download,FlaskConical,FolderOpen,Info,LayoutGrid,Plus,Scale, SlidersHorizontal, Trash2} from 'lucide-react';
import {NumberField} from './NumberField';
import {CompoundCard} from './CompoundCard';
import {CompoundIdentitySelect} from './CompoundIdentitySelect';
import {Panel,Notice,Metrics,Metric} from './ui';
import {BreakdownCard,BreakdownGrid} from './BreakdownDashboard';
import {compoundColor} from '../lib/compoundColors';
import {MIXED_IDENTITIES,MIXED_STORAGE,compositionSummary,emptyMixedSession,finiteMeasurement,mixedCsv,observedChange,restoreMixedSessions,type MixedSession,type MixedComponent} from '../lib/mixedObservations';
import './MixedObservationTracker.css';

const fmt=(n:number|null|undefined,d=4)=>n==null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:d}).format(n);
const signed=(n:number|null|undefined)=>n==null?'—':(n>0?'+':'')+fmt(n);
const tabs=[{id:'dashboard',label:'Dashboard',Icon:LayoutGrid},{id:'readings',label:'Readings',Icon:ClipboardList},{id:'analysis',label:'Analysis',Icon:ChartNoAxesCombined}] as const;
type Tab=typeof tabs[number]['id'];
function CompositionStrip({session}:{session:MixedSession}){
 const summary=compositionSummary(session.components);
 return <div className="mixed-composition-preview">
  <div className="mixed-section-label"><span>Reported composition</span><span>{summary.valid?fmt(summary.total,2)+'% documented':'Incomplete'}</span></div>
  <div className="mixed-composition-bar" role="img" aria-label={summary.valid?'Reported composition fractions; remainder unreported':'Composition not yet specified'}>
   {summary.valid&&session.components.map(c=><span key={c.id} style={{width:c.fraction+'%',background:compoundColor(c.identity)}}/>)}
  </div>
  <div className="mixed-composition-tags">{session.components.map(c=><span key={c.id}><i style={{background:compoundColor(c.identity)}}/>{c.identity}{c.fraction!==''&&<b>{c.fraction}%</b>}</span>)}{summary.valid&&summary.unreported!==null&&summary.unreported>0&&<span><i className="mixed-unreported-dot"/>Unreported <b>{fmt(summary.unreported,2)}%</b></span>}</div>
 </div>;
}
function MassChart({session}:{session:MixedSession}){
 const base=finiteMeasurement(session.baseline,Number.MIN_VALUE);
 if(base===null||!session.readings.length)return <div className="mixed-empty"><Activity size={22}/><strong>No observations yet</strong><span>Recorded weights appear here.</span></div>;
 const weights=[base,...session.readings.map(r=>r.mass)],lo=Math.min(...weights),hi=Math.max(...weights),span=hi-lo||1;
 const coords=weights.map((n,i)=>[25+i/(weights.length-1)*550,140-(n-lo)/span*110]);
 const path=coords.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');
 return <figure className="mixed-chart"><svg viewBox="0 0 600 165" role="img" aria-label="Measured mass by observation index; no predicted values">
   {[30,85,140].map(y=><line key={y} x1="25" x2="575" y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 4"/>)}
   <path d={path} stroke="var(--accent-ink)" strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke"/>
   {coords.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="var(--accent-ink)"><title>{i===0?'Starting scale weight':'Reading '+i}: {fmt(weights[i])} g</title></circle>)}
   <text x="25" y="159" fill="var(--muted)" fontSize="10">Start</text><text x="575" y="159" textAnchor="end" fill="var(--muted)" fontSize="10">Latest</text>
  </svg><figcaption>Measured mass · observation order <span>{fmt(lo)}–{fmt(hi)} g</span></figcaption></figure>;
}
export function MixedObservationTracker(){
 const [sessions,setSessions]=useState<MixedSession[]>(()=>[emptyMixedSession()]);
 const [active,setActive]=useState(1),[ready,setReady]=useState(false),[storageError,setStorageError]=useState(false);
 const [tab,setTab]=useState<Tab>('dashboard'),[mass,setMass]=useState(''),[library,setLibrary]=useState(false);
 useEffect(()=>{try{const saved=restoreMixedSessions(localStorage.getItem(MIXED_STORAGE));if(saved.length){setSessions(saved);setActive(saved[0].id);}}catch{setStorageError(true);}setReady(true);},[]);
 useEffect(()=>{if(ready){try{localStorage.setItem(MIXED_STORAGE,JSON.stringify(sessions));setStorageError(false);}catch{setStorageError(true);}}},[ready,sessions]);
 const s=sessions.find(s=>s.id===active)??sessions[0];
 const update=(fn:(s:MixedSession)=>MixedSession)=>setSessions(all=>all.map(x=>x.id===s.id?fn(x):x));
 const summary=compositionSummary(s.components),baseline=finiteMeasurement(s.baseline,Number.MIN_VALUE),latest=s.readings.at(-1),change=baseline!==null&&latest?observedChange(baseline,latest.mass):null;
 const locked=s.readings.length>0,parsed=finiteMeasurement(mass);
 const recordable=ready&&baseline!==null&&summary.valid&&parsed!==null&&s.readings.length<5000;
 function component(id:number,patch:Partial<MixedComponent>){update(x=>({...x,components:x.components.map(c=>c.id===id?{...c,...patch}:c)}));}
 function add(){const identity=MIXED_IDENTITIES.find(t=>!s.components.some(c=>c.identity===t));if(identity)update(x=>({...x,components:[...x.components,{id:Math.max(0,...x.components.map(c=>c.id))+1,identity,fraction:''}]}));}
 function newSample(){if(sessions.length>=200)return;const id=Math.max(...sessions.map(x=>x.id))+1;setSessions(v=>[emptyMixedSession(id),...v]);setActive(id);setTab('dashboard');setMass('');setLibrary(false);}
 function record(){if(!recordable||parsed===null)return;update(x=>({...x,readings:[...x.readings,{id:Math.max(0,...x.readings.map(r=>r.id))+1,at:new Date().toISOString(),mass:parsed}]}));setMass('');}
 function download(){const url=URL.createObjectURL(new Blob([mixedCsv(s)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='mixed-observations-'+s.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <div className="mixed-workbench">
  <div className="mixed-runbar"><div><span className="mixed-run-icon"><FlaskConical size={16}/></span><span><strong>{s.name||'Untitled sample'}</strong><small>{s.readings.length} readings · {ready?(storageError?'Not saved':'Saved locally'):'Loading'}</small></span></div><div className="mixed-actions"><button type="button" onClick={()=>setLibrary(v=>!v)} aria-expanded={library}><FolderOpen size={14}/> Sessions ({sessions.length})</button><button type="button" onClick={newSample} disabled={!ready||sessions.length>=200}><Plus size={14}/> New sample</button></div></div>
  {storageError&&<Notice variant="warning">Local storage is unavailable. Export your readings before leaving.</Notice>}
  {library&&<div className="mixed-library" aria-label="Saved samples">{sessions.map(x=><button key={x.id} type="button" aria-pressed={x.id===s.id} onClick={()=>{setActive(x.id);setMass('');setLibrary(false);setTab('dashboard');}}><FolderOpen size={14}/><span>{x.name||'Untitled sample'}</span><small>{x.readings.length} readings</small></button>)}</div>}
  <div className="mixed-tabs" role="group" aria-label="Tracker views">{tabs.map(({id,label,Icon})=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}><Icon size={15} aria-hidden="true"/>{label}{id==='readings'&&s.readings.length>0&&<span className="mixed-tab-count">{s.readings.length}</span>}</button>)}</div>
  {tab==='dashboard'&&<div className="mixed-board">
   <section className="mixed-model"><header className="mixed-panel-head"><span className="mixed-panel-mark"><Scale size={17} aria-hidden="true"/></span><div><h2>Mass observations</h2><p>Recorded measurements only</p></div><span className="mixed-state" data-active={locked}><i/>{locked?'Recorded':'Awaiting data'}</span></header>
    <div className="mixed-kpi"><span>Net mass change</span><output>{signed(change?.difference)} <small>g</small></output><p>{change?'Relative to starting scale weight':'No measurement recorded'}</p></div>
    <Metrics><Metric label={T.startingWeight.label} value={fmt(baseline)} suffix="g"/><Metric label="Latest reading" value={fmt(latest?.mass)} suffix="g"/><Metric label="Relative mass change" value={signed(change?.percent)} suffix="%"/><Metric label="Readings" value={s.readings.length}/></Metrics>
    <CompositionStrip session={s}/>
    <div className="mixed-note"><Info size={15} aria-hidden="true"/><span>Mass change is not chemical conversion. Individual compound conversion cannot be inferred from weight alone.</span></div>
   </section>
   <section className="mixed-entry"><header className="mixed-panel-head"><span className="mixed-panel-mark"><SlidersHorizontal size={17} aria-hidden="true"/></span><div><h2>{locked?'Measurements':'Sample setup'}</h2><p>{locked?'Add a recorded weight':'Document the sample'}</p></div><span className="mixed-state" data-active={locked}><i/>{locked?'Locked':'Draft'}</span></header>
    {!locked?<><div className="mixed-setup-fields"><label className="mixed-name">Sample name<input value={s.name} maxLength={100} onChange={e=>update(x=>({...x,name:e.target.value}))}/></label>
    <NumberField id="mixed-baseline" label={T.startingWeight.label} value={s.baseline} onChange={v=>update(x=>({...x,baseline:v}))} suffix="g" help={T.startingWeight.definition+' Use the same mass basis for every reading.'} error={s.baseline&&baseline===null?'Enter a positive finite mass':null}/></div>
    <div className="compound-editor mixed-compounds"><div className="mixed-section-label"><span>Composition</span><span className="metadata-badge">{s.components.length} compounds</span></div><div className="compound-editor-head"><span>Compound</span><span>Fraction</span><span/></div>
    {s.components.map(c=><CompoundCard key={c.id} identity={c.identity} variant="concentration" disabled={s.components.length<=1} removeLabel={'Remove '+c.identity} onRemove={()=>update(x=>({...x,components:x.components.filter(y=>y.id!==c.id)}))}>
      <CompoundIdentitySelect id={'mixed-compound-'+c.id} label={'Compound '+c.id} value={c.identity} types={MIXED_IDENTITIES.filter(t=>t===c.identity||!s.components.some(y=>y.identity===t))} onChange={identity=>component(c.id,{identity})} compact/>
      <div className="compound-card-parts"><NumberField id={'mixed-fraction-'+c.id} label={'Reported fraction '+c.id} value={c.fraction} onChange={fraction=>component(c.id,{fraction})} suffix="%" max={100}/></div>
    </CompoundCard>)}
    <button type="button" className="mixed-add" disabled={s.components.length>=MIXED_IDENTITIES.length} onClick={add}><Plus size={14}/> Add compound</button>
    <div className="mixed-composition-summary"><span>Reported <strong>{fmt(summary.total,2)}%</strong></span><span>Unreported <strong>{summary.unreported===null?'—':fmt(summary.unreported,2)+'%'}</strong></span></div>
    {!summary.valid&&s.components.every(c=>c.fraction!=='')&&<p className="field-error" role="alert">Fractions must be valid and total no more than 100%.</p>}</div></>:<div className="mixed-locked"><span>Starting scale weight <strong>{fmt(baseline)} g</strong></span><span>{s.components.length} reported compounds</span></div>}
    <div className="mixed-reading-group"><NumberField id="mixed-reading" label={T.currentWeight.label} value={mass} onChange={setMass} suffix="g" error={mass&&parsed===null?'Enter a nonnegative finite mass':null}/>
    <button type="button" className="mixed-record" disabled={!recordable} onClick={record}><Plus size={15} aria-hidden="true"/> Record measurement <ArrowRight size={14} aria-hidden="true"/></button></div>
   </section>
  </div>}
  {tab==='readings'&&<Panel title="Measurements" action={<button className="mixed-export" type="button" disabled={!s.readings.length} onClick={download}><Download size={14}/> CSV</button>}>
   {!s.readings.length?<div className="mixed-empty"><span className="mixed-empty-icon"><ClipboardList size={22} aria-hidden="true"/></span><strong>No saved measurements</strong><span>Recorded observations will appear in this table.</span><button className="mixed-export" type="button" onClick={()=>setTab('dashboard')}>Back to dashboard <ArrowRight size={13}/></button></div>:<div className="mixed-table-scroll" tabIndex={0} aria-label="Observation table"><table><thead><tr><th>#</th><th>Recorded</th><th>Mass (g)</th><th>Change (g)</th><th>Change (%)</th><th><span className="mixed-sr">Delete</span></th></tr></thead><tbody>{s.readings.map((r,i)=>{const delta=baseline===null?null:observedChange(baseline,r.mass);return <tr key={r.id}><td>{i+1}</td><td>{new Date(r.at).toLocaleString()}</td><td>{fmt(r.mass)}</td><td>{signed(delta?.difference)}</td><td>{signed(delta?.percent)}</td><td><button type="button" className="mixed-remove" aria-label={'Delete reading '+(i+1)} onClick={()=>{if(window.confirm('Delete this recorded measurement?'))update(x=>({...x,readings:x.readings.filter(y=>y.id!==r.id)}));}}><Trash2 size={14}/></button></td></tr>;})}</tbody></table></div>}
  </Panel>}
  {tab==='analysis'&&<div className="breakdown-surface"><BreakdownGrid><BreakdownCard title="Measured series" kind="chart" wide><MassChart session={s}/></BreakdownCard><BreakdownCard title="Reported composition" kind="composition"><CompositionStrip session={s}/><div className="mixed-composition-list">{s.components.map(c=><div key={c.id}><span><i style={{background:compoundColor(c.identity)}}/>{c.identity}</span><strong>{c.fraction||'—'}%</strong></div>)}</div></BreakdownCard><BreakdownCard title="Interpretation" kind="model"><Notice>Individual conversion fractions are not identifiable from aggregate mass change. Independent chemical measurements are required.</Notice><Metrics><Metric label="Reported composition" value={fmt(summary.total,2)} suffix="%"/><Metric label="Unreported fraction" value={fmt(summary.unreported,2)} suffix="%"/></Metrics></BreakdownCard></BreakdownGrid></div>}
 </div>;
}
