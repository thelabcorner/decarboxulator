import { BreakdownCard, BreakdownGrid, BreakdownNotes } from './BreakdownDashboard';
import { FieldHelp } from './FieldHelp';
import { PRESSURE_HELP as HELP } from '../lib/pressureTrackerHelp';
import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, ChartNoAxesCombined, ChevronDown, Clock3, Download, LayoutDashboard, ListChecks, ListPlus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { HeadspaceEditor } from './HeadspaceEditor';
import { MathEquation } from './MathNotation';
import {Co2DissolutionEditor, CO2_DISSOLUTION_DEFAULTS, getDissolution} from './Co2DissolutionEditor';
import { HEADSPACE_DEFAULTS, resolveHeadspace } from '../lib/headspace';
import { NumberField } from './NumberField';
import { CannabinoidSelector } from './CannabinoidSelector';
import { FieldGrid, Metric, Metrics, Notice, Panel, Selector, Unavailable } from './ui';
import { WorkspaceActions } from './WorkspaceActions';
import { useCalculatorWorkspace } from '../lib/useCalculatorWorkspace';
import { formatNumber, parseAmount } from '../lib/decarb';
import { parseTemperature, toKelvin } from '../lib/pressure';
import { cannabinoidChemistry, DEFAULT_ACID_CANNABINOID } from '../lib/cannabinoids';
import { asAbsolutePsi, parsePressureReading, parseVentLog, parsePressureLog,
  pressureTracker, type VentEvent, type PressureTrackerMode } from '../lib/pressureTracker';
import './TrackerDashboard.css';
import { useRecordPreview } from '../lib/recordPreview';
import './PressureTrackerWorkbench.css';

export const DEFAULTS = {
  ...HEADSPACE_DEFAULTS,
  ...CO2_DISSOLUTION_DEFAULTS,
  unit:'g' as const,
  cannabinoid:DEFAULT_ACID_CANNABINOID,
  sampleG:'',acidPercent:'',headspaceFloz:'',ambientPsi:'14.6959488',
  pressureRunStarted:'no' as 'yes'|'no',
  pressureBasis:'psia' as 'psia' | 'psig',
  pressureTrackerMode:'seal' as PressureTrackerMode,
  initialPressure:'',initialGasTemp:'',
  currentPressure:'',currentGasTemp:'',
  targetPercent:'90',
  ventAccounting:'counted' as 'counted' | 'recorded',ventCount:'0',
  ventBeforePressure:'16',ventAfterPressure:'14.6959488',
  ventBeforeTemp:'21',ventAfterTemp:'21',
  ventLog:'[]',pressureLog:'[]',
};
const fmt=(n:number,d=2)=>formatNumber(n,d);
const val=(n:number)=>String(Number(n.toPrecision(11)));

function PressureProgressChart({points}:{points:ReturnType<typeof parsePressureLog>}) {
  if(!points?.length) return <Unavailable>Record pressure snapshots to start the chart.</Unavailable>;
  const ordered=[...points].sort((a,b)=>a.timestamp-b.timestamp);
  const first=ordered[0].timestamp,last=ordered.at(-1)!.timestamp;
  const span=last-first;
  const raw=ordered.map(p=>p.apparentPercent);
  const lo=Math.min(0,...raw),hi=Math.max(100,...raw),range=Math.max(1,hi-lo);
  const x=(i:number)=>span>0?50+500*(ordered[i].timestamp-first)/span:
    ordered.length===1?300:50+500*i/(ordered.length-1);
  const y=(value:number)=>160-(value-lo)*130/range;
  return <div className="pressure-tracker-chart-wrap">
    <div className="pressure-tracker-chart-legend"><span className="pressure-tracker-chart-key"/> Apparent CO2-equivalent progress</div>
    <svg viewBox="0 0 600 205" role="img" aria-label={ordered.length+' recorded apparent-conversion observations over time'}>
      {[0,.25,.5,.75,1].map(step=>{
        const value=lo+range*step,Y=y(value);
        return <g key={step}><line x1="50" x2="550" y1={Y} y2={Y} stroke="currentColor" strokeOpacity=".13"/>
          <text x="42" y={Y+4} fontSize="11" textAnchor="end" fill="currentColor">{fmt(value,1)}%</text></g>;
      })}
      {ordered.length>1&&<polyline fill="none" stroke="var(--accent)" strokeWidth="2"
        strokeLinejoin="round" strokeLinecap="round"
        points={ordered.map((point,i)=>x(i)+','+y(point.apparentPercent)).join(' ')}/>}
      {ordered.map((point,i)=><circle key={point.timestamp+'-'+i} cx={x(i)} cy={y(point.apparentPercent)}
        r="3" fill="var(--accent)">
        <title>{new Date(point.timestamp).toLocaleString()}: {fmt(point.apparentPercent,3)}% at {fmt(point.pressureAbsPsi,3)} PSIA</title>
      </circle>)}
      <text x="50" y="193" fontSize="11" fill="currentColor">{new Date(first).toLocaleTimeString()}</text>
      <text x="550" y="193" fontSize="11" fill="currentColor" textAnchor="end">{new Date(last).toLocaleTimeString()}</text>
    </svg>
    <p className="pressure-tracker-help">Observed points only. Connecting lines are visual aids, not kinetic fits or forecasts.</p>
  </div>;
}

