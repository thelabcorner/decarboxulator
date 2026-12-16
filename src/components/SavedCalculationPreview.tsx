import { useMemo, type ComponentType } from 'react';
import { AlertTriangle, ChevronDown, FileText, Layers, SlidersHorizontal } from 'lucide-react';
import { RecordPreviewContext } from '../lib/recordPreview';
import { resolveLibraryTool } from '../lib/libraryToolIdentity';
import type { SavedCalculation } from '../lib/history';
import { readSharedState, SHARE_VERSION } from '../lib/share';
import { migrateLegacyWorkspace, validWorkspaceValue, parseCompoundRows } from '../lib/workspacePayload';
import { parseEdibleRows } from '../lib/edibleFormula';
import { parsePressureLog, parseVentLog } from '../lib/pressureTracker';
import { TERPENES } from '../lib/terpeneEquilibrium';
import { ConversionCalculator, BatchCalculator, AnalyzerCalculator, CONVERSION_DEFAULTS, REVERSE_CONVERSION_DEFAULTS, BATCH_DEFAULTS, ANALYZER_DEFAULTS } from './Calculators';
import { CartridgeWorkbench, DEFAULTS as cartridgeDefaults } from './CartridgeWorkbench';
import { EdibleWorkbench, DEFAULTS as edibleDefaults } from './EdibleWorkbench';
import { InstrumentResolutionWorkbench, DEFAULTS as instrumentDefaults } from './InstrumentResolutionWorkbench';
import { PressureWorkbench, PRESSURE_DEFAULTS } from './PressureWorkbench';
import { PressureTrackerWorkbench, DEFAULTS as pressureTrackerDefaults } from './PressureTrackerWorkbench';
import { TerpeneEquilibriumWorkbench, DEFAULTS as terpeneDefaults } from './TerpeneEquilibriumWorkbench';

import { MicronWorkbench,MICRON_DEFAULTS } from './MicronWorkbench';

import { TotalThcWorkbench,TOTAL_THC_DEFAULTS } from './TotalThcWorkbench';

type Fields=Readonly<Record<string,string>>;
type Spec={id:string;defaults:Fields;View:ComponentType};
const SPECS:Record<string,Spec>={
 'total-thc':{id:'total-thc',defaults:TOTAL_THC_DEFAULTS,View:TotalThcWorkbench},
 'micron-calculator':{id:'micron-calculator',defaults:MICRON_DEFAULTS,View:MicronWorkbench},
 conversion:{id:'conversion',defaults:CONVERSION_DEFAULTS,View:ConversionCalculator},
 'reverse-conversion':{id:'conversion',defaults:REVERSE_CONVERSION_DEFAULTS,View:ConversionCalculator},
 batch:{id:'batch',defaults:BATCH_DEFAULTS,View:BatchCalculator},
 analysis:{id:'analysis',defaults:ANALYZER_DEFAULTS,View:AnalyzerCalculator},
 cartridge:{id:'cartridge',defaults:cartridgeDefaults,View:CartridgeWorkbench},
 extract:{id:'cartridge',defaults:cartridgeDefaults,View:()=> <CartridgeWorkbench formulationMode="extract"/>},
 edibles:{id:'edibles',defaults:edibleDefaults,View:EdibleWorkbench},
 'scale-resolution':{id:'scale-resolution',defaults:instrumentDefaults,View:()=> <InstrumentResolutionWorkbench kind="scale"/>},
 'gauge-resolution':{id:'gauge-resolution',defaults:instrumentDefaults,View:()=> <InstrumentResolutionWorkbench kind="gauge"/>},
 pressure:{id:'pressure',defaults:PRESSURE_DEFAULTS,View:PressureWorkbench},
 'pressure-tracker':{id:'pressure-tracker',defaults:pressureTrackerDefaults,View:PressureTrackerWorkbench},
 'terpene-equilibrium':{id:'terpene-equilibrium',defaults:terpeneDefaults,View:TerpeneEquilibriumWorkbench},
};
export function decodeRecordPreview(record:Pick<SavedCalculation,'tool'|'url'>){
 const tool=resolveLibraryTool(record);
 const spec=tool?SPECS[tool.id]:undefined;
 if(!spec)return {spec,fields:null,saved:null,missing:[],invalid:[],reason:'This record type does not have a calculation snapshot preview.'};
 const search=new URL(record.url,'https://decarboxulator.local').search;
 const version=new URLSearchParams(search).get('v');
 if(version!==null&&version!==SHARE_VERSION)return {spec,fields:null,saved:null,missing:[],invalid:[],reason:'This snapshot uses an unsupported link version.'};
 if(spec.id==='micron-calculator'&&!new URLSearchParams(search).has('micronBags')&&!new URLSearchParams(search).has('micronFractions'))return {spec,fields:null,saved:null,missing:[],invalid:[],reason:'This legacy diameter-measurement record predates the fraction accounting workspace.'};
 const saved=readSharedState(search,spec.defaults);
 if(!saved||!Object.keys(saved).length)return {spec,fields:null,saved:null,missing:[],invalid:[],reason:'This older record does not contain restorable calculation inputs.'};
 const restored={...spec.defaults},missing:string[]=[],invalid:string[]=[];
 for(const [key,initial] of Object.entries(spec.defaults)){
  if(!Object.hasOwn(saved,key)){missing.push(key);continue;}
  if(!validWorkspaceValue(key,saved[key],initial)){invalid.push(key);continue;}
  restored[key]=saved[key];
 }
 const fields=migrateLegacyWorkspace(spec.id,saved,restored);
 return {spec,fields:invalid.length?null:fields,saved,missing,invalid,reason:invalid.length?'Some recorded inputs are invalid. No calculation has been reconstructed.':null};
}

