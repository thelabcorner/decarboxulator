import { BreakdownCard, BreakdownGrid, BreakdownNotes } from './BreakdownDashboard';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, RotateCcw, Thermometer, Grid3x3, ChevronDown } from 'lucide-react';
import { NumberField } from './NumberField';
import { TemperatureUnitSelect } from './TemperatureUnitSelect';
import { HeadspaceEditor } from './HeadspaceEditor';
import { AdvancedFields } from './AdvancedFields';
import {Co2DissolutionEditor, CO2_DISSOLUTION_DEFAULTS, getDissolution} from './Co2DissolutionEditor';
import { HEADSPACE_DEFAULTS, resolveHeadspace } from '../lib/headspace';
import { CannabinoidSelector } from './CannabinoidSelector';
import { FieldGrid, Formula, Notice, Selector, Unavailable } from './ui';
import { WorkspaceActions } from './WorkspaceActions';
import { PressureHeatmap } from './PressureHeatmap';
import { asAbsolutePsi, parsePressureReading } from '../lib/pressureTracker';
import { useCalculatorWorkspace } from '../lib/useCalculatorWorkspace';
import { formatNumber, parseAmount, MAX_INPUT } from '../lib/decarb';
import {
  buildPressureHeatmap, computePressure, convertTemp, P_ATM_PSI,
  parseTemperature, temperatureUnitLabel, type TempUnit,
} from '../lib/pressure';
import {
  cannabinoidChemistry, DEFAULT_ACID_CANNABINOID, isAcidCannabinoid, type AcidCannabinoid,
} from '../lib/cannabinoids';
import { useRecordPreview } from '../lib/recordPreview';
import './PressureWorkbench.css';

export const PRESSURE_DEFAULTS = {
  ...HEADSPACE_DEFAULTS,
  ...CO2_DISSOLUTION_DEFAULTS,
  unit:'g' as const, weight:'28',thcaPct:'85',temp:'240',volume:'16',
  tempUnit:'F' as TempUnit,sealTemp:'70',ambientPsi:'14.6959488',
  sealPressure:'14.6959488',sealPressureBasis:'psia' as 'psia' | 'psig',conversionPct:'100',
  cannabinoid: DEFAULT_ACID_CANNABINOID as AcidCannabinoid,
};
const value = (number:number,places=1) => formatNumber(number,places);
const display = (number:number) => String(Number(number.toPrecision(10)));

/**
 * Screening workbench: the pressure field is the product, not an appendix.
 * Exact point at the center; explicit scenario assumptions; no safety bands.
 */
