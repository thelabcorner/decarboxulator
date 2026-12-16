import { useMemo } from 'react';
import { Sigma } from 'lucide-react';
import { CalculatorStudio } from './CalculatorStudio';
import { WorkspaceActions } from './WorkspaceActions';
import { BreakdownCard, BreakdownGrid, BreakdownNotes } from './BreakdownDashboard';
import { NumberField } from './NumberField';
import { FieldGrid, Formula, Metric, Metrics, Notice, Panel, Selector, Unavailable } from './ui';
import { useCalculatorWorkspace } from '../lib/useCalculatorWorkspace';
import { analyzeTotalThc, parseAssayValue, type AssayBasis, type AssayFactor, type AssayUnit } from '../lib/totalThc';
import { parseAmount, formatNumber } from '../lib/decarb';
import './TotalThcWorkbench.css';

export const TOTAL_THC_DEFAULTS={unit:'g' as const,assayUnit:'percent' as AssayUnit,assayBasis:'as-received' as AssayBasis,assayFactor:'molecular' as AssayFactor,assayThc:'',assayThca:'',assayMoisture:''};
const fmt=(value:number)=>formatNumber(value,5);
type Result=NonNullable<ReturnType<typeof analyzeTotalThc>>;
function Contribution({result:r}:{result:Result}){
 return <div className="total-thc-contributions">
  <div className="total-thc-chart" role="img" aria-label={'THC contribution '+fmt(r.neutral)+' percent; THCa equivalent '+fmt(r.equivalent)+' percent'}>
   {r.total>0?<><span data-component="neutral" style={{width:100*r.neutralShare!+'%'}}/><span data-component="acid" style={{width:100*r.acidShare!+'%'}}/></>:null}
  </div>
  <div className="total-thc-legend"><span><i data-component="neutral"/> Measured Δ9-THC</span><strong>{fmt(r.neutral)}%</strong></div>
  <div className="total-thc-legend"><span><i data-component="acid"/> THCa equivalent</span><strong>{fmt(r.equivalent)}%</strong></div>
  <div className="total-thc-legend total-thc-sum"><span>Total potential Δ9-THC</span><strong>{fmt(r.total)}%</strong></div>
 </div>;
}
export function TotalThcWorkbench(){
 const ws=useCalculatorWorkspace('total-thc',TOTAL_THC_DEFAULTS),s=ws.values;
 const a=parseAssayValue(s.assayThca,s.assayUnit),n=parseAssayValue(s.assayThc,s.assayUnit);
 const moisture=s.assayMoisture.trim()?parseAmount(s.assayMoisture,{max:100}):{value:null,error:null};
 const moistureError=moisture.value===100?'Moisture must be below 100%':moisture.error;
 const r=useMemo(()=>n.value===null||a.value===null?null:analyzeTotalThc(n.value,a.value,s.assayUnit,s.assayBasis,s.assayFactor,s.assayBasis==='dry'||moistureError?null:moisture.value),[n.value,a.value,s.assayUnit,s.assayBasis,s.assayFactor,moisture.value,moistureError]);
 const suffix=s.assayUnit==='percent'?'%':'mg/g',basis=s.assayBasis==='dry'?'Dry weight':'As received';
 const changeUnit=(next:AssayUnit)=>{
  if(next===s.assayUnit)return;
  const convert=(raw:string)=>{if(!raw.trim())return '';const v=parseAmount(raw).value;return v===null?raw:String(Number((v*(next==='mg-g'?10:.1)).toPrecision(15)));};
  ws.setFields({assayUnit:next,assayThca:convert(s.assayThca),assayThc:convert(s.assayThc)});
 };
 const result=r?fmt(r.total)+'% total THC · '+basis:null;
 const sumInvalid=n.value!==null&&a.value!==null&&!r;
 const invalidMoisture=s.assayBasis==='as-received'&&Boolean(moistureError);
 return <CalculatorStudio name="Total THC" category="Conversion & yield" summary="Laboratory potency reporting"
  label="Potential total Δ9-THC" value={r?fmt(r.total):null} unit="%" note={basis+' basis · theoretical mass equivalence, not a measured process yield.'}
  metrics={[{label:'Equivalent concentration',value:r?fmt(r.total*10):'—',unit:'mg/g'},{label:'Measured Δ9-THC',value:r?fmt(r.neutral):'—',unit:'%'},{label:'THCa equivalent',value:r?fmt(r.equivalent):'—',unit:'%'},{label:'Mass ratio',value:s.assayFactor==='reporting'?'0.877':'0.87723'}]}
  overviewExtra={<div className="total-thc-overview">{r?<><Contribution result={r}/><div className="total-thc-basis-card"><span className="metadata-badge">Dry weight</span><strong>{r.dryTotal===null?'Not available':fmt(r.dryTotal)+'%'}</strong><small>{s.assayBasis==='dry'?'Already reported on dry basis':r.dryInconsistent?'Input concentration exceeds stated dry matter':invalidMoisture?'Correct the moisture input':r.dryTotal===null?'Enter measured moisture to normalize':'Normalized using entered moisture'}</small></div></>:<Unavailable>Enter both measured concentrations on the same sample basis. Enter zero explicitly if reported as zero.</Unavailable>}</div>}
  input={<Panel title="Laboratory report" detail="Enter separate measured cannabinoid concentrations" action={<WorkspaceActions onReset={ws.reset} shareUrl={ws.shareUrl} tool="Total THC" result={invalidMoisture||r?.dryInconsistent?null:result}/>}>
   <div className="input-stack total-thc-inputs">
    <Selector label="Concentration units" value={s.assayUnit} onChange={changeUnit} options={[{value:'percent',label:'% w/w'},{value:'mg-g',label:'mg/g'}]}/>
    <FieldGrid>
     <NumberField label="Δ9-THC" value={s.assayThc} onChange={v=>ws.setField('assayThc',v)} suffix={suffix} max={s.assayUnit==='percent'?100:1000} error={s.assayThc?n.error:null} help="Measured neutral delta-9 THC, not a lab value already labeled total THC."/>
     <NumberField label="THCa" value={s.assayThca} onChange={v=>ws.setField('assayThca',v)} suffix={suffix} max={s.assayUnit==='percent'?100:1000} error={s.assayThca?a.error:null} help="Measured acidic THCa concentration on the same sample-mass basis."/>
    </FieldGrid>
    {sumInvalid&&<Notice variant="warning">THC and THCa cannot exceed 100% of the reported sample mass in combination.</Notice>}
    <Selector label="Reported sample basis" value={s.assayBasis} onChange={v=>ws.setField('assayBasis',v)} options={[{value:'as-received',label:'As received'},{value:'dry',label:'Dry weight'}]} help="Select the basis used for both measured concentrations. This labels the entered measurements; it does not convert them."/>
    {s.assayBasis==='as-received'&&<NumberField label="Measured moisture (optional)" value={s.assayMoisture} onChange={v=>ws.setField('assayMoisture',v)} suffix="%" max={99.999999} error={moistureError} hint="Only needed for a dry-weight result."/>}
    {r?.dryInconsistent&&<Notice variant="warning">The measured cannabinoids exceed the stated dry mass. Check the report basis and moisture value.</Notice>}
    <Selector label="Mass-equivalence convention" value={s.assayFactor} onChange={v=>ws.setField('assayFactor',v)} options={[{value:'molecular',label:'Molar-mass ratio'},{value:'reporting',label:'0.877 reporting'}]} help="The existing science article uses 314.46 / 358.47. The 0.877 convention is used in published laboratory reporting methods."/>
    <div className="total-thc-formula-card"><Sigma size={15}/><div><strong>THC + THCa × {s.assayFactor==='reporting'?'0.877':'(314.46 / 358.47)'}</strong><small>All terms use the same sample-mass basis.</small></div></div>
    <Notice>Use measured values, not values already reported as total THC. Below-quantitation results are not automatically zero.</Notice>
   </div>
  </Panel>}
  output={<Panel title="Potency breakdown" detail="Traceable assay arithmetic and reporting basis">
   {r?<BreakdownGrid>
    <BreakdownCard title="THC-equivalent composition" kind="composition" wide><Contribution result={r}/></BreakdownCard>
    <BreakdownCard title="Reported concentrations" kind="metrics"><Metrics><Metric label="Measured THC" value={fmt(r.neutral)} suffix="%"/><Metric label="Measured THCa" value={fmt(r.acid)} suffix="%"/><Metric label="Uncorrected sum" value={fmt(r.rawSum)} suffix="%"/><Metric label="Mass-equivalence correction" value={fmt(r.correction)} suffix="pp"/></Metrics></BreakdownCard>
    <BreakdownCard title="Reporting basis" kind="data"><Metrics><Metric label={basis+' total'} value={fmt(r.total)} suffix="%"/><Metric label="Dry-weight total" value={r.dryTotal===null?'Unavailable':fmt(r.dryTotal)} suffix={r.dryTotal===null?undefined:'%'}/><Metric label="Total on input basis" value={fmt(r.total*10)} suffix="mg/g"/><Metric label="Factor used" value={fmt(r.ratio)}/></Metrics>{r.dryInconsistent&&<Notice variant="warning">Dry-weight result is inconsistent with reported dry matter.</Notice>}</BreakdownCard>
    <BreakdownCard title="Calculation method" kind="reference" wide><Formula tex={String.raw`C_{\mathrm{total}}=C_{\Delta^9\mathrm{THC}}+kC_{\mathrm{THCa}}`} caption={'k = '+r.ratio.toPrecision(8)+'; all concentrations share the original sample basis.'}/><Formula tex={String.raw`C_{\mathrm{dry}}=\frac{C_{\mathrm{as\ received}}}{1-w}`} caption="w is measured moisture as a fraction of as-received sample mass."/></BreakdownCard>
    <BreakdownNotes><Notice>This calculation describes a potential analytical mass equivalent. It does not measure potency, determine legal compliance or predict actual recovery. No measurement uncertainty is inferred.</Notice></BreakdownNotes>
   </BreakdownGrid>:<Unavailable>Enter valid measured concentrations to see the breakdown.</Unavailable>}
  </Panel>}/>;
}
