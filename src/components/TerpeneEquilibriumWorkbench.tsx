import { BreakdownCard, BreakdownGrid, BreakdownNotes } from './BreakdownDashboard';
import { useState } from 'react';
import { SaturationPlot } from './SaturationPlot';
import { CalculatorStudio } from './CalculatorStudio';
import { CompactSelect } from './CompactSelect';
import { NumberField } from './NumberField';
import { TemperatureUnitSelect } from './TemperatureUnitSelect';
import { WorkspaceActions } from './WorkspaceActions';
import { MolecularEffusionPanel } from './MolecularEffusionPanel';
import { Formula, Notice, Panel, Selector } from './ui';
import { useCalculatorWorkspace } from '../lib/useCalculatorWorkspace';
import { TERPENES, PRESSURE_UNITS, pressurePa, toKelvin, fromKelvin, boilingTemperature, saturationPressure, pressureRange, phaseState, type PhaseState, type EquilibriumPressureUnit, type EquilibriumTemperatureUnit } from '../lib/terpeneEquilibrium';
import './TerpeneEquilibriumWorkbench.css';

export const DEFAULTS={unit:'g' as const,terpeneId:'alpha-pinene',terpeneSolve:'pressure',terpenePressure:'101.325',terpenePressureUnit:'kPa' as EquilibriumPressureUnit,terpeneTemperature:'25',terpeneTemperatureUnit:'C' as EquilibriumTemperatureUnit};
const pUnits=Object.keys(PRESSURE_UNITS) as EquilibriumPressureUnit[];
const labelT=(u:EquilibriumTemperatureUnit)=>u==='K'?'K':'°'+u;
const fmt=(x:number|null)=>x===null||!Number.isFinite(x)?'N/A':x!==0&&(Math.abs(x)<.01||Math.abs(x)>=1e7)?x.toExponential(3):x.toLocaleString('en-US',{maximumSignificantDigits:5});
const inputNumber=(s:string)=>s.trim()&&Number.isFinite(Number(s))?Number(s):null;
const statusText=(s:string)=>s==='below-range'?'Below data range':s==='above-range'?'Above data range':s==='invalid'?'Enter a valid value':'Within data range';
const PHASE_LABEL:Record<PhaseState,string>={'boiling-favored':'Boiling favored','not-boiling':'Not boiling','at-boundary':'At boiling point','unavailable':'Unknown'};
const PHASE_HINT:Record<PhaseState,string>={'boiling-favored':'Below saturation curve','not-boiling':'Above saturation curve','at-boundary':'On saturation curve','unavailable':'No supported phase comparison'};
function PhaseBadge({state}:{state:PhaseState}){
 return <span className="terpene-phase-badge" data-phase={state}><i aria-hidden="true"/>{PHASE_LABEL[state]}</span>;
}
export function TerpeneEquilibriumWorkbench(){
 const ws=useCalculatorWorkspace('terpene-equilibrium',DEFAULTS),s=ws.values;
 const [comparisonIds,setComparisonIds]=useState<string[]>([]);
 const model=TERPENES.find(m=>m.id===s.terpeneId)??TERPENES[0];
 const solveT=s.terpeneSolve==='temperature';
 const rawP=inputNumber(s.terpenePressure),rawT=inputNumber(s.terpeneTemperature);
 const p=rawP===null?null:pressurePa(rawP,s.terpenePressureUnit);
 const t=rawT===null?null:toKelvin(rawT,s.terpeneTemperatureUnit);
 const sat=saturationPressure(model,t??NaN),boil=boilingTemperature(model,p??NaN);
 const phase=phaseState(model,t??NaN,p??NaN);
 const result=solveT?boil:sat;
 const [minP,maxP]=pressureRange(model);
 const shown=result.value===null?null:solveT?fromKelvin(result.value,s.terpeneTemperatureUnit):result.value/PRESSURE_UNITS[s.terpenePressureUnit];
 const unit=solveT?labelT(s.terpeneTemperatureUnit):s.terpenePressureUnit;
 const range=solveT?fmt(minP/PRESSURE_UNITS[s.terpenePressureUnit])+'–'+fmt(maxP/PRESSURE_UNITS[s.terpenePressureUnit])+' '+s.terpenePressureUnit:fmt(fromKelvin(model.minK,s.terpeneTemperatureUnit))+'–'+fmt(fromKelvin(model.maxK,s.terpeneTemperatureUnit))+' '+labelT(s.terpeneTemperatureUnit);
 const method=model.correlation.kind==='antoine'?'Antoine':'Wagner';
 const molarMassKg=({C10H16:.136234,C10H18O:.154249,C10H14O:.150217,C10H14:.1342182,C10H16O:.152233,C12H20O2:.196286,C9H9N:.1311745} as Record<string,number>)[model.formula];
 function changePUnit(u:EquilibriumPressureUnit){ws.setFields({terpenePressureUnit:u,...(p===null?{}:{terpenePressure:String(Number((p/PRESSURE_UNITS[u]).toPrecision(14)))})});}
 function changeTUnit(u:EquilibriumTemperatureUnit){ws.setFields({terpeneTemperatureUnit:u,...(t===null?{}:{terpeneTemperature:String(Number(fromKelvin(t,u).toPrecision(14)))})});}
 const graph=<SaturationPlot model={model} pointK={t} operatingPa={p} tUnit={s.terpeneTemperatureUnit} pUnit={s.terpenePressureUnit} comparisonIds={comparisonIds} onComparisonIds={setComparisonIds}/>;
 return <CalculatorStudio name="Terpene boiling points" category="Physical chemistry" summary="Pure-component liquid-vapor equilibrium"
  label={solveT?'Boiling temperature':'Saturation pressure'} value={shown===null?null:fmt(shown)} unit={unit}
  note={result.status==='in-range'?'Pure liquid · '+method+' correlation':statusText(result.status)+' · Supported: '+range}
  metrics={[{label:solveT?'Saturation pressure':'Boiling temperature',value:solveT?fmt(sat.value===null?null:sat.value/PRESSURE_UNITS[s.terpenePressureUnit]):fmt(boil.value===null?null:fromKelvin(boil.value,s.terpeneTemperatureUnit)),unit:solveT?s.terpenePressureUnit:labelT(s.terpeneTemperatureUnit)},{label:'Saturation / total pressure',value:phase.ratio===null?'N/A':fmt(phase.ratio)+'×'}]}
  overviewExtra={<><div className="terpene-phase-summary" aria-live="polite"><PhaseBadge state={phase.state}/><span>{PHASE_HINT[phase.state]}</span></div>{graph}</>}
  input={<Panel title="Operating conditions" action={<WorkspaceActions onReset={ws.reset} shareUrl={ws.shareUrl} tool="Terpene boiling points" result={shown===null?null:model.name+' · '+fmt(shown)+' '+unit}/>}>
   <div className="input-stack terpene-input-stack">
    <CompactSelect label="Compound" value={s.terpeneId} onChange={v=>ws.setField('terpeneId',v)} compactOptions options={TERPENES.map(m=>({value:m.id,label:m.name,description:m.formula,color:m.color}))}/>
    <div className="terpene-condition-grid">
     <div className="terpene-condition-row">
      <NumberField id="terpene-temperature" label="Temperature" value={s.terpeneTemperature} onChange={v=>ws.setField('terpeneTemperature',v)} min={fromKelvin(0,s.terpeneTemperatureUnit)} prominent error={t===null||t<=0?'Enter a temperature above absolute zero':null}/>
      <TemperatureUnitSelect value={s.terpeneTemperatureUnit} onChange={changeTUnit}/>
    </div>
    <div className="terpene-condition-row"><NumberField id="terpene-pressure" label="Absolute pressure" value={s.terpenePressure} onChange={v=>ws.setField('terpenePressure',v)} min={Number.MIN_VALUE} prominent error={p===null?'Enter pressure above zero':null}/><CompactSelect label="Pressure unit" value={s.terpenePressureUnit} onChange={changePUnit} options={pUnits.map(u=>({value:u,label:u}))}/></div>
     </div>
    <Selector label="Primary result" value={s.terpeneSolve} onChange={v=>ws.setField('terpeneSolve',v)} options={[{value:'pressure',label:'Vapor pressure'},{value:'temperature',label:'Boiling point'}]}/>
    <div className="terpene-range terpene-correlation-status" data-status={result.status} role="status"><strong>{statusText(result.status)}</strong><span>{range}</span></div>
    <div className="terpene-model-note"><Notice>Pure-liquid criterion only. Not boiling does not mean no evaporation.</Notice></div>
    <div className="terpene-advanced-group"><MolecularEffusionPanel key={model.id} temperatureK={t} saturationPa={sat.value} totalPa={p} molarMassKg={molarMassKg}/>
    <Formula tex={model.correlation.kind==='antoine'?String.raw`\log_{10}(P/P_0)=A-\frac{B}{T+C}`:String.raw`\ln(P/P_c)=\frac{T_c}{T}(A\tau+B\tau^{3/2}+C\tau^{5/2}+D\tau^5)`} caption="T in kelvin. Pressure is absolute; correlation coefficients are source-specific."/></div>
   </div>
  </Panel>}
  output={<Panel title="Correlation details"><BreakdownGrid>
<BreakdownCard title="Phase diagram" kind="chart">   {graph}
</BreakdownCard><BreakdownCard title="Source & coefficients" kind="data">   <div className="terpene-data"><div><span>Compound</span><strong>{model.name}</strong></div><div><span>CAS</span><strong>{model.cas}</strong></div><div><span>Temperature range</span><strong>{fmt(fromKelvin(model.minK,s.terpeneTemperatureUnit))}–{fmt(fromKelvin(model.maxK,s.terpeneTemperatureUnit))} {labelT(s.terpeneTemperatureUnit)}</strong></div>{model.family&&<div><span>Compound class</span><strong>{model.family}</strong></div>}{model.meltingK!==undefined&&<div><span>Reported melting point</span><strong>{fmt(fromKelvin(model.meltingK,s.terpeneTemperatureUnit))} {labelT(s.terpeneTemperatureUnit)}</strong></div>}<div><span>Pressure range</span><strong>{fmt(minP)}–{fmt(maxP)} Pa</strong></div>
   {Object.entries(model.correlation).filter(([k])=>k!=='kind').map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>
   <a href={model.sourceUrl} target="_blank" rel="noreferrer">{model.source}</a>
</BreakdownCard><BreakdownNotes>   <Notice>No extrapolation outside the sourced interval. Displayed significant digits are not experimental uncertainty.</Notice>
</BreakdownNotes></BreakdownGrid></Panel>}
  comparisonLabel="Compounds"
  comparison={<Panel title="Pure-component comparison" detail="At your entered temperature and absolute pressure">
<BreakdownGrid><BreakdownCard title="Compound comparison" kind="composition" wide><div className="terpene-comparison">{TERPENES.map(m=>{const r=solveT?boilingTemperature(m,p??NaN):saturationPressure(m,t??NaN);const v=r.value===null?null:solveT?fromKelvin(r.value,s.terpeneTemperatureUnit):r.value/PRESSURE_UNITS[s.terpenePressureUnit];const state=phaseState(m,t??NaN,p??NaN).state;return <div key={m.id}><span><i style={{background:m.color}}/>{m.name}</span><PhaseBadge state={state}/><strong>{v===null?'N/A':fmt(v)+' '+unit}</strong></div>})}</div>
</BreakdownCard><BreakdownCard title="Liquid-model coverage" kind="data" wide><div className="terpene-reference-catalog">{[...TERPENES].sort((a,b)=>a.minK-b.minK).map(m=><a key={m.id} href={m.sourceUrl} target="_blank" rel="noreferrer"><strong>{m.name}</strong><span>{fmt(fromKelvin(m.minK,s.terpeneTemperatureUnit))}–{fmt(fromKelvin(m.maxK,s.terpeneTemperatureUnit))} {labelT(s.terpeneTemperatureUnit)}</span><span className="metadata-badge">{m.minK<273.15?'Subzero':'Liquid'} ↗</span></a>)}</div></BreakdownCard><BreakdownCard title="Additional compounds · reference only" kind="data" wide>
   <div className="terpene-reference-catalog">{[
    {name:'β-Caryophyllene',formula:'C15H24',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2018.06.017.html'},
    {name:'α-Humulene',formula:'C15H24',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2018.06.017.html'},
    {name:'α-Bergamotene',formula:'C15H24',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2018.06.017.html'},
    {name:'γ-Terpinene',formula:'C10H16',url:'https://webbook.nist.gov/cgi/cbook.cgi?ID=C99854&Mask=4'},
    {name:'α-Terpinene',formula:'C10H16',url:'https://webbook.nist.gov/cgi/cbook.cgi?ID=C99865&Mask=4'},
    {name:'Geraniol',formula:'C10H18O',url:'https://webbook.nist.gov/cgi/cbook.cgi?ID=C106241&Mask=4'},
    {name:'Eucalyptol',formula:'C10H18O',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2014.04.022.html'},
    {name:'(+)-3-Carene',formula:'C10H16',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2014.04.022.html'},
    {name:'(−)-Limonene',formula:'C10H16',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2014.04.022.html'},
    {name:'Indole',formula:'C8H7N',url:'https://webbook.nist.gov/cgi/cbook.cgi?ID=C120729&Mask=4'},
    {name:'Skatole · solid-phase data',formula:'C9H9N',url:'https://webbook.nist.gov/cgi/cbook.cgi?ID=C83341&Mask=4'},
    {name:'(+)-Carvone',formula:'C10H14O',url:'https://trc.nist.gov/ThermoML/10.1016/j.fluid.2019.112248.html'},
    {name:'Eugenol',formula:'C10H12O2',url:'https://trc.nist.gov/ThermoML/10.1016/j.fluid.2019.112248.html'},
    {name:'R-(+)-Limonene · low-temperature measurements',formula:'C10H16',url:'https://trc.nist.gov/ThermoML/10.1016/j.jct.2014.04.022.html'}
   ].map(m=><a key={m.name} href={m.url} target="_blank" rel="noreferrer"><strong>{m.name}</strong><span>{m.formula}</span><span className="metadata-badge">Reference ↗</span></a>)}</div>
   <Notice>Reference-only datasets are not plotted. Solid-phase sublimation and metastable liquid data must not be treated as stable liquid boiling correlations. Low-temperature sources require phase-specific validation before extending existing curves.</Notice>
 </BreakdownCard></BreakdownGrid>  </Panel>}
 />;
}
