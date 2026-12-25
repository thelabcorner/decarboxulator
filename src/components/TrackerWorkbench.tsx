import { BreakdownCard, BreakdownGrid, BreakdownNotes } from './BreakdownDashboard';
import { FieldHelp } from './FieldHelp';
import { PROGRESS_HELP as H } from '../lib/progressTrackerHelp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ChartNoAxesCombined, CloudOff, Download, HardDrive, LayoutDashboard, ListChecks, Plus, Trash2 } from 'lucide-react';
import { ScrollView } from './ScrollView';
import { Metric, Metrics, Notice, Panel, Unavailable } from './ui';
import { useTrackerSessions } from '../lib/useTrackerSessions';
import { FRESH_TRACKER_FIELDS, canCreateTrackerSession } from '../lib/trackerSessions';
import { cannabinoidChemistry, DEFAULT_ACID_CANNABINOID, isAcidCannabinoid, type AcidCannabinoid } from '../lib/cannabinoids';
import { encodeTrackerArchive } from '../lib/trackerBackup';
import { TrackerSessionLibrary } from './TrackerSessionLibrary';
import { analyzeMassLoss, formatNumber, parseAmount, trackerSetup, trackerSnapshot, type TrackerConfig } from '../lib/decarb';
import { clearTrackerHandoff, readTrackerHandoff } from '../lib/trackerHandoff';
import { getTool } from '../lib/site';
import { MAX_TRACKER_READINGS, type TrackerReading } from '../lib/workspacePayload';
import { useTrackerKinetics } from '../lib/useTrackerKinetics';
import { KineticChart } from './KineticChart';
import { analyzeTrackerSeries, restoreTrackerPoints, trackerConfigFromPercent, trackerConfigFromScale, trackerRawCSV,
  smoothedEtaUnavailableReason, trackerIntervalRates, trailingRateTrend,
  validatedTrackerConfig, type TrackerGraph, type TrackerPoint } from '../lib/trackerAnalytics';
import './MoreCalculators.css';
import './TrackerSessions.css';
import { TrackerDashboard } from './TrackerDashboard';