export function PressureWorkbench({referenceId='tool-reference'}:{referenceId?:string}={}){
  const preview=useRecordPreview();
  const ws=useCalculatorWorkspace('pressure',PRESSURE_DEFAULTS);
  const {weight,thcaPct,temp,volume,tempUnit,sealTemp,ambientPsi,sealPressure,sealPressureBasis,conversionPct,cannabinoid}=ws.values;
  const unit:TempUnit=tempUnit==='C'||tempUnit==='K'?tempUnit:'F';
  const validCannabinoid: AcidCannabinoid = isAcidCannabinoid(cannabinoid) ? cannabinoid : DEFAULT_ACID_CANNABINOID;
  const chem = cannabinoidChemistry(validCannabinoid);
  const dissolution=getDissolution(ws.values);
  const parsed={
    mass:parseAmount(weight,{max:MAX_INPUT}),
    acid:parseAmount(thcaPct,{max:100}),
    temperature:parseTemperature(temp,unit),
    volume:resolveHeadspace(ws.values,volume,weight),
    seal:parseTemperature(sealTemp,unit),
    ambient:parseAmount(ambientPsi,{min:Number.MIN_VALUE}),
    sealPressure:parsePressureReading(sealPressure),
    conversion:parseAmount(conversionPct,{max:100}),
  };
  const sealAbsolute = parsed.ambient.value!==null && parsed.sealPressure.value!==null
    ? asAbsolutePsi(parsed.sealPressure.value,sealPressureBasis,parsed.ambient.value):null;
  const startingCondition=sealAbsolute===null||parsed.ambient.value===null?'invalid'
    :Math.abs(sealAbsolute-parsed.ambient.value)<1e-6?'atmospheric'
    :sealAbsolute<parsed.ambient.value?'vacuum':'pressurized';
  function setInitialPressureFraction(fraction:number) {
    if(parsed.ambient.value===null)return;
    ws.setFields({sealPressureBasis:'psia',sealPressure:display(parsed.ambient.value*fraction)});
  }
  function changeInitialPressureBasis(basis:'psia'|'psig') {
    ws.setFields({sealPressureBasis:basis,
      sealPressure:sealAbsolute===null?sealPressure:
        display(basis==='psig'?sealAbsolute-parsed.ambient.value!:sealAbsolute)});
  }
  const inputsValid=Object.values(parsed).every(p=>p.value!==null) && sealAbsolute!==null &&
    (ws.values.co2Dissolution==='off'||dissolution.value!==null);
  const modelInput=inputsValid?{
      weightG:parsed.mass.value!,thcaPct:parsed.acid.value!,
      tempValue:parsed.temperature.value!,tempUnit:unit,
      headspaceFloz:parsed.volume.value!,sealTempF:convertTemp(parsed.seal.value!,unit,'F'),
      ambientPsi:parsed.ambient.value!,sealPsi:sealAbsolute!,efficiency:parsed.conversion.value!/100,
      cannabinoid:validCannabinoid,
      ...(dissolution.value?{dissolution:dissolution.value}:{}),
    }:null;
  // 50 closed-form gas-law evaluations are cheaper than memo machinery; every
  // render is directly traceable to current validated inputs with no stale fit.
  const result=modelInput?computePressure(modelInput):null;
  const field=modelInput&&result?buildPressureHeatmap(modelInput):[];
  function changeUnit(next:TempUnit){
    if(next===unit)return;
    const t=parsed.temperature.value,s=parsed.seal.value;
    ws.setFields({tempUnit:next,
      temp:t===null?temp:display(convertTemp(t,unit,next)),
      sealTemp:s===null?sealTemp:display(convertTemp(s,unit,next))});
  }
  function useScenario(nextTemp:number,nextVolume:number){
    ws.setFields({temp:display(nextTemp),headspaceMode:'manual',volume:display(nextVolume)});
  }
  // Exact counterfactuals, not local tangent approximations or vessel ratings.
  const reducedConversion=result?computePressure({
    weightG:parsed.mass.value!,thcaPct:parsed.acid.value!,
    tempValue:parsed.temperature.value!,tempUnit:unit,headspaceFloz:parsed.volume.value!,
    sealTempF:convertTemp(parsed.seal.value!,unit,'F'),
    ambientPsi:parsed.ambient.value!,sealPsi:sealAbsolute!,efficiency:0,cannabinoid:validCannabinoid,
    ...(dissolution.value?{dissolution:dissolution.value}:{}),
  }):null;
  const higherVolume=result?computePressure({
    weightG:parsed.mass.value!,thcaPct:parsed.acid.value!,
    tempValue:parsed.temperature.value!,tempUnit:unit,
    headspaceFloz:parsed.volume.value!*1.1,
    sealTempF:convertTemp(parsed.seal.value!,unit,'F'),
    ambientPsi:parsed.ambient.value!,sealPsi:sealAbsolute!,efficiency:parsed.conversion.value!/100,cannabinoid:validCannabinoid,
    ...(dissolution.value?{dissolution:dissolution.value}:{}),
  }):null;
  const tempPlusTen=result?computePressure({
    weightG:parsed.mass.value!,thcaPct:parsed.acid.value!,
    tempValue:parsed.temperature.value!+(unit==='F'?18:10),
    tempUnit:unit,headspaceFloz:parsed.volume.value!,
    sealTempF:convertTemp(parsed.seal.value!,unit,'F'),
    ambientPsi:parsed.ambient.value!,sealPsi:sealAbsolute!,efficiency:parsed.conversion.value!/100,cannabinoid:validCannabinoid,
    ...(dissolution.value?{dissolution:dissolution.value}:{}),
  }):null;
  const analysis=<details open={preview?true:undefined} className="pressure-analysis-strip" aria-label="Model diagnostics">
      <summary className="pressure-analysis-title"><ChartNoAxesCombined size={15} aria-hidden="true"/><h2>Model breakdown</h2><span>Quantities &amp; method</span><ChevronDown size={15} aria-hidden="true"/></summary>
      <div className="breakdown-surface pressure-analysis-content">
      <BreakdownGrid><BreakdownCard title="Model quantities" kind="metrics" wide><div className="pressure-analysis-metrics">
        <div><span>{chem.acid} mass</span><strong>{result?value(result.thcaG,3):'-'} <small>g</small></strong></div>
        <div><span>Theoretical CO2 evolved</span><strong>{result?value(result.co2G,3):'-'} <small>g</small></strong></div>
        <div><span>Thermal rise above initial pressure</span><strong>{result?value(result.pThermalGaugePsi):'-'} <small>PSI</small></strong></div>
        <div><span>At 0% conversion</span><strong>{reducedConversion?value(reducedConversion.pGaugePsi):'-'} <small>PSIG</small></strong></div>
      </div>
      </BreakdownCard>{result&&ws.values.co2Dissolution==='on'&&<BreakdownNotes><Notice>Dissolved CO2 (equilibrium estimate): {value(result.dissolvedCo2Mol,5)} mol{result.nCo2Mol>0?` (${value(result.dissolvedCo2Fraction*100,2)}% of modeled CO2)`:''}.</Notice></BreakdownNotes>}
      {result&&<BreakdownCard title="Model comparisons" kind="model"><div className="pressure-sensitivity">
        <span>Model comparisons</span>
        <p><ArrowDownRight size={13}/> +10% free gas space ⇒ {value((higherVolume?.pGaugePsi??result.pGaugePsi)-result.pGaugePsi,2)} PSI gauge difference</p>
        <p><ArrowUpRight size={13}/> +10°C at fixed conversion ⇒ {value((tempPlusTen?.pGaugePsi??result.pGaugePsi)-result.pGaugePsi,2)} PSI gauge difference</p>
        <small>Model comparisons, not safety margins.{ws.values.co2Dissolution==='on'?' Solubility coefficient held fixed across temperatures.':''}</small>
      </div></BreakdownCard>}
        <BreakdownCard title="Calculation method" kind="reference"><div className="pressure-equation">
        <Formula tex={String.raw`\begin{aligned}
          P_{\mathsf{abs}}&=P_0\frac{T}{T_0}+\frac{\eta\,\mathsf{m}_{\mathsf{${chem.acid}}}}{M_{\mathsf{${chem.acid}}}}\frac{RT}{V_g}\\[5pt]
          P_{\mathsf{gauge}}&=P_{\mathsf{abs}}-P_{\mathsf{ambient}}
        \end{aligned}`}
          caption={`Initial gas is temperature corrected. η is the assumed conversion fraction; M(${chem.acid}) = ${chem.acidMw} g/mol. Equation shown is for the gas-only case. Optional Henry partitioning changes the CO2 term and assumes a constant supplied coefficient.`}/>
      </div>
      </BreakdownCard><BreakdownNotes><Notice variant="warning">Not a worst-case estimate: evaporation, changing volume, partial CO2 dissolution, thermal gradients, leakage, and vessel mechanics can shift the actual pressure in either direction. Do not use this calculation to certify or select a sealed vessel.</Notice></BreakdownNotes></BreakdownGrid>
      </div>
    </details>;
  if(preview)return <section className="saved-model-preview" aria-label="Vessel pressure recalculated details">
    <div className="saved-model-preview-summary"><strong>Modeled gauge pressure</strong><output>{result?value(result.pGaugePsi):'Unavailable'} {result?'PSIG':''}</output>
    <p>Modeled, not a vessel rating.</p>
    <dl className="calculator-app-stats">
      <div><dt>Absolute pressure</dt><dd>{result?value(result.pAbsPsi):'-'} <small>PSIA</small></dd></div>
      <div><dt>CO2 contribution</dt><dd>{result?value(result.pCo2Psi):'-'} <small>PSI</small></dd></div>
      <div><dt>Heated initial gas</dt><dd>{result?value(result.pAirPsi):'-'} <small>PSIA</small></dd></div>
      <div><dt>Free headspace</dt><dd>{parsed.volume.value===null?'-':value(parsed.volume.value,3)} <small>fl oz</small></dd></div>
    </dl></div>
    {analysis}
  </section>;
  return <div className="pressure-workbench">
    <div className="pressure-kpi-strip">
      <div className="pressure-kpi-primary">
        <span><ChartNoAxesCombined size={13}/> Modeled gauge pressure</span>
        <div>{result?<><strong>{value(result.pGaugePsi)}</strong><em>PSIG</em></>:<strong>-</strong>}</div>
        <small>Relative to ambient · modeled, not a safety rating</small>
      </div>
      <div className="pressure-kpi-secondary">
        <div><span>Absolute pressure</span><strong>{result?value(result.pAbsPsi):'-'} <small>PSIA</small></strong></div>
        <div><span>CO2 contribution</span><strong>{result?value(result.pCo2Psi):'-'} <small>PSI</small></strong></div>
        <div><span>Heated initial gas</span><strong>{result?value(result.pAirPsi):'-'} <small>PSIA</small></strong></div>
      </div>
    </div>

    <div className="pressure-controls-caution" role="note"><AlertTriangle size={15} aria-hidden="true"/>
      <span><strong>Model only; not a vessel rating.</strong> Sealed heated vessels can rupture. Other vapors and vessel mechanics are not modeled.</span>
      <a href={'#'+referenceId} onClick={()=>{const el=document.getElementById(referenceId);if(el instanceof HTMLDetailsElement)el.open=true;}}>Limitations <ArrowUpRight size={12}/></a>
    </div>
    <div className="pressure-workspace-grid">
      <div className="pressure-landscape-pane">
        {field.length?<PressureHeatmap cells={field} unit={unit}
          currentPsi={result!.pGaugePsi} onUseScenario={useScenario}/>:
          <div className="pressure-field pressure-field-empty">
            <Unavailable>Enter valid positive free-headspace, material, temperature, and model-assumption values to calculate the field.</Unavailable>
          </div>}
      </div>
      <aside className="pressure-controls" id="pressure-parameters" aria-label="Pressure model inputs">
        <header className="pressure-controls-header">
          <div><h2>Model parameters</h2></div>
          <button type="button" className="pressure-mobile-map" onClick={()=>
            document.getElementById('pressure-landscape')?.scrollIntoView({behavior:'smooth',block:'start'})}>
            <Grid3x3 size={13}/> View map
          </button>
          <WorkspaceActions onReset={ws.reset} shareUrl={ws.shareUrl}
            tool="Vessel pressure" result={result?`${value(result.pGaugePsi)} PSI gauge`:null}/>
        </header>
        <div className="pressure-controls-body">
          <section className="pressure-input-group" aria-label="Sample">
            <CannabinoidSelector context="pressure" label="Starting acid" value={validCannabinoid}
              onChange={v=>ws.setField('cannabinoid',v)}/>
            <FieldGrid>
              <NumberField id="pressure-weight" label="Sample mass" value={weight}
                onChange={v=>ws.setField('weight',v)} suffix="g" error={parsed.mass.error}/>
              <NumberField id="pressure-thca" label={`${chem.acid} fraction`} value={thcaPct}
                onChange={v=>ws.setField('thcaPct',v)} suffix="%" error={parsed.acid.error} max={100}/>
            </FieldGrid>
          </section>
          <section className="pressure-input-group" aria-label="Temperature and headspace">
            <div className="pressure-input-pair">
              <NumberField id="pressure-temp" label="Process temperature" value={temp}
                onChange={v=>ws.setField('temp',v)} suffix={temperatureUnitLabel(unit)} error={parsed.temperature.error}
                min={convertTemp(0,'K',unit)}/>
              <TemperatureUnitSelect label="Temperature unit" value={unit} onChange={changeUnit}/>
            </div>
            <HeadspaceEditor compact manualId="pressure-vol" fields={ws.values} sampleMassG={weight} manualFloz={volume}
              onField={(key,value)=>ws.setFields({[key]:value})} onManual={v=>ws.setField('volume',v)}/>
          </section>
          <div className="pressure-advanced-group">
            <AdvancedFields title="Advanced settings"
              summary={!inputsValid?'Check inputs':ws.values.co2Dissolution==='on'?'Henry model · '+startingCondition:startingCondition==='atmospheric'?'Gas only · ambient':startingCondition==='vacuum'?'Gas only · vacuum':'Gas only · custom'}
              initiallyOpen={parsed.seal.value===null||parsed.ambient.value===null||sealAbsolute===null||parsed.conversion.value===null||!!dissolution.error}>
          <section className="pressure-starting" aria-label="Initial sealed gas pressure">
            <div className="pressure-starting-heading">
              <strong>Initial sealed-gas pressure</strong>
              <span data-condition={startingCondition}>{startingCondition==='vacuum'?'Under vacuum'
                :startingCondition==='atmospheric'?'At ambient'
                :startingCondition==='pressurized'?'Above ambient':'Check pressure'}</span>
            </div>
            <div className="pressure-starting-presets" role="group" aria-label="Initial pressure examples">
              <button type="button" onClick={()=>setInitialPressureFraction(1)}
                aria-pressed={startingCondition==='atmospheric'}>At ambient</button>
              <button type="button" onClick={()=>setInitialPressureFraction(0.5)}
                aria-pressed={sealAbsolute!==null&&parsed.ambient.value!==null&&
                  Math.abs(sealAbsolute-parsed.ambient.value/2)<1e-6}>50% ambient · example vacuum</button>
            </div>
            <Selector label="Initial pressure units" value={sealPressureBasis}
              onChange={changeInitialPressureBasis}
              options={[{value:'psia',label:'Absolute · PSIA'},{value:'psig',label:'Gauge / vacuum · PSIG'}]}/>
            <FieldGrid>
              <NumberField id="pressure-start-pressure" label="Pressure when sealed" value={sealPressure}
                onChange={v=>ws.setField('sealPressure',v)} suffix={sealPressureBasis.toUpperCase()}
                min={sealPressureBasis==='psia'?0:-1e9}
                error={parsed.sealPressure.error??(sealAbsolute===null?'Absolute pressure cannot be negative':null)}
                hint="Below ambient PSIA = vacuum; negative PSIG = vacuum."/>
              <NumberField id="pressure-ambient" label="Outside ambient pressure" value={ambientPsi}
                onChange={v=>ws.setField('ambientPsi',v)} suffix="PSIA"
                error={parsed.ambient.error} min={0.000000001}/>
            </FieldGrid>
            <p className="pressure-starting-readout" aria-live="polite">
              {sealAbsolute===null||parsed.ambient.value===null?'Enter a valid nonnegative absolute starting pressure.'
                :`${formatNumber(sealAbsolute,3)} PSIA · ${formatNumber(sealAbsolute-parsed.ambient.value,3)} PSIG at sealing`}
            </p>
            <p className="pressure-starting-note">
              Models a closed vessel initially sealed at this pressure. A pump continuously
              maintaining vacuum or a vented vessel is not modeled. The 50% example is illustrative, not a recommended setpoint.
            </p>
          </section>

              <div className="pressure-advanced-assumptions">
                <FieldGrid>
            <NumberField id="pressure-seal" label="Temperature when sealed" value={sealTemp}
              onChange={v=>ws.setField('sealTemp',v)} suffix={temperatureUnitLabel(unit)} error={parsed.seal.error}
              min={convertTemp(0,'K',unit)}/>
            <NumberField id="pressure-conversion" label={`Assumed ${chem.acid} conversion`} value={conversionPct}
              onChange={v=>ws.setField('conversionPct',v)} suffix="%"
              error={parsed.conversion.error} max={100}
              hint="Fraction converted at the modeled instant, not a measured assay"/>
                </FieldGrid>
            <button type="button" className="pressure-reset-assumptions" onClick={()=>ws.setFields({
              sealTemp:display(convertTemp(70,'F',unit)),ambientPsi:display(P_ATM_PSI),
               sealPressure:display(P_ATM_PSI),sealPressureBasis:'psia',conversionPct:'100',
            })}><RotateCcw size={12}/> Restore standard assumptions</button>
              </div>
              <Co2DissolutionEditor fields={ws.values} onChange={(key,value)=>ws.setFields({[key]:value})}/>
          <div className="pressure-presets">
            <span className="pressure-small-caption"><Thermometer size={12}/> Process presets</span>
            <div>
              {[150,170,200,220,240].map(t=>convertTemp(t,'F',unit)).map(t=>
                <button key={t} type="button" onClick={()=>ws.setField('temp',String(t))}
                  aria-pressed={parsed.temperature.value===t}>{value(t,unit==='F'?0:1)}{temperatureUnitLabel(unit)}</button>)}
            </div>
          </div>
            </AdvancedFields>
            <div className="pressure-assumption-status" aria-label="Active assumptions" role="status">
              <span>Initial gas <strong>{sealAbsolute===null?'—':value(sealAbsolute,3)+' PSIA'} · {parsed.seal.value===null?'—':display(parsed.seal.value)+temperatureUnitLabel(unit)}</strong></span>
              <span>Conversion <strong>{conversionPct}%</strong></span>
              <span>CO2 <strong>{ws.values.co2Dissolution==='on'?'Henry':'Gas only'}</strong></span>
            </div>
          </div>
        </div>
      </aside>
    </div>

    {analysis}
  </div>;
}