const LABELS:Record<string,string>={
 assayUnit:'Concentration units',assayBasis:'Report basis',assayFactor:'Mass-equivalence convention',assayThc:'Measured delta-9 THC',assayThca:'Measured THCa',assayMoisture:'Measured moisture (%)',
 micronBags:'Nominal apertures (µm)',micronFractions:'Recorded fractions',
 cannabinoid:'Acid cannabinoid',amount:'Starting / target mass',final:'Final sample mass',percent:'Acid content',direction:'Calculation direction',
 sampleG:'Sample mass',weight:'Sample mass',thcaPct:'Acid content',acidPercent:'Acid content',temp:'Process temperature',sealTemp:'Sealing temperature',volume:'Free headspace',headspaceFloz:'Free headspace',
 ambientPsi:'Ambient pressure',sealPressure:'Sealing pressure',sealPressureBasis:'Sealing pressure basis',conversionPct:'Assumed conversion',
 headspaceMode:'Headspace model',vesselCapacity:'Vessel capacity',displacementMode:'Material displacement method',displacedVolumeMl:'Material displacement',materialDensity:'Material density',internalsVolumeMl:'Internal displacement',
 co2Dissolution:'CO2 dissolution model',co2LiquidMl:'Liquid phase volume',co2Henry:'Henry coefficient',
 pressureBasis:'Pressure basis',pressureTrackerMode:'Gas inventory model',initialPressure:'Initial pressure',currentPressure:'Current pressure',initialGasTemp:'Initial gas temperature',currentGasTemp:'Current gas temperature',targetPercent:'Target apparent progress',
 ventAccounting:'Vent accounting',ventCount:'Vent count',ventBeforePressure:'Pre-vent pressure',ventAfterPressure:'Post-vent pressure',ventBeforeTemp:'Pre-vent temperature',ventAfterTemp:'Post-vent temperature',
 minimumPp:'Maximum rounding error',recommendedPp:'Recommended rounding error',readingIncrement:'Display increment',observedPercent:'Apparent progress',initialTempC:'Initial gas temperature',currentTempC:'Current gas temperature',ventBeforeTempC:'Pre-vent temperature',ventAfterTempC:'Post-vent temperature',accountingMode:'Gas accounting model',
 cartCount:'Target portions / cartridges',cartCapacity:'Portion / fill capacity',batchMode:'Production model',startingBatch:'Available starting blend',transferLoss:'Transfer loss',acidTreatment:'Acid treatment',
 servings:'Servings',recovery:'Conversion assumption',postRecovery:'Recovery assumption',edibleMode:'Formulation mode',
 terpeneId:'Compound',terpeneSolve:'Solve for',terpenePressure:'Absolute pressure',terpeneTemperature:'Temperature',
};
const UNITS:Record<string,string>={percent:'%',acidPercent:'%',thcaPct:'%',conversionPct:'%',sampleG:'g',weight:'g',volume:'fl oz',headspaceFloz:'fl oz',ambientPsi:'PSIA',targetPercent:'%',minimumPp:'pp',recommendedPp:'pp',observedPercent:'%',cartCapacity:'g',startingBatch:'g',transferLoss:'%',recovery:'%',postRecovery:'%',displacedVolumeMl:'mL',internalsVolumeMl:'mL',materialDensity:'g/mL',co2LiquidMl:'mL',co2Henry:'mol/L/atm',initialGasTemp:'°C',currentGasTemp:'°C',ventBeforeTemp:'°C',ventAfterTemp:'°C',initialTempC:'°C',currentTempC:'°C',ventBeforeTempC:'°C',ventAfterTempC:'°C'};
const MODES:Record<string,string>={decarb:'Theoretical product yield',reverse:'Required starting acid',target:'Required input',available:'Available material',retain:'Retain acids',convert:'Convert acids',seal:'Sealed model',vent:'Vented model',counted:'Counted cycles',recorded:'Measured events',manual:'Direct measurement',estimate:'Estimated displacement',measured:'Measured volume',density:'Material density',off:'Off',on:'On',pressure:'Vapor pressure',temperature:'Boiling temperature',weight:'Ingredient weight',concentration:'Ingredient concentration',desired:'Target per serving'};
function InputLedger({fields,missing,id}:{fields:Fields;missing:readonly string[];id:string}){
 const f=fields;
 const skip=new Set(['unit','tempUnit','vesselCapacityUnit','terpenePressureUnit','terpeneTemperatureUnit','rows','edibleRows','pressureLog','ventLog','pressureRunStarted']);
 if(id==='micron-calculator')skip.add('micronFractions');
 if(id==='edibles')for(const k of ['mass','thca','thc'])skip.add(k);
 if(id==='scale-resolution')for(const k of ['headspaceMode','vesselCapacity','displacementMode','displacedVolumeMl','materialDensity','internalsVolumeMl','headspaceFloz','initialTempC','currentTempC','ventCount','ventBeforeTempC','ventAfterTempC','accountingMode'])skip.add(k);
 if(f.headspaceMode==='manual')for(const k of ['vesselCapacity','displacementMode','displacedVolumeMl','materialDensity','internalsVolumeMl'])skip.add(k);
 if(f.headspaceMode==='estimate'){skip.add('volume');skip.add('headspaceFloz');skip.add(f.displacementMode==='density'?'displacedVolumeMl':'materialDensity');}
 if(f.co2Dissolution==='off')for(const k of ['co2LiquidMl','co2Henry'])skip.add(k);
 if(f.batchMode==='available')skip.add('cartCount');else if(f.batchMode==='target')skip.add('startingBatch');
 if(f.accountingMode==='seal'||f.pressureTrackerMode==='seal')for(const k of ['ventCount','ventBeforeTempC','ventAfterTempC','ventBeforePressure','ventAfterPressure','ventBeforeTemp','ventAfterTemp','ventAccounting'])skip.add(k);
 const unit=(key:string)=> ['amount','final'].includes(key)?f.unit:['temp','sealTemp'].includes(key)?'°'+f.tempUnit:key==='sealPressure'?f.sealPressureBasis?.toUpperCase():['initialPressure','currentPressure','ventBeforePressure','ventAfterPressure'].includes(key)?f.pressureBasis?.toUpperCase():key==='vesselCapacity'?f.vesselCapacityUnit:key==='terpenePressure'?f.terpenePressureUnit:key==='terpeneTemperature'?f.terpeneTemperatureUnit:key==='readingIncrement'?(id==='scale-resolution'?'g':'PSI'):UNITS[key];
 const rows=f.rows?parseCompoundRows(f.rows):null,edibles=f.edibleRows?parseEdibleRows(f.edibleRows):null;
 const pressures=f.pressureLog?parsePressureLog(f.pressureLog):null,vents=f.ventLog?parseVentLog(f.ventLog):null;
 return <details className="saved-model-inputs saved-model-disclosure" aria-label="Saved calculation inputs">
  <summary className="saved-model-heading"><SlidersHorizontal size={14}/><strong>Calculation inputs</strong><span className="metadata-badge">Snapshot</span><ChevronDown size={13}/></summary><div className="saved-model-input-body">
  <dl>{Object.entries(f).filter(([key])=>!skip.has(key)).map(([key,value])=><div key={key}><dt>{LABELS[key]??key.replace(/([A-Z])/g,' $1').replace(/^./,v=>v.toUpperCase())}{missing.includes(key)&&<small>Defaulted</small>}</dt><dd>{value===''?'Not entered':key==='terpeneId'?TERPENES.find(t=>t.id===value)?.name??value:MODES[value]??value}{value!==''&&unit(key)&&<small>{unit(key)}</small>}</dd></div>)}</dl>
  {rows&&<div className="saved-model-ledger"><strong>Blend composition</strong>{rows.map((r,i)=><div key={i}><span>{r.type}</span><b>{r.parts} parts</b></div>)}</div>}
  {edibles&&<div className="saved-model-ledger"><strong>Ingredient ledger</strong>{edibles.map((r,i)=><div key={i}><span>{r.type}</span><b>{f.edibleMode==='desired'?r.target+' mg / serving':r.weight+' '+r.unit+(f.edibleMode==='concentration'?' · '+r.percent+'%':'')}</b></div>)}</div>}
  {pressures&&<div className="saved-model-ledger"><strong>Recorded pressure snapshots <span className="metadata-badge">{pressures.length}</span></strong>{pressures.slice().reverse().map((r,i)=><div key={i}><span>{new Date(r.timestamp).toLocaleString()}</span><b>{r.pressureAbsPsi} PSIA · {r.tempC} °C</b></div>)}</div>}
  {vents&&vents.length>0&&f.pressureTrackerMode==='vent'&&<div className="saved-model-ledger"><strong>Measured vent events</strong>{vents.map((r,i)=><div key={i}><span>Event {i+1} · {r.count}×</span><b>{r.beforePsi} → {r.afterPsi} PSIA</b></div>)}</div>}
 </div></details>;
}
export function SavedCalculationPreview({record}:{record:SavedCalculation}){
 const decoded=useMemo(()=>decodeRecordPreview(record),[record.url,record.tool]);
 const {spec,fields,saved,missing,invalid,reason}=decoded;
 if(!spec||!fields)return <section className="saved-model-unavailable"><AlertTriangle size={15}/><div><strong>Detailed reconstruction unavailable</strong><p>{reason}</p>{invalid.length>0&&<p>Invalid fields: {invalid.join(', ')}</p>}</div></section>;
 const View=spec.View;
 return <div className="saved-model-details">
  <div className="saved-model-heading"><Layers size={14}/><strong>Calculation breakdown</strong><span className="metadata-badge">Recomputed</span></div>
  <p className="saved-model-caption">Current model · original result preserved.</p>
  {missing.length>0&&<div className="saved-model-unavailable"><AlertTriangle size={14}/><div><strong>Incomplete snapshot</strong><p>{missing.length} unrecorded fields use defaults or migration. Results may differ; see inputs.</p></div></div>}
  <RecordPreviewContext.Provider value={fields}><View key={record.id+record.url}/></RecordPreviewContext.Provider>
  <InputLedger fields={fields} missing={missing} id={spec.id}/>
  <details className="saved-model-comparison"><summary><FileText size={13}/> Original encoded inputs ({Object.keys(saved??{}).length})</summary><pre>{JSON.stringify(saved,null,2)}</pre></details>
 </div>;
}