const EMPTY_READINGS: TrackerReading[] = [];
function smallTime(hours: number | null) {
  if (hours === null || !Number.isFinite(hours) || hours < 0) return '–';
  const minutes = Math.round(hours*60);
  return minutes >= 60 ? `${Math.floor(minutes/60)}h ${minutes%60}m` : `${minutes}m`;
}
function SeriesChart({points, mode, expectedLoss, acidLabel, neutralLabel}: {points:TrackerPoint[];mode:TrackerGraph;expectedLoss:number;acidLabel:string;neutralLabel:string}) {
  if (!points.length) return <Unavailable>Record a measurement to start the chart.</Unavailable>;
  const first = points[0].timestamp, end = points.at(-1)!.timestamp;
  const columns: Array<{label:string;color:string;values:number[]}> = mode === 'completion'
    ? [{label:'Completion',color:'var(--accent)',values:points.map(p=>p.snapshot.completion)}] :
    mode === 'composition'
    ? [{label:acidLabel+' %',color:'var(--accent)',values:points.map(p=>p.snapshot.thcaPct)},
       {label:neutralLabel+' %',color:'#579bcc',values:points.map(p=>p.snapshot.thcPct)}] :
    mode === 'loss'
    ? [{label:'CO2-only inferred loss (g)',color:'var(--accent)',values:points.map(p=>p.snapshot.weightLossG)},
       {label:'Expected maximum (g)',color:'#a18e5a',values:points.map(()=>expectedLoss)}] :
    []; // Rate mode is rendered from measured intervals below; there is no first-reading value.
  if (mode==='rate') {
    const intervals=trackerIntervalRates(points);
    const trend=trailingRateTrend(intervals,3);
    if (!intervals.length) return <Unavailable>Record another measurement to show measured interval rates.</Unavailable>;
    const values=[...intervals.map(i=>i.rateGph),...trend.map(t=>t.rateGph)];
    const rymax=Math.max(1,...values.filter(Number.isFinite)), rymin=Math.min(0,...values.filter(Number.isFinite));
    const rden=Math.max(1e-10,rymax-rymin);
    const xAt=(t:number)=>end===first?300:48+(t-first)/(end-first)*504;
    const yAt=(v:number)=>168-(v-rymin)/rden*138;
    const mid=(i:number)=>(intervals[i].startTimestamp+intervals[i].endTimestamp)/2;
    const spanLabel=(i:number)=>formatNumber((intervals[i].endTimestamp-intervals[i].startTimestamp)/60000,1)+' min interval';
    return <div className="tracker-chart-wrap">
      <div className="tracker-chart-legend">
        <span><i style={{background:'var(--accent)'}}/>Interval rate (measured average)</span>
        <span><i className="tracker-chart-legend-trend"/>3-interval trend (descriptive)</span>
      </div>
      <svg className="tracker-chart" viewBox="0 0 600 204" role="img"
        aria-label={`Measured interval rate chart for ${intervals.length} intervals`} preserveAspectRatio="xMidYMid meet">
        {[0,.25,.5,.75,1].map(t=><g key={t}>
          <line x1="48" x2="552" y1={168-t*138} y2={168-t*138} stroke="currentColor" strokeOpacity=".12"/>
          <text x="40" y={172-t*138} fill="currentColor" fontSize="11" textAnchor="end">{formatNumber(rymin+t*rden,1)}</text>
        </g>)}
        <line x1="48" x2="552" y1={yAt(0)} y2={yAt(0)} stroke="currentColor" strokeOpacity=".28"/>
        {trend.length>1&&<polyline fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="2" strokeDasharray="5 4"
          strokeLinejoin="round" strokeLinecap="round"
          points={trend.map((n,i)=>`${xAt(mid(i))},${yAt(n.rateGph)}`).join(' ')}/>}
        {intervals.length>1&&<polyline fill="none" stroke="var(--accent)" strokeWidth="2"
          strokeLinejoin="round" strokeLinecap="round"
          points={intervals.map((n,i)=>`${xAt(mid(i))},${yAt(n.rateGph)}`).join(' ')}/>}
        {intervals.map((n,i)=><circle key={i} cx={xAt(mid(i))} cy={yAt(n.rateGph)} r="3.3" fill="var(--accent)">
          <title>{spanLabel(i)} ending {new Date(n.endTimestamp).toLocaleString()}: {formatNumber(n.rateGph,4)} g/h average</title>
        </circle>)}
        <text x="48" y="191" fontSize="11" fill="currentColor">{new Date(first).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</text>
        <text x="552" y="191" fontSize="11" textAnchor="end" fill="currentColor">{new Date(end).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</text>
      </svg>
      <p className="kinetic-secondary-note">Each point is the measured average rate over its interval, plotted at the interval midpoint. The dashed line is a trailing 3-interval descriptive trend, not a measurement.</p>
    </div>;
  }
  const all = columns.flatMap(s=>s.values.filter(Number.isFinite));
  const ymax = Math.max(1,...all), ymin = Math.min(0,...all);
  const den = Math.max(1e-10,ymax-ymin);
  const toX = (i:number) => end===first ? (points.length===1 ? 300 : 48 + i*504/(points.length-1))
    : 48+(points[i].timestamp-first)/(end-first)*504;
  const toY = (v:number) => 168-(v-ymin)/den*138;
  return <div className="tracker-chart-wrap">
    <div className="tracker-chart-legend">{columns.map(s=><span key={s.label}>
      <i style={{background:s.color}}/>{s.label}</span>)}</div>
    <svg className="tracker-chart" viewBox="0 0 600 204" role="img"
      aria-label={`${mode} chart for ${points.length} readings`} preserveAspectRatio="xMidYMid meet">
      {[0,.25,.5,.75,1].map(t=><g key={t}>
        <line x1="48" x2="552" y1={168-t*138} y2={168-t*138} stroke="currentColor" strokeOpacity=".12"/>
        <text x="40" y={172-t*138} fill="currentColor" fontSize="11" textAnchor="end">{formatNumber(ymin+t*den,1)}</text>
      </g>)}
      <line x1="48" x2="552" y1="168" y2="168" stroke="currentColor" strokeOpacity=".28"/>
      {columns.map(series=><g key={series.label}>
        {series.values.length>1 && <polyline fill="none" stroke={series.color} strokeWidth="2"
          strokeLinejoin="round" strokeLinecap="round"
          points={series.values.map((n,i)=>`${toX(i)},${toY(n)}`).join(' ')}/>}
        {series.values.map((n,i)=><circle key={i} cx={toX(i)} cy={toY(n)} r="3.3" fill={series.color}>
          <title>{new Date(points[i].timestamp).toLocaleString()}: {formatNumber(n,3)}</title>
        </circle>)}
      </g>)}
      <text x="48" y="191" fontSize="11" fill="currentColor">{new Date(first).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</text>
      <text x="552" y="191" fontSize="11" textAnchor="end" fill="currentColor">{new Date(end).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</text>
    </svg>
  </div>;
}
export function TrackerWorkbench() {
  const ws = useTrackerSessions();
  const session=ws.active;
  const {tare,thca,other,current,trackerMode,startWeight,totalContent,acidPercent,
    otherPercent,scaleResolution,measurementTempC,measurementNote,cannabinoid} = session?.fields ?? FRESH_TRACKER_FIELDS;
  const validCannabinoid: AcidCannabinoid = isAcidCannabinoid(cannabinoid) ? cannabinoid : DEFAULT_ACID_CANNABINOID;
  const chem=cannabinoidChemistry(validCannabinoid);
  const startedAt=session?.startedAt??0;
  const [libraryOpen,setLibraryOpen]=useState(false);
  const [handoffBlocked,setHandoffBlocked]=useState(false);
  const [handoffPausedTitle,setHandoffPausedTitle]=useState<string|null>(null);
  const lastLinkedRun=useRef<string|null>(null);
  const handoffHandled=useRef(false);

  useEffect(()=>{
    if(!ws.ready||handoffHandled.current)return;
    const handoff=readTrackerHandoff();
    if(!handoff)return;
    if(!canCreateTrackerSession(ws.sessions.length,ws.calculationCount)){setHandoffBlocked(true);return;}
    handoffHandled.current=true;
    clearTrackerHandoff();
    // Switching the active run pauses a recording run (existing semantics in
    // newSession/selectSession/cloneSession). Surface it instead of doing it silently.
    if(ws.active?.status==='running')setHandoffPausedTitle(ws.active.title);
    ws.createHandoffDraft(handoff);
    setTab('dashboard');
  },[ws.ready,ws.sessions,ws.calculationCount,ws.createHandoffDraft]);

  useEffect(()=>{
    if(!ws.ready || typeof window==='undefined')return;
    const requested=new URLSearchParams(window.location.search).get('session');
    if(!requested||requested===lastLinkedRun.current)return;
    if(!ws.sessions.some(item=>item.id===requested))return;
    lastLinkedRun.current=requested;
    ws.selectSession(requested);
    setTab('dashboard');
  },[ws.ready,ws.sessions,ws.selectSession]);

  const [tab,setTab]=useState<'dashboard'|'analysis'|'records'>('dashboard');
  const userSelectedTab=useRef(false);
  const initialHydrationHandled=useRef(false);
  const [view,setView] = useState<TrackerGraph>('completion');
  const [clock,setClock] = useState(0);
  const isTracking = session?.status === 'running';
  const activeSessionId=session?.id;
  const storedReadings = session?.readings ?? EMPTY_READINGS;
  const locked = storedReadings.length>0 || isTracking || session?.status === 'completed' || session?.status === 'paused';
  const mode = trackerMode === 'baseline' ? 'baseline' : trackerMode === 'percentage' ? 'percentage' : 'manual';
  useEffect(()=>{
    if (!ws.ready || !activeSessionId || initialHydrationHandled.current) return;
    initialHydrationHandled.current=true;
    // The initialization default applies only once. Changing the active run
    // must not undo a deliberate New run → Setup or Review → Monitor transition.
    if (!userSelectedTab.current) setTab('dashboard');
  },[ws.ready,activeSessionId,session?.status]);
  useEffect(()=>{
    if (!isTracking) return;
    const handle = window.setInterval(()=>setClock(Date.now()),15000);
    return ()=>window.clearInterval(handle);
  },[isTracking]);

  const numbers = useMemo(()=>({
    tare:parseAmount(tare),thca:parseAmount(thca),other:parseAmount(other),
    start:parseAmount(startWeight),
    total:parseAmount(totalContent),acid:parseAmount(acidPercent,{max:100}),
    otherPercent:parseAmount(otherPercent,{max:100}),current:parseAmount(current),
    resolution:parseAmount(scaleResolution,{min:0.000001,max:100}),
    temp:measurementTempC.trim()===''?{value:null,error:null}:parseAmount(measurementTempC,{max:500}),
  }),[tare,thca,other,startWeight,totalContent,acidPercent,otherPercent,current,scaleResolution,measurementTempC]);
  const cfg: TrackerConfig | null = useMemo(()=>{
    if (mode==='baseline') {
      return numbers.start.value===null || numbers.thca.value===null ? null :
        trackerConfigFromScale(numbers.start.value,numbers.thca.value,validCannabinoid);
    }
    const t=numbers.tare.value;
    if(t===null) return null;
    if (mode==='percentage') {
      if(numbers.total.value===null||numbers.acid.value===null||numbers.otherPercent.value===null) return null;
      return trackerConfigFromPercent(t,numbers.total.value,numbers.acid.value,numbers.otherPercent.value,validCannabinoid);
    }
    if(numbers.thca.value===null||numbers.other.value===null) return null;
    return validatedTrackerConfig({tareG:t,thcaG:numbers.thca.value,otherG:numbers.other.value,cannabinoid:validCannabinoid});
  // A new live weight/temperature/note must NOT re-create the entire historical
  // point series or restart bootstrap fitting while a technician is typing.
  },[mode,numbers.start.value,numbers.tare.value,numbers.total.value,numbers.acid.value,
    numbers.otherPercent.value,numbers.thca.value,numbers.other.value,validCannabinoid]);
  const setup=useMemo(()=>cfg?trackerSetup(cfg):null,[cfg]);
  const points=useMemo(()=>cfg?restoreTrackerPoints(storedReadings,cfg):[],[cfg,storedReadings]);
  const allMeasurements=useMemo(()=>storedReadings.map(reading=>({
    ...reading,snapshot:cfg&&setup?trackerSnapshot(reading.weightG,cfg,setup):null,
  })),[storedReadings,cfg,setup]);
  const flagged=allMeasurements.filter(reading=>!reading.snapshot);
  const latestRaw=allMeasurements.at(-1);
  const currentSnapshot=cfg&&setup&&numbers.current.value!==null
    ? trackerSnapshot(numbers.current.value,cfg,setup):null;
  const last=points.at(-1);
  const analytics=useMemo(()=>cfg?analyzeTrackerSeries(points,cfg,Number(startedAt)) : null,[cfg,points,startedAt]);
  const kinetics=useTrackerKinetics(points,Number(startedAt),
    numbers.resolution.value??undefined,setup?.expectedCo2LossG,
    storedReadings,setup?.initialTotalG);
  const durationH = startedAt>0 && (isTracking?clock:(last?.timestamp??0))>startedAt
    ? ((isTracking?clock:last!.timestamp)-startedAt)/3600000 : null;
  const rateChange = analytics?.intervalRateChangeGph ?? null;
  const rateChangeDirection = rateChange===null||rateChange===0?'flat':rateChange>0?'up':'down';
  const elapsedAt = (timestamp:number) => startedAt>0 && timestamp>=startedAt
    ? smallTime((timestamp-startedAt)/3600000) : new Date(timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  const milestoneValue = analytics?.milestones.length ? analytics.milestones.map(m=>`${m.percent}%`).join(' · ') : 'None yet';
  const milestoneNote = analytics?.milestones.length
    ? analytics.milestones.map(m=>`${m.percent}% at ${elapsedAt(m.timestamp)}`).join(' · ')
    : '25%, 50% and 75% apparent completion crossings appear here when observed.';
  const showPostRunMassLoss = session?.status==='completed' && Boolean(cfg) && mode!=='baseline' && storedReadings.length>=2;
  const postRunMassLoss = showPostRunMassLoss && cfg ? analyzeMassLoss(
    cfg.thcaG+cfg.otherG, (storedReadings.at(-1)?.weightG??Number.NaN)-cfg.tareG, validCannabinoid) : null;
  function startSession(){
    if(!cfg||!setup||!ws.ready||session?.status!=='draft') return;
    ws.start();
    setTab('dashboard');
  }
  function addReading(){
    if(!isTracking||numbers.current.value===null||numbers.current.value<=0 ||
      storedReadings.length>=MAX_TRACKER_READINGS) return;
    const timestamp = Date.now();
    if(last && timestamp<=last.timestamp) return;
    ws.addReading({
      weightG:numbers.current.value,timestamp,
      ...(numbers.temp.value===null || numbers.temp.error?{}:{temperatureC:numbers.temp.value}),
      ...(measurementNote.trim()?{note:measurementNote.trim()}:{}),
    });
  }
  function exportCSV(){
    const text=trackerRawCSV(storedReadings,cfg,mode!=='baseline');
    const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='decarboxulator-tracker-readings.csv';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500);
  }

  return <div className="tracker-workbench" data-review={locked}>
    <div className="tracker-runbar tracker-session-toolbar" role="group" aria-label="Session controls">
      <div className="tracker-run-identity">
        <div className="tracker-run-copy">
          <span><span className="tracker-status-dot" data-status={session?.status??'draft'} aria-hidden="true"/>
            <b title={session?.title}>{session?.title??'Loading session…'}</b><i/>
            {session?.status==='completed'?'Ended':session?.status==='running'?'Recording':session?.status==='paused'?'Paused':'Ready'}
            <i/>{chem.acid} → {chem.neutral}<i/>{session?.readings.length??0} readings</span>
        </div>
      </div>
      <div className="tracker-runbar-actions">
        <span className="tracker-save-label" data-state={ws.saveState} role="status"
          title={ws.saveState==='saved'?'Changes stored in IndexedDB on this device':ws.saveState==='error'?'Changes are not saved':'Saving tracker data'}>
          {ws.saveState==='error'?<CloudOff size={13}/>:<HardDrive size={13}/>}
          <span>{ws.saveState==='saved'?'Saved':ws.saveState==='saving'?'Saving…':ws.saveState==='loading'?'Opening…':'Not saved'}</span>
        </span>
        <button type="button" className="tracker-mini-button" onClick={()=>setLibraryOpen(true)}
          disabled={!ws.ready||ws.recovering} title="Review tracker sessions"><Archive size={14}/> Sessions ({ws.sessions.length})</button>
        <button type="button" className="tracker-mini-button tracker-mini-button-primary" onClick={()=>{
          ws.newSession();setTab('dashboard');
        }} disabled={!ws.ready||ws.recovering||!canCreateTrackerSession(ws.sessions.length,ws.calculationCount)}>
          <Plus size={14}/> New run</button>
      </div>
    </div>
    <nav className="tracker-mode-bar" role="tablist" aria-label="Tracker workspace sections">
      {([
        ['dashboard','Dashboard',LayoutDashboard],
        ['records','Readings',ListChecks],
        ['analysis','Analysis',ChartNoAxesCombined],
      ] as const).map(([key,label,Icon])=>
        <button type="button" key={key} id={`tracker-tab-${key}`} role="tab"
          aria-controls={`tracker-panel-${key}`} aria-selected={tab===key}
          tabIndex={tab===key?0:-1}
          onClick={()=>{userSelectedTab.current=true;setTab(key);}}
          onKeyDown={event=>{
            const order=['dashboard','records','analysis'] as const;
            const index=order.indexOf(key);
            const next=event.key==='ArrowRight'?(index+1)%order.length:
              event.key==='ArrowLeft'?(index+order.length-1)%order.length:
              event.key==='Home'?0:event.key==='End'?order.length-1:-1;
            if(next>=0){
              event.preventDefault();userSelectedTab.current=true;setTab(order[next]);
              requestAnimationFrame(()=>document.getElementById('tracker-tab-'+order[next])?.focus());
            }
          }}>
          <Icon size={15} aria-hidden="true"/><span>{label}</span>
          {key==='records'&&storedReadings.length>0&&<small>{storedReadings.length}</small>}
        </button>)}
    </nav>
    {handoffBlocked&&<div className="tracker-warning-compact"><Notice variant="warning">
      The formulation handoff could not create a new tracker draft because the local run library is full.
      No existing run was changed. Free space in the library, then open the formulation action again.
      <button type="button" className="tracker-mini-button" onClick={()=>{clearTrackerHandoff();setHandoffBlocked(false);handoffHandled.current=true;}}>Dismiss</button>
    </Notice></div>}
    {handoffPausedTitle&&<div className="tracker-warning-compact"><Notice>
      Fresh tracker draft created from the formulation. The previously recording run "{handoffPausedTitle}" was paused, as when switching runs. Its readings are preserved; reopen it from Sessions to resume.
      <button type="button" className="tracker-mini-button" onClick={()=>setHandoffPausedTitle(null)}>Dismiss</button>
    </Notice></div>}
    {ws.error&&<div className="tracker-warning-compact"><Notice variant="warning">
      <div className="tracker-save-recovery" role="alert">
        <strong>{ws.conflict?'Saved run changed elsewhere':'Local autosave needs attention'}</strong>
        <span>{ws.error} {ws.conflict?'Recover local edits as separate runs when they conflict with saved records. Conflicting deletions are not replayed.':'Retry saving or export the current in-memory runs before leaving.'}</span>
        <div className="tracker-save-recovery-actions">
          <button type="button" className="tracker-mini-button" disabled={ws.recovering} onClick={ws.retrySave}>Retry save</button>
          {ws.conflict&&<button type="button" className="tracker-mini-button tracker-mini-button-primary" disabled={ws.recovering} onClick={ws.recoverSave}>Recover local edits</button>}
          <button type="button" className="tracker-mini-button" disabled={!ws.sessions.length} onClick={()=>{
            const url=URL.createObjectURL(new Blob([encodeTrackerArchive(ws.sessions)],{type:'application/json'}));
            const a=document.createElement('a');a.href=url;a.download='decarboxulator-recovery.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
          }}><Download size={13}/> Export backup</button>
        </div>
      </div>
    </Notice></div>}
    <div inert={ws.recovering} style={{display:'contents'}}>
    {tab==='dashboard'&&<TrackerDashboard
      ws={ws} session={session} cfg={cfg} setup={setup} latestSnapshot={latestRaw?.snapshot??null}
      latestWeightG={latestRaw?.weightG??null} currentSnapshot={currentSnapshot}
      isTracking={isTracking} mode={mode} locked={locked} readingCount={storedReadings.length}
      onStart={startSession} onReading={addReading}
      onReadings={()=>setTab('records')} onAnalysis={()=>setTab('analysis')}
    />}
    {tab==='analysis'&&<section className="tracker-tab-content tracker-analysis-view breakdown-surface"
      id="tracker-panel-analysis" role="tabpanel" aria-labelledby="tracker-tab-analysis">
    <Panel title="Kinetic modeling" detail="Robust nonlinear fitting · empirical mass-loss kinetics, not cannabinoid assay" className="panel-full"
       action={<button type="button" className="text-button" disabled={!storedReadings.length} onClick={exportCSV}>
        <Download size={14}/> Export CSV</button>}>
      <BreakdownGrid><BreakdownCard title="Conversion trajectory" detail="Time elapsed, CO2-only apparent conversion" kind="chart" wide>
        {session?.startedAt&&setup&&<KineticChart points={points} startedAt={session.startedAt} fit={kinetics} showTitle={false}
          flagged={flagged.map(p=>({timestamp:p.timestamp,weight:p.weightG,
            percent:100*(setup.initialTotalG-p.weightG)/setup.expectedCo2LossG}))}/>}
        {(!session?.startedAt||!setup)&&<Unavailable>No recorded series yet.</Unavailable>}</BreakdownCard>
        <BreakdownCard title="Fit diagnostics" kind="model">
        {kinetics?.status==='fitted'&&<>
          <div className="kinetic-fit-stats kinetic-fit-summary" aria-label="Modeled milestone forecasts">
            <div><span>Modeled 90% <FieldHelp label="Modeled 90%">{H.forecast}</FieldHelp></span><strong>{kinetics.forecast90Hours===null?'Not identifiable':smallTime(kinetics.forecast90Hours)}
              {kinetics.forecast90Range&&<small> 80% model range {smallTime(kinetics.forecast90Range[0])}–{smallTime(kinetics.forecast90Range[1])}</small>}</strong></div>
            <div><span>Modeled 95% <FieldHelp label="Modeled 95%">{H.forecast}</FieldHelp></span><strong>{kinetics.forecast95Hours===null?'Not identifiable':smallTime(kinetics.forecast95Hours)}
              {kinetics.forecast95Range&&<small> 80% model range {smallTime(kinetics.forecast95Range[0])}–{smallTime(kinetics.forecast95Range[1])}</small>}</strong></div>
          </div>
          <details className="tracker-fit-details">
            <summary>Detailed diagnostics</summary>
            <div className="kinetic-fit-stats" aria-label="Kinetic model statistics">
              <div><span>Best model · AICc <FieldHelp label="Best model · AICc">{H.aicc}</FieldHelp></span><strong>{kinetics.model?.replace(/-/g,' ')} · {formatNumber(kinetics.aicc??0,1)}</strong></div>
              <div><span>Effective k <FieldHelp label="Effective k">{H.k}</FieldHelp></span><strong>{formatNumber(kinetics.kPerHour??0,3)} <small>h⁻¹</small></strong></div>
              <div><span>R² / RMSE <FieldHelp label="R² / RMSE">{H.residuals}</FieldHelp></span><strong>{formatNumber(kinetics.rSquared??0,3)} / {formatNumber(kinetics.rmsePercent??0,2)} <small>pp</small></strong></div>
              <div><span>Latest 20% holdout RMSE <FieldHelp label="Latest 20% holdout RMSE">{H.holdout}</FieldHelp></span><strong>{kinetics.holdoutRmsePercent===null?'Not enough readings':
                formatNumber(kinetics.holdoutRmsePercent,2)+' pp'}</strong></div>
              <div><span>Shape β / induction <FieldHelp label="Shape β / induction">{H.shape}</FieldHelp></span><strong>{formatNumber(kinetics.shape??1,2)} / {smallTime(kinetics.inductionHours??null)}</strong></div>
              <div><span>Balance rounding σ <FieldHelp label="Balance rounding σ">{H.noise}</FieldHelp></span><strong>{kinetics.balanceNoisePp===null?'Not configured':formatNumber(kinetics.balanceNoisePp,3)+' pp'}</strong></div>
            </div>
          </details>
        </>}
        {kinetics&&kinetics.status!=='fitted'&&<Notice>{kinetics.reason} Kinetic forecasts unlock only when multiple
          time-separated observations establish an identifiable trend.</Notice>}
        {kinetics?.warnings.map(w=><Notice variant="warning" key={w}>{w}</Notice>)}
        {!kinetics&&<Unavailable>No fitted model available.</Unavailable>}</BreakdownCard>
        <BreakdownCard title="Additional charts" kind="chart"><div className="tracker-graph-tabs" role="group" aria-label="Choose additional tracker chart">
          {([
            ['completion','Completion'],['composition','Composition'],['loss','Mass loss'],['rate','Rate'],
          ] as [TrackerGraph,string][]).map(([id,label])=>
            <button type="button" key={id} aria-pressed={view===id}
              disabled={mode==='baseline'&&id==='composition'}
              title={mode==='baseline'&&id==='composition'?'Requires detailed sample composition, not just total scale weight':undefined}
              onClick={()=>setView(id)}>{label}</button>)}
        </div>
         {mode==='baseline'&&view==='composition'
           ? <Unavailable>Composition percentages require detailed sample and container measurements. Quick setup tracks mass-loss progress only.</Unavailable>
           :setup&&view!=='completion'?<SeriesChart points={points} mode={view} expectedLoss={setup.expectedCo2LossG} acidLabel={chem.acid} neutralLabel={chem.neutral}/>:
           view==='completion'?<p className="kinetic-secondary-note">Measured apparent conversion and the conditional kinetic fit appear in the main graph above.</p>:
            <Unavailable>Configure the starting sample to view readings.</Unavailable>}
        </BreakdownCard>
        {mode==='baseline'&&<BreakdownNotes><Notice>Quick setup uses the entire starting scale weight as the reference. It cannot report THCa or THC percentages of the contents without separating the container and other material. Those percentages are intentionally excluded from CSV exports.</Notice></BreakdownNotes>}<BreakdownCard title="Session statistics" kind="time" wide><Metrics>
          <Metric label="Elapsed" value={smallTime(analytics?.elapsedHours??durationH)}/>
          <Metric label="Readings (raw)" value={storedReadings.length}/>
          <Metric label="Average THC formation" value={analytics?.avgThcRateGph==null?'–':formatNumber(analytics.avgThcRateGph,4)} suffix="g/h"/>
          <Metric label="Latest interval rate" value={analytics?.intervalThcRateGph==null?'–':formatNumber(analytics.intervalThcRateGph,4)} suffix="g/h"/>
          <Metric label="Latest interval" value={smallTime(analytics?.lastIntervalHours??null)}/>
          <Metric label="Linear ETA from latest interval (descriptive only)" value={smallTime(analytics?.estimatedRemainingHours??null)}
            note={analytics?.recentLinearEtaRange?`Latest-interval ETA range ${smallTime(analytics.recentLinearEtaRange.minHours)} to ${smallTime(analytics.recentLinearEtaRange.maxHours)} over the last ${analytics.recentLinearEtaRange.count} readings (diagnostic only; it moves with each single interval).`:undefined}/>
          <Metric label="Smoothed ETA, trailing 3 intervals (descriptive only)" value={smallTime(analytics?.smoothedEstimatedRemainingHours??null)}
            note={analytics?.smoothedEstimatedRemainingHours!=null&&analytics.smoothedThcRateGph!=null&&analytics.smoothedSpanHours!=null?
              `Duration-weighted average rate ${formatNumber(analytics.smoothedThcRateGph,4)} g/h over the actual ${smallTime(analytics.smoothedSpanHours)} of the last 3 intervals. Separate from the latest-interval ETA above and from modeled milestones; not a kinetic prediction.`:
              smoothedEtaUnavailableReason({intervalCount:trackerIntervalRates(points).length,
                spanHours:analytics?.smoothedSpanHours??null,rateGph:analytics?.smoothedThcRateGph??null,
                completionPercent:last?.snapshot.completion??null})}/>
          <Metric label="Peak interval rate" value={analytics?.peakIntervalRateGph==null?'–':formatNumber(analytics.peakIntervalRateGph,4)} suffix="g/h"
            note={analytics?.peakIntervalEndTimestamp?`Observed interval ending ${elapsedAt(analytics.peakIntervalEndTimestamp)}`:undefined}/>
          <Metric label="15-minute window rate" value={analytics?.windowRates[0]?.rateGph==null?'–':formatNumber(analytics.windowRates[0].rateGph,4)} suffix="g/h"
            note={analytics?.windowRates[0]?.spanHours?`Average over the actual ${smallTime(analytics.windowRates[0].spanHours)} ending at the latest reading.`:undefined}/>
          <Metric label="30-minute window rate" value={analytics?.windowRates[1]?.rateGph==null?'–':formatNumber(analytics.windowRates[1].rateGph,4)} suffix="g/h"
            note={analytics?.windowRates[1]?.spanHours?`Average over the actual ${smallTime(analytics.windowRates[1].spanHours)} ending at the latest reading.`:undefined}/>
          <Metric label="Since first reading" value={analytics?.sinceFirstRateGph==null?'–':formatNumber(analytics.sinceFirstRateGph,4)} suffix="g/h"
            note={analytics?.sinceFirstSpanHours?`Average over ${smallTime(analytics.sinceFirstSpanHours)} from the first recorded reading.`:undefined}/>
          <Metric label="Observed milestones" value={milestoneValue} note={milestoneNote}/>
        </Metrics>
        {rateChange!==null&&<p className="tracker-rate-badge-line">
          <span className="tracker-rate-badge" data-direction={rateChangeDirection}>{rateChange>0?'+':rateChange<0?'−':''}{formatNumber(Math.abs(rateChange),4)} g/h</span>
          <span>latest interval rate change vs previous interval (rate {rateChangeDirection==='up'?'up':rateChangeDirection==='down'?'down':'unchanged'}; descriptive only, not inherently good or bad)</span>
        </p>}
        </BreakdownCard>{showPostRunMassLoss&&<BreakdownCard title="Mass-loss estimate (post-run)" kind="model">
          {postRunMassLoss&&cfg?<>
            <Metrics>
              <Metric label={`Inferred starting ${chem.acid} (if complete)`} value={formatNumber(postRunMassLoss.thcaGrams,4)} suffix="g"/>
              <Metric label="Inferred acid share of starting content" value={formatNumber(postRunMassLoss.thcaPercent,2)} suffix="%"/>
              <Metric label="Observed mass loss" value={formatNumber(postRunMassLoss.lossGrams,4)} suffix="g"/>
              <Metric label={`Assumed starting ${chem.acid} (run setup)`} value={formatNumber(cfg.thcaG,4)} suffix="g"/>
            </Metrics>
            <Notice>Conditional estimate only. It assumes this run reached complete conversion and all observed mass loss was CO2 from {chem.acid}. It is not a measured potency and does not change this run's setup or readings. <a href={getTool('analysis').path}>Open the {chem.acid} analyzer</a> for a standalone calculation.</Notice>
          </>:<Unavailable>{`The recorded mass change cannot be explained by CO2 from ${chem.acid} alone under the starting masses in this run. Other volatile loss or a setup value may be involved.`}</Unavailable>}
        </BreakdownCard>}<BreakdownNotes>{analytics?.massRebound?<Notice variant="warning">The newest weight increased. This may be scale variation or a changed setup; the interval rate is negative. Verify the reading before interpreting trends.</Notice>:null}
          <details className="tracker-fit-details"><summary>About these estimates and the kinetic fit</summary><Notice>Fits compare first-order, stretched exponential, and optional induction models using robust
            residual weighting and small-sample AICc. With at least 12 readings, a time-blocked holdout tests
            the fitted family against later measurements before forecasts are enabled.
            The shaded 80% envelope is a conditional residual-resampling
            model-sensitivity band, <strong>not</strong> a chemical conversion or assay confidence interval.
            When balance readability is provided, independent quantization of the starting and subsequent scale readings
            supplies a lower noise floor; it does not cover systematic instrument errors.
            Estimated k is empirical for this run, not a temperature-normalized Arrhenius rate constant.
            Variable temperature, volatile loss, heat-up lag, and scale uncertainty may invalidate extrapolation.
            Linear ETA above is a separate naive comparison, not a kinetic prediction. Window rates are descriptive averages over their actual timestamp spans. The smoothed ETA is a separate descriptive extrapolation from the duration-weighted average rate over the trailing three intervals; it is not derived from the window rates and not a kinetic prediction. The peak is the highest measured interval average. Milestones mark the first reading at or above each threshold. The latest-interval ETA range shows how much the single-interval extrapolation moved between readings.</Notice></details>
      </BreakdownNotes></BreakdownGrid>
    </Panel>

    </section>}
    {tab==='records'&&<section className="tracker-tab-content tracker-records-view"
      id="tracker-panel-records" role="tabpanel" aria-labelledby="tracker-tab-records">
    <Panel title="Measurement log" detail={`${storedReadings.length} timestamped readings · ${flagged.length} flagged · most recent first`} className="panel-full">
       {storedReadings.length ? <>
        <ScrollView className="tracker-table-wrap" orientation="horizontal" viewportLabel="Measurement log columns"><table className="readings-table">
          <thead><tr><th scope="col">#</th><th scope="col">Time</th><th scope="col">Scale weight (g)</th>
             <th scope="col">Inferred CO2 loss <FieldHelp label="Inferred CO2 loss">{H.progress}</FieldHelp></th><th scope="col">Apparent % <FieldHelp label="Apparent percentage">{H.progress}</FieldHelp></th><th scope="col">Temp (°C) <FieldHelp label="Recorded temperature">{H.temperature}</FieldHelp></th>
             <th scope="col">Note</th><th scope="col">Action</th></tr></thead>
           <tbody>{allMeasurements.map((point,i)=><tr key={point.timestamp} data-flagged={!point.snapshot}>
            <td>{i+1}</td>
            <td>{new Date(point.timestamp).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'})}</td>
            <td>{formatNumber(point.weightG,4)}</td>
             <td>{setup?formatNumber(setup.initialTotalG-point.weightG,4)+' g':'–'}</td>
             <td>{point.snapshot?formatNumber(point.snapshot.completion,2)+'%':
               <span className="tracker-invalid-reading">Outside model</span>}</td>
             <td>{point.temperatureC==null?'–':formatNumber(point.temperatureC,1)}</td>
             <td title={point.note??''} className="tracker-note-cell">{point.note||'–'}</td>
             <td><button type="button" className="text-button" aria-label={`Remove reading ${i+1}`}
               disabled={session?.status==='completed'}
               title={session?.status==='completed'?'Reopen the completed run to edit readings':'Delete this measurement'}
               onClick={()=>{if(window.confirm(`Remove reading ${i+1} (${formatNumber(point.weightG,4)})?`))ws.removeReading(i);}}>
              <Trash2 size={14}/></button></td>
          </tr>).reverse()}</tbody>
        </table></ScrollView>
         {storedReadings.length>=MAX_TRACKER_READINGS&&<Notice variant="warning">The {MAX_TRACKER_READINGS}-reading limit is reached. Export your results and begin another session; this one remains preserved.</Notice>}
      </> : <Unavailable>Your measurements will appear here as they are recorded.</Unavailable>}
    </Panel>

    </section>}
    {libraryOpen&&<TrackerSessionLibrary sessions={ws.sessions} activeId={ws.activeId}
      onClose={()=>setLibraryOpen(false)}
      onOpen={id=>{ws.selectSession(id);setTab('dashboard');setLibraryOpen(false);}}
      onClone={id=>{ws.cloneSession(id);setTab('dashboard');setLibraryOpen(false);}}
      onDelete={ws.removeSession} onComplete={ws.markSessionComplete} onReopen={ws.reopenSession}
      onImport={ws.importBackup} saveState={ws.saveState}/>}
    </div>
  </div>;
}
