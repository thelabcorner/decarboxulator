import { useId } from 'react';
import type { TempUnit } from '../lib/pressure';
import './TemperatureUnitSelect.css';

const units=[{value:'F',label:'°F',name:'Fahrenheit'},{value:'C',label:'°C',name:'Celsius'},{value:'K',label:'K',name:'Kelvin'}] as const;

/** Native radio semantics, with a compact asymmetric segmented presentation. */
export function TemperatureUnitSelect({value,onChange,label='Temperature unit'}:{
 value:TempUnit; onChange:(unit:TempUnit)=>void; label?:string;
}){
 const id=useId();
 return <fieldset className="temperature-unit-field">
  <legend>{label}</legend>
  <div className="temperature-unit-radio">
   {units.map(u=><label key={u.value} data-unit={u.value} data-selected={u.value===value}>
    <input type="radio" name={id} value={u.value} checked={u.value===value} onChange={()=>onChange(u.value)} aria-label={u.name}/>
    <span aria-hidden="true">{u.label}</span>
   </label>)}
  </div>
 </fieldset>;
}
