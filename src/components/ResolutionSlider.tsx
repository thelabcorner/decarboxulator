import { useId, type CSSProperties } from 'react';
import { NumberField } from './NumberField';
import './ResolutionSlider.css';

type Props={
  id?:string; label:string; value:string; onChange:(value:string)=>void;
  unit:string; min:number; max:number; sliderMin:number; sliderMax:number;
  mode?:'linear'|'log'; digits?:number; presets?:readonly number[]; hint?:string;
  showSlider?:boolean; help?:string;
};

/** Exact numeric input plus an optional adjustment control.
 * Preset positions are discrete choices, never a quantization of typed input.
 */
export function ResolutionSlider({
  id,label,value,onChange,unit,min,max,sliderMin,sliderMax,
  mode='linear',digits=3,presets,hint,showSlider=false,help,
}:Props){
  const generatedId=useId(), inputId=id??generatedId;
  const number=Number(value),valid=value.trim()!==''&&Number.isFinite(number)&&number>=min&&number<=max;
  const bounded=Math.max(sliderMin,Math.min(sliderMax,valid?number:sliderMin));
  const exact=presets?.findIndex(n=>n===number)??-1;
  const custom=Boolean(presets&&valid&&exact<0);
  const position=presets
    ?presets.reduce((best,current,index)=>Math.abs(Math.log(current/bounded))<Math.abs(Math.log(presets[best]/bounded))?index:best,0)
    :mode==='log'
      ?(Math.log10(bounded)-Math.log10(sliderMin))/(Math.log10(sliderMax)-Math.log10(sliderMin))*1000
      :(bounded-sliderMin)/(sliderMax-sliderMin)*1000;
  const end=presets?presets.length-1:1000;
  const shown=Boolean(presets)||showSlider;
  const current=Math.max(0,Math.min(end,position));
  function slide(raw:string){
    const n=Number(raw);
    if(presets){onChange(String(presets[Math.round(n)]??presets[0]));return;}
    const next=mode==='log'
      ?10**(Math.log10(sliderMin)+n/end*(Math.log10(sliderMax)-Math.log10(sliderMin)))
      :sliderMin+n/end*(sliderMax-sliderMin);
    onChange(String(Number(next.toPrecision(digits+2))));
  }
  return <div className="resolution-slider" data-presets={Boolean(presets)}>
    <NumberField id={inputId} label={label} value={value} onChange={onChange} suffix={unit}
      min={min} max={max} help={help} error={!valid&&value.trim()!==''?'Enter a value within the supported range':null}
      aside={presets?(custom?'Custom':valid?'Preset':undefined):undefined}/>
    {shown&&<div className="resolution-slider-adjustment">
      <div className="resolution-slider-rail" data-custom={custom||!valid}
        style={{'--resolution-fill':(custom||!valid?0:current/end*100)+'%'} as CSSProperties}>
        {presets&&<div className="resolution-slider-dots" aria-hidden="true">
          {presets.map((n,index)=><i key={n} data-selected={valid&&exact===index} data-passed={valid&&exact>=index}
            style={{left:index/end*100+'%'}}/>)}
        </div>}
        <input id={inputId+'-slider'} type="range" className="resolution-slider-track"
          min={0} max={end} step={1} value={current}
          onChange={event=>slide(event.target.value)}
          onClick={event=>{if(custom)slide(event.currentTarget.value);}}
          aria-label={label+' slider'}
          aria-valuetext={presets?String(presets[current])+' '+unit+(custom?' (nearest preset; custom value retained)':''):valid?number+' '+unit:'Invalid value'}/>
      </div>
      {presets?<div className="resolution-slider-stops" role="group" aria-label={label+' presets'}>
        {presets.map((n,index)=><button key={n} type="button" aria-pressed={valid&&exact===index}
          aria-label={n+' '+unit+' display increment'} onClick={()=>onChange(String(n))}
          style={{'--stop':index/end*100+'%','--stop-shift':1-2*index/end} as CSSProperties}>{n}</button>)}
      </div>:<div className="resolution-slider-endpoints"><span>{sliderMin} {unit}</span><span>{sliderMax} {unit}</span></div>}
    </div>}
    {hint&&<p className="resolution-slider-hint">{hint}</p>}
  </div>;
}
