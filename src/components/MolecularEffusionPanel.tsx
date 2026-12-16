import { useState } from 'react';
import { AdvancedFields } from './AdvancedFields';
import { NumberField } from './NumberField';
import { FieldGrid, Formula, Notice } from './ui';
import { molecularEffusion } from '../lib/molecularEffusion';

const fmt=(n:number)=>n.toLocaleString('en-US',{maximumSignificantDigits:4,notation:n<.01||n>=1e6?'scientific':'standard'});
const numeric=(s:string)=>s.trim()!==''?Number(s):NaN;
export function MolecularEffusionPanel({temperatureK,saturationPa,totalPa,molarMassKg}:{temperatureK:number|null;saturationPa:number|null;totalPa:number|null;molarMassKg:number}){
 const [partial,setPartial]=useState(''),[volume,setVolume]=useState(''),[diameter,setDiameter]=useState(''),[path,setPath]=useState('');
 const partialPa=numeric(partial);
 const admissible=totalPa!==null&&partialPa>0&&partialPa<=totalPa;
 const result=molecularEffusion({partialPa:admissible?partialPa:NaN,temperatureK:temperatureK??NaN,molarMassKg,volumeM3:numeric(volume)*1e-3,diameterM:numeric(diameter)*1e-6,meanFreePathM:numeric(path)*1e-6});
 return <AdvancedFields title="Gas effusion" summary="Ideal aperture model">
  <Notice>Gas-only reservoir escaping through a thin aperture into vacuum. Not a liquid evaporation or material-loss model.</Notice>
  <div className="terpene-range"><strong>Saturation pressure</strong><span>{saturationPa===null?'Unavailable':fmt(saturationPa)+' Pa'}</span></div>
  <button type="button" className="text-button" disabled={saturationPa===null||totalPa===null||saturationPa>totalPa} onClick={()=>{if(saturationPa!==null)setPartial(String(saturationPa));}}>Assume saturated vapor</button>
  <FieldGrid>
   <NumberField label="Species partial pressure" id="effusion-partial" value={partial} onChange={setPartial} suffix="Pa" error={partial!==''&&!admissible?'Must be positive and no greater than total pressure':null}/>
   <NumberField label="Gas volume" id="effusion-volume" value={volume} onChange={setVolume} suffix="L"/>
   <NumberField label="Aperture diameter" id="effusion-diameter" value={diameter} onChange={setDiameter} suffix="µm"/>
   <NumberField label="Known mean free path" id="effusion-path" value={path} onChange={setPath} suffix="µm"/>
  </FieldGrid>
  <p className="field-hint">Use measured partial pressure or explicitly assume saturation. Enter the mean free path for the actual gas conditions; the main calculator supplies total pressure and temperature. Saturation is not available when its pressure exceeds total pressure.</p>
  {result.status==='ok'?<div className="terpene-data effusion-results" aria-live="polite">
   <div><span>Initial mass flow</span><strong>{fmt(result.initialKgPerS*3.6e9)} mg/hr</strong></div>
   <div><span>Gas inventory</span><strong>{fmt(result.inventoryKg*1e6)} mg</strong></div>
   <div><span>Gas concentration</span><strong>{fmt(result.concentrationKgM3*1000)} mg/L</strong></div>
   <div><span>Gas-only half-life</span><strong>{fmt(result.halfLifeS)} s</strong></div>
  </div>:<div className="terpene-range" data-status="invalid"><strong>{result.status==='regime'?'Outside molecular-flow criterion':'Enter gas and aperture data'}</strong><span>{result.status==='regime'?'Kn = '+fmt(result.kn)+' · requires ≥ 10':'No rate inferred from volume alone'}</span></div>}
  <Formula tex={String.raw`\dot m=A p_i\sqrt{\frac{M}{2\pi RT}},\quad m_g=\frac{p_iVM}{RT}`} caption="Initial rate only. Gas inventory decays exponentially in this ideal model; liquid replenishment is excluded."/>
  <a href="https://farside.ph.utexas.edu/teaching/355/Surveyhtml/node224.html" target="_blank" rel="noreferrer">Molecular effusion reference</a>
 </AdvancedFields>;
}