export function PressureTrackerWorkbench() {
  const preview=useRecordPreview();
  const ws=useCalculatorWorkspace('pressure-tracker',DEFAULTS);
  const [setupStep,setSetupStep]=useState<'sample'|'baseline'>('sample');
  const [tab,setTab]=useState<'dashboard'|'records'|'analysis'>('dashboard');
  const tabs=[['dashboard','Dashboard',LayoutDashboard],['records','Readings',ListChecks],['analysis','Analysis',ChartNoAxesCombined]] as const;
  function openTab(next:typeof tab){setTab(next);requestAnimationFrame(()=>document.getElementById('pressure-tab-'+next)?.focus());}
  const s=ws.values;
  const chem=cannabinoidChemistry(s.cannabinoid);
  const ambient=parseAmount(s.ambientPsi,{min:Number.MIN_VALUE});
  const sample=parseAmount(s.sampleG,{min:Number.MIN_VALUE});
  const acid=parseAmount(s.acidPercent,{max:100,min:Number.MIN_VALUE});
  const volume=resolveHeadspace(s,s.headspaceFloz,s.sampleG);
  const dissolution=getDissolution(s);
  const initialTemp=parseTemperature(s.initialGasTemp,'C');
  const currentTemp=parseTemperature(s.currentGasTemp,'C');
  const initialRaw=parsePressureReading(s.initialPressure);
  const currentRaw=parsePressureReading(s.currentPressure);
  const target=parseAmount(s.targetPercent,{max:100});
  const initialAbs=initialRaw.value===null||ambient.value===null?null:
    asAbsolutePsi(initialRaw.value,s.pressureBasis,ambient.value);
  const currentAbs=currentRaw.value===null||ambient.value===null?null:
    asAbsolutePsi(currentRaw.value,s.pressureBasis,ambient.value);
  const mode=s.pressureTrackerMode;
  const beforeRaw=parsePressureReading(s.ventBeforePressure);
  const afterRaw=parsePressureReading(s.ventAfterPressure);
  const beforeTemp=parseTemperature(s.ventBeforeTemp,'C');
  const afterTemp=parseTemperature(s.ventAfterTemp,'C');
  const beforeAbs=beforeRaw.value===null||ambient.value===null?null:
    asAbsolutePsi(beforeRaw.value,s.pressureBasis,ambient.value);
  const afterAbs=afterRaw.value===null||ambient.value===null?null:
    asAbsolutePsi(afterRaw.value,s.pressureBasis,ambient.value);
  const counted=parseAmount(s.ventCount,{max:500});
  const event:VentEvent|null=beforeAbs===null||afterAbs===null||
    beforeTemp.value===null||afterTemp.value===null ? null : {
      beforePsi:beforeAbs,afterPsi:afterAbs,
      beforeTempC:beforeTemp.value,afterTempC:afterTemp.value,count:1,
    };
  // V cancels from the before/after moles comparison. A temperature-corrected
  // inventory must actually fall before it qualifies as a measured vent.
  const eventValid=event!==null &&
    event.beforePsi/toKelvin(event.beforeTempC,'C') >
    event.afterPsi/toKelvin(event.afterTempC,'C');
  const loggedVents=useMemo(()=>parseVentLog(s.ventLog)??[],[s.ventLog]);
  const readings=useMemo(()=>parsePressureLog(s.pressureLog)??[],[s.pressureLog]);
  const locked=s.pressureRunStarted==='yes'||readings.length>0;
  const sampleReady=sample.value!==null&&acid.value!==null&&volume.value!==null;
  const baselineReady=sampleReady&&initialAbs!==null&&initialTemp.value!==null&&ambient.value!==null&&(s.co2Dissolution==='off'||dissolution.value!==null);
  const countedValid=counted.value!==null && Number.isSafeInteger(counted.value);
  const vents:VentEvent[]|null=mode==='seal'?[]:
    s.ventAccounting==='recorded'?loggedVents:
    countedValid && (counted.value===0 || eventValid) ?
      (counted.value===0?[]:[{...event!,count:counted.value!}]):null;
  const valid=sample.value!==null&&acid.value!==null&&volume.value!==null&&
    initialAbs!==null&&currentAbs!==null&&initialTemp.value!==null&&
    currentTemp.value!==null&&target.value!==null&&ambient.value!==null&&vents!==null&&
    (s.co2Dissolution==='off'||dissolution.value!==null);
  const result=valid?pressureTracker({
    mode,sampleG:sample.value!,acidPercent:acid.value!,
    headspaceFloz:volume.value!,initialPsi:initialAbs!,initialTempC:initialTemp.value!,
    currentPsi:currentAbs!,currentTempC:currentTemp.value!,targetPercent:target.value!,
    vents:vents!,cannabinoid:s.cannabinoid,
    ...(dissolution.value?{dissolution:dissolution.value}:{}),
  },ambient.value!):null;

  function setPressureBasis(next:'psia'|'psig') {
    if(next===s.pressureBasis)return;
    const a=ambient.value;
    const patch:Partial<typeof s>={pressureBasis:next};
    if(a!==null) {
      for(const key of ['initialPressure','currentPressure','ventBeforePressure','ventAfterPressure'] as const) {
        const n=parsePressureReading(s[key]).value;
        const absolute=n===null?null:asAbsolutePsi(n,s.pressureBasis,a);
        if(absolute!==null)patch[key]=val(next==='psia'?absolute:absolute-a);
      }
    }
    ws.setFields(patch);
  }
  function addEvent() {
    if(!eventValid||!event||loggedVents.length>=100||mode!=='vent')return;
    ws.setField('ventLog',JSON.stringify([...loggedVents,event]));
  }
  function record() {
    if(!locked||!result||currentAbs===null||currentTemp.value===null||readings.length>=200)return;
    ws.setField('pressureLog',JSON.stringify([...readings,{
      timestamp:new Date().getTime(),pressureAbsPsi:currentAbs,tempC:currentTemp.value,
      apparentPercent:result.apparentPercent,ventedMol:result.ventedMol,
    }]));
  }
  function exportCsv() {
    if(!readings.length)return;
    const rows=['time_iso,pressure_abs_psi,temperature_c,apparent_percent,vented_mol',
      ...readings.map(r=>[new Date(r.timestamp).toISOString(),r.pressureAbsPsi,
        r.tempC,r.apparentPercent,r.ventedMol].join(','))];
    const url=URL.createObjectURL(new Blob([rows.join('\n')+'\n'],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='decarboxulator-pressure-readings.csv';
    document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  const latest=readings.at(-1);
  const progress=locked?(result?.apparentPercent??(s.currentPressure===''&&s.currentGasTemp===''?latest?.apparentPercent??null:null)):null;
  function resetRun(){if(locked&&!window.confirm('Reset this run and clear its readings?'))return;ws.reset();setSetupStep('sample');setTab('dashboard');}
  function startRun(){if(!baselineReady||!ws.ready)return;ws.setFields({pressureRunStarted:'yes',currentPressure:'',currentGasTemp:''});}
  function editBaseline(){if(readings.length||loggedVents.length||Number(s.ventCount)>0)return;ws.setField('pressureRunStarted','no');setSetupStep('baseline');}
  const analysis=<BreakdownGrid><BreakdownCard title="Progress history" kind="chart" wide><PressureProgressChart points={readings}/></BreakdownCard>
      <BreakdownCard title="Gas balance" kind="model" wide>
        {locked&&result&&<Metrics>
          <Metric label="Conditional target pressure (not a limit)" value={result.targetPressureAbsPsi===null?'-':fmt(result.targetPressureAbsPsi)} suffix="PSIA"/>
          <Metric label="Theoretical CO2 capacity" value={fmt(result.theoreticalCo2G,4)} suffix="g"/>
          <Metric label="Current absolute pressure" value={fmt(currentAbs!,3)} suffix="PSIA"/>
          <Metric label="Retained inventory change" value={fmt(result.retainedChangeMol,6)} suffix="mol"/>
          <Metric label="Pressure readout sensitivity" value={fmt(result.percentagePointsPerPsi,3)} suffix="pp/PSI"/>
          <Metric label="Gas accounted for by vents" value={fmt(result.ventedMol,6)} suffix="mol"/>
          {s.co2Dissolution==='on'&&<Metric label="CO2 dissolved at equilibrium" value={fmt(result.dissolvedCo2Mol,6)} suffix="mol"/>}
        </Metrics>}{(!locked||!result)&&<Unavailable>No valid gas balance available.</Unavailable>}
      </BreakdownCard><BreakdownNotes>
    <details className="pressure-tracker-derivation" aria-label="Calculation methodology">
      <summary><AlertTriangle size={15}/> Calculation method &amp; interpretation</summary>
      <MathEquation compact label="01 / GAS INVENTORY"
        tex={String.raw`n_{g,t}=\frac{P_tV_g}{RT_t}\qquad n_{g,0}=\frac{P_0V_g}{RT_0}`}
        caption="Temperature-corrected initial and current total gas inventory at fixed headspace."/>
      <MathEquation compact label="02 / VENT MASS BALANCE"
        tex={String.raw`n_{\mathsf{generated}}=n_{g,t}-n_{g,0}+\sum_j\frac{V_g}{R}\left(\frac{P_{j,b}}{T_{j,b}}-\frac{P_{j,a}}{T_{j,a}}\right)`}
        caption="Measured before/after vent pressures and temperatures. Counted cycles approximate repeated identical events."/>
      {s.co2Dissolution==='on'&&<MathEquation compact label="03 / DISSOLVED CARBON DIOXIDE"
        tex={String.raw`\begin{aligned}P_{\mathsf{CO_2}}&=P_{\mathsf{total}}-P_{\mathsf{inert}}\\n_{\mathsf{diss}}&=k_HV_{\ell}\frac{P_{\mathsf{CO_2}}}{P_{\mathsf{atm}}}\end{aligned}`}
        caption="Optional equilibrium correction with inferred CO2 partial pressure; no gas analyzer is required."/>}
      <p>The derived gas equivalent is divided by the selected {chem.acid} theoretical CO2 capacity to estimate apparent completion. Results outside 0 to 100% are flagged rather than clipped. Short, well-mixed vents are assumed to reduce all gas species proportionally. Significant dissolution, exsolution, gas production or inflow during a vent cannot be resolved by the pressure drop alone.</p>
      <p>Any initial air, water vapor, solvents, other evolved gases, leaks, gas uptake or change in
        free headspace can invalidate the CO2-only interpretation. Gas composition and actual
        molecular conversion are not measured. An emergency relief system must never be treated
        as the metering element.</p>
    </details></BreakdownNotes></BreakdownGrid>;
  if(preview)return <section className="saved-model-preview" aria-label="Pressure tracker recalculated details">
    <div className="saved-model-preview-summary"><strong>Apparent CO2-equivalent progress</strong><output>{progress===null?'Unavailable':fmt(progress)+'%'}</output>
    <p>Conditional gas inventory model, not measured molecular conversion or a pressure rating.</p>
    <dl className="calculator-app-stats">
      <div><dt>Starting pressure</dt><dd>{initialAbs===null?'-':fmt(initialAbs,3)} <small>PSIA</small></dd></div>
      <div><dt>Latest saved pressure</dt><dd>{latest?fmt(latest.pressureAbsPsi,3):'-'} <small>PSIA</small></dd></div>
      <div><dt>Inferred CO2 equivalent</dt><dd>{locked&&result?fmt(result.co2EquivalentG,4):'-'} <small>g</small></dd></div>
      <div><dt>Recorded readings</dt><dd>{readings.length}</dd></div>
    </dl></div>
    <div className="breakdown-surface">{analysis}</div>
  </section>;
  return <div className="pressure-tracker-workbench tracker-workbench">
    <div className="tracker-runbar pressure-tracker-header tracker-session-toolbar" role="group" aria-label="Session controls">
      <div className="tracker-run-identity">
        <div className="tracker-run-copy">
          <span><span className="tracker-status-dot" data-status={locked?'running':'draft'} aria-hidden="true"/>
            <b>{locked?'Recording':'Setup'}</b><i/>{mode==='seal'?'Sealed model':'Vented model'}<i/>{readings.length} readings</span>
        </div>
      </div>
      <div className="tracker-runbar-actions">
        <WorkspaceActions onReset={resetRun} shareUrl={ws.shareUrl} tool="Pressure tracker"
          result={locked&&result?fmt(result.apparentPercent)+'% apparent progress':null}/>
      </div>
    </div>
    <nav className="tracker-mode-bar" role="tablist" aria-label="Pressure tracker sections">
      {tabs.map(([key,label,Icon],index)=><button key={key} type="button" id={'pressure-tab-'+key}
        role="tab" aria-controls={'pressure-panel-'+key} aria-selected={tab===key} tabIndex={tab===key?0:-1}
        onClick={()=>setTab(key)} onKeyDown={event=>{
          const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:
            event.key==='Home'?0:event.key==='End'?tabs.length-1:-1;
          if(next>=0){event.preventDefault();openTab(tabs[next][0]);}
        }}><Icon size={15} aria-hidden="true"/><span>{label}</span>{key==='records'&&readings.length>0&&<small>{readings.length}</small>}</button>)}
    </nav>
    <div className="pressure-tracker-model-limits">
      <AlertTriangle size={14} aria-hidden="true"/>
      <span>Model estimate only · not a pressure rating. Sealed heated vessels can rupture.</span>
      <details><summary>Assumptions &amp; limitations</summary>
        <p>{mode==='seal'
          ? 'No intentional gas release; initial trapped gas is temperature corrected.'
          : 'Vents require before/after pressure and temperature measurements. All releases must be accounted for.'}
          The model excludes unmeasured vapor, leaks, changing gas volume and structural failure. An initial vacuum
          does not make a heated sealed vessel safe.</p>
      </details>
    </div>
    <section className="tracker-dashboard pressure-tracker-dashboard" id="pressure-panel-dashboard" role="tabpanel"
      aria-labelledby="pressure-tab-dashboard" hidden={tab!=='dashboard'}>
    <div className="tracker-dashboard-board pressure-tracker-columns">
      <div className="tracker-dashboard-entry">
        <div className="tracker-dashboard-panel-heading">
          <div className="tracker-dashboard-panel-icon"><SlidersHorizontal size={18} strokeWidth={1.8}/></div>
          <div className="tracker-dashboard-panel-title"><h2>{locked?'Add measurement':'Session setup'}</h2>
            <p>{locked?'Enter measured values':setupStep==='sample'?'Describe the starting sample':'Enter the initial gas readings'}</p></div>
          <span className="tracker-dashboard-state" data-status={locked?'running':'draft'}><span aria-hidden="true"/>{locked?'Recording':'Not started'}</span>
        </div>
        <div className="tracker-dashboard-controls">
        {!locked?<div className="pressure-setup-flow">
          <div className="pressure-setup-steps" aria-label="Setup steps">
            <button type="button" aria-current={setupStep==='sample'?'step':undefined} onClick={()=>setSetupStep('sample')}><span>1</span> Sample</button>
            <button type="button" aria-current={setupStep==='baseline'?'step':undefined} disabled={!sampleReady} onClick={()=>setSetupStep('baseline')}><span>2</span> Initial gas</button>
          </div>
          <div hidden={setupStep!=='sample'} className="pressure-setup-page">
            <CannabinoidSelector context="tracker" value={s.cannabinoid} onChange={v=>ws.setField('cannabinoid',v)}/>
            <div className="tracker-dashboard-fields">
              <NumberField label="Sample mass" help={HELP.material} value={s.sampleG} suffix="g" onChange={v=>ws.setField('sampleG',v)} error={s.sampleG?sample.error:null} min={0.000001}/>
              <NumberField label={chem.acid+' fraction'} help={HELP.fraction} value={s.acidPercent} suffix="%" onChange={v=>ws.setField('acidPercent',v)} error={s.acidPercent?acid.error:null} max={100}/>
            </div>
          <HeadspaceEditor fields={s} sampleMassG={s.sampleG} manualFloz={s.headspaceFloz}
            onField={(key,value)=>ws.setFields({[key]:value})} onManual={v=>ws.setField('headspaceFloz',v)}
            disabled={locked}/>
            <button type="button" className="tracker-dashboard-primary" disabled={!sampleReady||!ws.ready} onClick={()=>setSetupStep('baseline')}>Continue <ArrowRight size={17}/></button>
          </div>
          <div hidden={setupStep!=='baseline'} className="pressure-setup-page">
            <Selector label="Pressure reading reference" help={HELP.basis} value={s.pressureBasis} onChange={setPressureBasis}
              options={[{value:'psia',label:'Absolute · PSIA'},{value:'psig',label:'Gauge · PSIG'}]}/>
            {s.pressureBasis==='psig'&&<NumberField label="Surrounding atmosphere" help={HELP.ambient} value={s.ambientPsi} suffix="PSIA"
              onChange={v=>ws.setField('ambientPsi',v)} error={ambient.error} min={0.000001}/>}
            <div className="tracker-dashboard-fields">
              <NumberField label="Initial pressure" help={HELP.initialPressure} value={s.initialPressure}
                onChange={v=>ws.setField('initialPressure',v)} suffix={s.pressureBasis.toUpperCase()} min={s.pressureBasis==='psia'?0:-1e9}
                error={s.initialPressure?initialRaw.error??(initialAbs===null?'Negative absolute pressure':null):null}/>
              <NumberField label="Initial gas temperature" help={HELP.initialTemperature} value={s.initialGasTemp} suffix="°C"
                onChange={v=>ws.setField('initialGasTemp',v)} min={-273.14999} error={s.initialGasTemp?initialTemp.error:null}/>
            </div>
            <div className="tracker-dashboard-guidance">Initial gas readings must represent the starting conditions before measurable gas generation.</div>
            <details className="tracker-dashboard-optional pressure-advanced">
              <summary><SlidersHorizontal size={15}/> Advanced settings <span className="pressure-setting-value">{mode==='vent'?'Vented':s.co2Dissolution==='on'?'CO2 correction on':'Default model'}</span><ChevronDown size={15}/></summary>
              <div className="pressure-advanced-body">
                <Selector label="Accounting mode" help={HELP.mode} value={mode} onChange={v=>ws.setField('pressureTrackerMode',v)}
                  options={[{value:'seal',label:'Seal'},{value:'vent',label:'Vent'}]}/>
                {s.pressureBasis==='psia'&&<NumberField label="Surrounding atmosphere" help={HELP.ambient} value={s.ambientPsi} suffix="PSIA"
                  onChange={v=>ws.setField('ambientPsi',v)} error={ambient.error} min={0.000001}/>}
          <Co2DissolutionEditor fields={s} disabled={locked}
            onChange={(key,value)=>ws.setFields({[key]:value})}/>
              </div>
            </details>
            <button type="button" className="tracker-dashboard-primary" disabled={!baselineReady||!ws.ready} onClick={startRun}>Start tracking <ArrowRight size={17}/></button>
          </div>
        </div>:<>
          <div className="tracker-dashboard-fields">
            <NumberField label="Current pressure" help={HELP.currentPressure} value={s.currentPressure}
              onChange={v=>ws.setField('currentPressure',v)} suffix={s.pressureBasis.toUpperCase()}
              min={s.pressureBasis==='psia'?0:-1e9} error={s.currentPressure?currentRaw.error??(currentAbs===null?'Negative absolute pressure':null):null} prominent/>
            <NumberField label="Current gas temperature" help={HELP.currentTemperature} value={s.currentGasTemp} suffix="°C"
              onChange={v=>ws.setField('currentGasTemp',v)} min={-273.14999} error={s.currentGasTemp?currentTemp.error:null}/>
          </div>
          {mode==='vent'&&<details className="tracker-dashboard-optional pressure-advanced"><summary><SlidersHorizontal size={15}/> Vent accounting <ChevronDown size={15}/></summary><div className="pressure-advanced-body">
      <Selector label="Vent accounting" help={HELP.ventAccounting} value={s.ventAccounting} onChange={v=>ws.setField('ventAccounting',v)}
        options={[{value:'counted',label:'Counted identical vents'},{value:'recorded',label:'Measured event log'}]}/>
      <FieldGrid>
        <NumberField label="Immediately before vent" help={HELP.ventPressure} value={s.ventBeforePressure}
          onChange={v=>ws.setField('ventBeforePressure',v)} suffix={s.pressureBasis.toUpperCase()}
          min={s.pressureBasis==='psia'?0:-1e9}
          error={beforeRaw.error??(beforeAbs===null?'Negative absolute pressure':null)}/>
        <NumberField label="Immediately after vent" help={HELP.ventPressure} value={s.ventAfterPressure}
          onChange={v=>ws.setField('ventAfterPressure',v)} suffix={s.pressureBasis.toUpperCase()}
          min={s.pressureBasis==='psia'?0:-1e9}
          error={afterRaw.error??(afterAbs===null?'Negative absolute pressure':null)}/>
      </FieldGrid>
      <FieldGrid>
        <NumberField label="Gas temperature before" help={HELP.ventTemperature} value={s.ventBeforeTemp} suffix="°C"
          onChange={v=>ws.setField('ventBeforeTemp',v)} min={-273.14999} error={beforeTemp.error}/>
        <NumberField label="Gas temperature after" help={HELP.ventTemperature} value={s.ventAfterTemp} suffix="°C"
          onChange={v=>ws.setField('ventAfterTemp',v)} min={-273.14999} error={afterTemp.error}/>
      </FieldGrid>
      {s.ventAccounting==='counted'
        ? <><NumberField label="Identical vent cycles counted" help={HELP.count} value={s.ventCount} suffix="vents"
          onChange={v=>ws.setField('ventCount',v)} error={!countedValid?'Enter a whole count from 0 to 500':null} max={500}/>
          <Notice variant="warning">Counting multiplies one temperature-corrected pressure drop by the entered count.
            This is an approximation valid only when all cycles genuinely share the recorded endpoints, volume,
            gas behavior, and no gas is formed or enters during venting.</Notice></>
        : <><button className="tracker-command-secondary" type="button" disabled={!eventValid||loggedVents.length>=100}
          onClick={addEvent}><ListPlus size={14}/> Add measured vent</button>
          <div className="pressure-tracker-events">{loggedVents.map((v,i)=>
            <div key={i}><span>Event {i+1} · {fmt(v.beforePsi,3)} → {fmt(v.afterPsi,3)} PSIA
              · {fmt(v.beforeTempC,1)} → {fmt(v.afterTempC,1)} °C</span>
              <button type="button" aria-label={'Remove vent '+(i+1)} onClick={()=>
                ws.setField('ventLog',JSON.stringify(loggedVents.filter((_,j)=>j!==i)))}><Trash2 size={13}/></button>
            </div>)}</div>
          <p className="pressure-tracker-help">Each event retains its own absolute pressure and temperatures.
            Add each measured release separately; do not assume a valve opening discharges a fixed amount.</p></>}
      {!eventValid&&s.ventAccounting==='recorded'&&<Notice variant="warning">The entered vent must reduce
        temperature-corrected gas inventory. These readings do not describe a measurable gas release.</Notice>}
</div></details>}

          <button type="button" className="tracker-dashboard-primary" onClick={record}
            disabled={!result||readings.length>=200}><ListPlus size={15}/> Save reading <ArrowRight size={17}/></button>
          <div className="tracker-dashboard-action-note">{readings.length>=200?'Reading limit reached. Export your log.':result?'Preview ready':'Enter both measured values'}</div>
          <details className="tracker-dashboard-optional pressure-advanced">
            <summary><SlidersHorizontal size={15}/> Run settings <ChevronDown size={15}/></summary>
            <div className="pressure-advanced-body">
              <NumberField label="Desired apparent completion" help={HELP.target} value={s.targetPercent} suffix="%" onChange={v=>ws.setField('targetPercent',v)} max={100} error={target.error}/>
              <div className="pressure-baseline-summary"><span>Initial gas</span><strong>{fmt(initialAbs??0,3)} PSIA · {s.initialGasTemp} °C</strong></div>
              <div className="pressure-baseline-summary"><span>Sample</span><strong>{s.sampleG} g · {s.acidPercent}% {chem.acid}</strong></div>
              <div className="pressure-baseline-summary"><span>Headspace</span><strong>{volume.value===null?'-':fmt(volume.value,3)+' fl oz'}</strong></div>
              {!readings.length&&!loggedVents.length&&Number(s.ventCount)===0&&<button className="text-button" type="button" onClick={editBaseline}>Edit initial gas</button>}
            </div>
          </details>
        </>}
        </div>
      </div>
      <aside className="tracker-dashboard-model pressure-tracker-overview" aria-label="Pressure model">
        <div className="tracker-dashboard-model-header">
          <div className="tracker-dashboard-model-title"><Activity size={17} strokeWidth={1.75}/><h2>{chem.acid} {'\u2192'} {chem.neutral} model</h2></div>
          <span className="tracker-dashboard-model-state" data-state={progress!==null?'preview':'awaiting'}>{!locked?'Needs setup':progress===null?'Awaiting reading':result?'Live':'Saved'}</span>
        </div>
        <div className="tracker-dashboard-figure pressure-tracker-primary">
          <div className="tracker-dashboard-figure-label">Apparent progress <FieldHelp label="Apparent progress">{HELP.progress}</FieldHelp></div>
          <div className="tracker-dashboard-figure-value" data-empty={progress===null} aria-live="polite" aria-atomic="true">
            <output>{progress===null?'-':fmt(progress)}</output>{progress!==null&&<span>%</span>}
          </div>
          <p>{result?.status==='above-theoretical'?'Above theoretical CO2 capacity. Measurement flagged':
            result?.status==='below-baseline'?'Below initial gas inventory. Measurement flagged':
            !locked?'Complete setup to begin':progress===null?'Enter your first pressure reading':result?'From entered conditions':'From last saved reading'}</p>
        </div>
        <div className="tracker-dashboard-progress">
          <div className="tracker-dashboard-progress-rail" role="progressbar" aria-label="Apparent progress within theoretical range"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress===null?undefined:Math.max(0,Math.min(100,progress))}>
            <span style={{width:(progress===null?0:Math.max(0,Math.min(100,progress)))+'%'}}/>
          </div>
          <div className="tracker-dashboard-progress-ticks"><span>0%</span><span>50%</span><span>100%</span></div>
        </div>
        <div className="tracker-dashboard-model-metrics pressure-tracker-kpis">
          <div><span>Starting pressure</span><strong>{locked&&initialAbs!==null?fmt(initialAbs,3):'-'} <small>PSIA</small></strong></div>
          <div><span>Latest saved pressure</span><strong>{latest?fmt(latest.pressureAbsPsi,3):'-'} <small>PSIA</small></strong></div>
          <div><span>Inferred CO2 equivalent</span><strong>{locked&&result?fmt(result.co2EquivalentG,4):'-'} <small>g</small></strong></div>
          <div><span>Saved readings</span><strong>{readings.length}</strong></div>
        </div>
        <div className="tracker-dashboard-disclaimer"><AlertTriangle size={15}/><span>Model estimate, not a pressure rating. Sealed heated vessels can rupture.</span></div>
      </aside>
    </div>
    <div className="tracker-dashboard-foot"><div><Clock3 size={15}/><strong>{readings.length}</strong> saved readings</div>
      <button type="button" onClick={()=>openTab('records')}>View readings <ArrowRight size={15}/></button>
      <button type="button" onClick={()=>openTab('analysis')}>Advanced analysis <ArrowRight size={15}/></button></div>
    </section>
    <section className="tracker-tab-content" id="pressure-panel-records" role="tabpanel" aria-labelledby="pressure-tab-records" hidden={tab!=='records'}>
    <Panel title="Recorded pressure history" detail="Saved locally with the current calculator workspace">
      <div className="pressure-tracker-logbar">
        <span>{readings.length} snapshots · {result?.eventCount??0} counted or recorded vents</span>
        <button type="button" disabled={!readings.length} onClick={exportCsv}><Download size={14}/> CSV</button>
        <button type="button" disabled={!readings.length} onClick={()=>{
          if(window.confirm('Clear recorded pressure snapshots? This cannot be undone.')) ws.setField('pressureLog','[]');
        }}><RotateCcw size={14}/> Clear snapshots</button>
      </div>
      {readings.length?<div className="pressure-tracker-history" role="list">
        {readings.slice().reverse().map((r,i)=><div role="listitem" key={r.timestamp+'-'+i}>
          <span>{new Date(r.timestamp).toLocaleString()}</span>
          <strong>{fmt(r.apparentPercent)}%</strong>
          <small>{fmt(r.pressureAbsPsi,3)} PSIA · {fmt(r.tempC,1)}°C</small>
        </div>)}</div>:<Unavailable>Record a pressure snapshot to retain an observed history.</Unavailable>}
    </Panel>
    </section>
    <section className="tracker-tab-content pressure-analysis breakdown-surface" id="pressure-panel-analysis" role="tabpanel" aria-labelledby="pressure-tab-analysis" hidden={tab!=='analysis'}>
      {analysis}
    </section>
  </div>;
}
