import {useEffect,useLayoutEffect,useId,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {Check,ChevronLeft,ChevronRight,Hand,Maximize,Minimize,Minus,Plus,RotateCcw,SlidersHorizontal, X} from 'lucide-react';
import {TERPENES,PRESSURE_UNITS,fromKelvin,pressureRange,sampleSaturation,saturationPressure,type SaturationModel,type EquilibriumPressureUnit,type EquilibriumTemperatureUnit} from '../lib/terpeneEquilibrium';
import {createPortal} from 'react-dom';
import {ScrollView} from './ScrollView';
import {CameraController} from '@zoomport/core';
import {bindViewport} from '@zoomport/dom/input';
import {useChartFullscreen} from '../lib/useChartFullscreen';
import './SaturationPlot.css';
const fmt=(n:number)=>Number.isFinite(n)?(n!==0&&(Math.abs(n)<.01||Math.abs(n)>=1e7)?n.toExponential(2):n.toLocaleString('en-US',{maximumSignificantDigits:4})):'—';
type Props={model:SaturationModel;pointK:number|null;operatingPa:number|null;tUnit:EquilibriumTemperatureUnit;pUnit:EquilibriumPressureUnit;comparisonIds:string[];onComparisonIds:(ids:string[])=>void};
export function SaturationPlot({model,pointK,operatingPa,tUnit,pUnit,comparisonIds,onComparisonIds}:Props){
 const root=useRef<HTMLDivElement>(null),viewport=useRef<HTMLDivElement>(null),clip=useId();
 const [camera]=useState(()=>new CameraController({minScale:1,maxScale:40}));
 const cam=useSyncExternalStore(camera.subscribe,camera.getSnapshot,camera.getSnapshot);
 const frame=useRef<HTMLDivElement>(null),fullscreenTrigger=useRef<HTMLButtonElement>(null);
 const [frameHeight,setFrameHeight]=useState(250);
 const [width,setWidth]=useState(520),[panMode,setPanMode]=useState(true),[picker,setPicker]=useState(false),[query,setQuery]=useState(''),[cursor,setCursor]=useState<number|null>(null);

 const fullscreen=useChartFullscreen(root,fullscreenTrigger,()=>setPicker(false));
 const pickerId=useId(),pickerTrigger=useRef<HTMLButtonElement>(null),pickerPanel=useRef<HTMLDivElement>(null),searchRef=useRef<HTMLInputElement>(null);
 const [pickerPosition,setPickerPosition]=useState<{left:number;top:number;width:number;maxHeight:number}|null>(null);
 useLayoutEffect(()=>{
  if(!picker)return;
  const measure=()=>{
   const trigger=pickerTrigger.current;if(!trigger)return;
   const rect=trigger.getBoundingClientRect(),vv=window.visualViewport;
   const left=vv?.offsetLeft??0,top=vv?.offsetTop??0,w=vv?.width??innerWidth,h=vv?.height??innerHeight;
   const pw=Math.min(320,w-16),available=Math.max(80,h-16),ph=Math.min(340,available);
   const below=top+h-8-rect.bottom-5,above=rect.top-top-13;
   const py=below>=ph?rect.bottom+5:above>=ph?rect.top-5-ph:Math.max(top+8,Math.min(rect.bottom+5,top+h-8-ph));
   setPickerPosition({left:Math.max(left+8,Math.min(rect.left,left+w-8-pw)),top:py,width:pw,maxHeight:ph});
  };
  measure();
  const outside=(e:globalThis.PointerEvent)=>{if(e.target instanceof Node&&!pickerPanel.current?.contains(e.target)&&!pickerTrigger.current?.contains(e.target))setPicker(false)};
  const escape=(e:globalThis.KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();setPicker(false);pickerTrigger.current?.focus({preventScroll:true})}};
  const scroll=(e:Event)=>{if(e.target instanceof Node&&pickerPanel.current?.contains(e.target))return;measure()};
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);
  window.addEventListener('resize',measure);window.addEventListener('scroll',scroll,true);
  window.visualViewport?.addEventListener('resize',measure);window.visualViewport?.addEventListener('scroll',measure);
  return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);window.removeEventListener('resize',measure);window.removeEventListener('scroll',scroll,true);window.visualViewport?.removeEventListener('resize',measure);window.visualViewport?.removeEventListener('scroll',measure)};
 },[picker,fullscreen.expanded]);
 function closePicker(){setPicker(false);pickerTrigger.current?.focus({preventScroll:true})}
 const models=useMemo(()=>[model,...TERPENES.filter(m=>m.id!==model.id&&comparisonIds.includes(m.id))],[model,comparisonIds]);
 const series=useMemo(()=>models.map(m=>({m,points:sampleSaturation(m,160)})),[models]);
 useEffect(()=>{const el=root.current;if(!el)return;const ro=new ResizeObserver(([e])=>setWidth(Math.max(220,Math.floor(e.contentRect.width))));ro.observe(el);return()=>ro.disconnect()},[]);
 useEffect(()=>{camera.jumpTo({x:0,y:0,scale:1});setCursor(null)},[camera,model.id,comparisonIds]);
 useLayoutEffect(()=>{if(!fullscreen.expanded)return;const el=frame.current;if(!el)return;const measure=()=>setFrameHeight(Math.max(140,Math.floor(el.clientHeight)));measure();const ro=new ResizeObserver(measure);ro.observe(el);return()=>ro.disconnect()},[fullscreen.expanded]);
 const minT=Math.min(...models.map(m=>m.minK)),maxT=Math.max(...models.map(m=>m.maxK));
 const [minLog,maxLog]=useMemo(()=>{const ranges=models.map(pressureRange);return [Math.min(...ranges.map(r=>Math.log(r[0]))),Math.max(...ranges.map(r=>Math.log(r[1])))];},[models]);
 const hasPoint=pointK!==null&&operatingPa!==null&&operatingPa>0&&Number.isFinite(operatingPa)&&pointK>=minT&&pointK<=maxT;
 const lowP=hasPoint?Math.min(minLog,Math.log(operatingPa)):minLog,highP=hasPoint?Math.max(maxLog,Math.log(operatingPa)):maxLog;
 const height=fullscreen.expanded?frameHeight:width<360?215:250,left=width<360?61:72,right=width-11,top=22,bottom=height-37,plotW=Math.max(1,right-left),plotH=bottom-top;
 const start=minT+(maxT-minT)*(-cam.x/(plotW*cam.scale)),end=start+(maxT-minT)/cam.scale;
 const logHigh=highP+(highP-lowP)*cam.y/(plotH*cam.scale),logLow=logHigh-(highP-lowP)/cam.scale;
 const x=(t:number)=>left+plotW*(t-start)/(end-start);
 const y=(p:number)=>bottom-plotH*(Math.log(p)-logLow)/(logHigh-logLow||1);
 const previousSize=useRef<{width:number;height:number}|null>(null);
 useLayoutEffect(()=>{const old=previousSize.current;camera.stop();const snapshot=camera.getSnapshot();camera.setViewport(plotW,plotH);camera.setBounds({x:0,y:0,width:plotW,height:plotH});camera.jumpTo({x:old?snapshot.x*plotW/old.width:0,y:old?snapshot.y*plotH/old.height:0,scale:snapshot.scale});previousSize.current={width:plotW,height:plotH}},[camera,plotW,plotH]);
 useEffect(()=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>camera.setReducedMotion(media.matches);update();media.addEventListener('change',update);return()=>{media.removeEventListener('change',update);camera.stop()}},[camera]);
 useEffect(()=>{const el=viewport.current;if(!el)return;return bindViewport(camera,el,()=>({enablePan:panMode||!window.matchMedia('(pointer: coarse)').matches,enablePinch:panMode,enableKeyboard:true,enableInertia:false,pointerMoveScheduling:'frame',keyboardZoomFactor:1.5,wheelMode:'zoom',wheelAtBounds:'capture',wheelSensitivity:.0035}))},[camera,panMode]);
 const unit=tUnit==='K'?'K':'°'+tUnit;
 const inspect=(clientX:number)=>{const box=viewport.current?.getBoundingClientRect();if(box&&box.width>0)setCursor(start+Math.max(0,Math.min(1,(clientX-box.left)/box.width))*(end-start))};
 function zoom(factor:number){camera.zoomBy(factor)}
 function pan(delta:number){camera.panBy(-delta*plotW,0,true)}
 function toggle(id:string){onComparisonIds(comparisonIds.includes(id)?comparisonIds.filter(x=>x!==id):[...comparisonIds,id]);}
 function reset(){camera.jumpTo({x:0,y:0,scale:1});setCursor(null)}
 const selected=cursor!==null&&cursor>=start&&cursor<=end;
 const at=selected?cursor:null;
 return <div className="saturation-host" style={fullscreen.expanded?{minHeight:fullscreen.placeholder}:undefined}><div className="terpene-chart saturation-explorer" ref={root} data-expanded={fullscreen.expanded} role={fullscreen.expanded?'dialog':undefined} aria-modal={fullscreen.expanded||undefined} aria-label={fullscreen.expanded?'Fullscreen saturation chart':undefined}>
  <div className="terpene-chart-title"><strong>Liquid–vapor boundary</strong><div className="saturation-title-meta"><span className="metadata-badge">Log P</span><span className="metadata-badge saturation-zoom" aria-label="Chart zoom">{Math.round(cam.scale*100)/100}×</span><button ref={fullscreenTrigger} type="button" className="saturation-fullscreen-toggle" title={fullscreen.expanded?'Exit fullscreen':'Fullscreen chart'} aria-label={fullscreen.expanded?'Exit fullscreen':'Fullscreen chart'} aria-expanded={fullscreen.expanded} disabled={fullscreen.pending} onClick={()=>void fullscreen.toggle()}>{fullscreen.expanded?<Minimize size={15}/>:<Maximize size={15}/>}</button></div></div>
  <div className="saturation-toolbar">
   <button ref={pickerTrigger} type="button" className="saturation-picker-trigger" onClick={()=>{setQuery('');setPicker(v=>!v)}} aria-expanded={picker} aria-controls={picker?pickerId:undefined} aria-haspopup="dialog"><SlidersHorizontal size={13}/> Curves <span className="metadata-badge">{models.length}</span></button>
   <div className="saturation-tools" role="group" aria-label="Chart navigation">
    <button type="button" title="Zoom out" aria-label="Zoom out" disabled={cam.scale<=1.00001} onClick={()=>zoom(1/1.5)}><Minus size={14}/></button>
    <button type="button" title="Zoom in" aria-label="Zoom in" disabled={cam.scale>=39.999} onClick={()=>zoom(1.5)}><Plus size={14}/></button>
    <button type="button" title="Pan left" aria-label="Pan left" disabled={!camera.canPanBy(1,0)} onClick={()=>pan(-.2)}><ChevronLeft size={14}/></button>
    <button type="button" title="Pan right" aria-label="Pan right" disabled={!camera.canPanBy(-1,0)} onClick={()=>pan(.2)}><ChevronRight size={14}/></button>
    <button type="button" title="Toggle touch navigation" aria-label="Touch pan and pinch" aria-pressed={panMode} onClick={()=>setPanMode(v=>!v)}><Hand size={14}/></button>
    <button type="button" title="Reset chart" aria-label="Reset chart" onClick={reset}><RotateCcw size={13}/></button>
   </div>
  </div>
  {picker&&pickerPosition&&createPortal(<div ref={pickerPanel} id={pickerId} className="saturation-picker" role="dialog" aria-label="Visible curves" style={pickerPosition}>
    <div className="saturation-picker-head"><strong>Visible curves</strong><span className="metadata-badge">{models.length} selected</span><button type="button" onClick={()=>onComparisonIds([])} disabled={comparisonIds.length===0}>Clear</button><button type="button" aria-label="Close curve picker" onClick={closePicker}><X size={14}/></button></div>
    <input ref={searchRef} aria-label="Search compounds" placeholder="Find a compound…" value={query} onChange={e=>setQuery(e.target.value)}/>
    <ScrollView className="saturation-picker-scroll" viewportLabel="Available curves" viewportTabIndex={-1}>
     <div className="saturation-picker-list" role="group" aria-label="Visible curves">{TERPENES.filter(m=>(m.name+' '+m.formula+' '+m.cas).toLowerCase().includes(query.toLowerCase())).map(m=><button type="button" key={m.id} disabled={m.id===model.id} aria-pressed={models.some(x=>x.id===m.id)} onClick={()=>toggle(m.id)}><i style={{background:m.color}}/><span>{m.name}</span><small>{m.id===model.id?'Primary':m.formula}</small><span className="saturation-check" aria-hidden="true">{models.some(x=>x.id===m.id)&&<Check size={12}/>}</span></button>)}
     {!TERPENES.some(m=>(m.name+' '+m.formula+' '+m.cas).toLowerCase().includes(query.toLowerCase()))&&<p className="saturation-picker-empty">No matching compounds</p>}</div>
    </ScrollView>
    <button type="button" className="saturation-picker-done" onClick={closePicker}>Done</button>
   </div>,fullscreen.expanded&&root.current?root.current:document.body)}
  <ScrollView className="saturation-chip-scroll" orientation="horizontal" viewportLabel="Selected curves" viewportTabIndex={-1}><div className="saturation-chips">{models.map(m=><span key={m.id} className="metadata-badge"><i style={{background:m.color}}/>{m.name}{m.id!==model.id&&<button type="button" aria-label={'Remove '+m.name} onClick={()=>toggle(m.id)}><X size={11}/></button>}</span>)}</div></ScrollView>
  <div ref={frame} className="saturation-plot-frame"><svg viewBox={'0 0 '+width+' '+height} role="img" aria-label="Pure-component saturation chart">

   <defs><clipPath id={clip}><rect x={left} y={top} width={plotW} height={bottom-top}/></clipPath></defs>
   {[0,.25,.5,.75,1].map(f=>{const py=bottom-(bottom-top)*f;return <g key={f}><line x1={left} x2={right} y1={py} y2={py} stroke="currentColor" opacity=".15"/><text x={left-6} y={py+3} textAnchor="end">{fmt(Math.exp(logLow+f*(logHigh-logLow))/PRESSURE_UNITS[pUnit])}</text></g>})}
   {[0,.5,1].map(f=>{const t=start+f*(end-start);return <g key={f}><line x1={x(t)} x2={x(t)} y1={top} y2={bottom} stroke="currentColor" opacity=".1"/><text x={x(t)} y={bottom+16} textAnchor={f===0?'start':f===1?'end':'middle'}>{fmt(fromKelvin(t,tUnit))}</text></g>})}
   <text x="0" y="11">{pUnit} (abs)</text><text x={right} y={height-3} textAnchor="end">{unit}</text>
   <g clipPath={'url(#'+clip+')'}>
    {models.length===1&&series[0].points.length>0&&<><polygon points={x(model.minK)+','+top+' '+x(model.maxK)+','+top+' '+series[0].points.slice().reverse().map(p=>x(p.t)+','+y(p.p)).join(' ')} fill="var(--phase-liquid)" opacity=".10"/><polygon points={series[0].points.map(p=>x(p.t)+','+y(p.p)).join(' ')+' '+x(model.maxK)+','+bottom+' '+x(model.minK)+','+bottom} fill="var(--phase-vapor)" opacity=".10"/></>}
    {series.map(({m,points:s})=><polyline key={m.id} data-compound={m.id} points={s.map(p=>x(p.t)+','+y(p.p)).join(' ')} stroke={m.color} strokeWidth={m.id===model.id?2.5:1.7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" fill="none"/>)}
    {hasPoint&&<g><line x1={left} x2={x(pointK)} y1={y(operatingPa)} y2={y(operatingPa)} stroke="var(--ink)" strokeDasharray="4 4" opacity=".5"/><circle cx={x(pointK)} cy={y(operatingPa)} r="4" fill="var(--ink)" stroke="var(--panel)" strokeWidth="1.5"/></g>}
    {at!==null&&<g><line x1={x(at)} x2={x(at)} y1={top} y2={bottom} stroke="var(--muted)" strokeDasharray="3 3"/>{models.map(m=>{const v=saturationPressure(m,at).value;return v===null?null:<circle key={m.id} cx={x(at)} cy={y(v)} r="3" fill={m.color} stroke="var(--panel)" strokeWidth="1"/>})}</g>}
   </g>
  </svg><div ref={viewport} className="saturation-gesture-viewport" data-pan={panMode} tabIndex={0} aria-label="Zoomport chart navigation. Plus and minus zoom; arrow keys pan; zero fits; Home resets." style={{left:100*left/width+'%',top:100*top/height+'%',width:100*plotW/width+'%',height:100*plotH/height+'%'}} onPointerMove={e=>{if(e.pointerType==='mouse'&&e.buttons===0)inspect(e.clientX)}} onClick={e=>inspect(e.clientX)} onKeyDown={e=>{if(e.key==='Home'){e.preventDefault();reset()}}}/></div>
  {models.length===1&&<div className="terpene-chart-legend"><span><i data-region="liquid"/>Above: liquid favored</span><span><i data-region="vapor"/>Below: vapor favored</span><span><i data-region="point"/>Entered conditions</span></div>}
  <div className="saturation-range"><span>{fmt(fromKelvin(start,tUnit))}–{fmt(fromKelvin(end,tUnit))} {unit}</span><span>{models.length} {models.length===1?'curve':'curves'}</span></div>
  <div className="saturation-readout">{at!==null?<><strong>{fmt(fromKelvin(at,tUnit))} {unit}</strong><ScrollView className="saturation-readout-scroll" viewportLabel="Curve pressure readings" thumbVisibility="hover"><div className="saturation-readout-rows">{models.map(m=>{const v=saturationPressure(m,at).value;return <span key={m.id}><i style={{background:m.color}}/>{m.name}<b>{v===null?'Outside data range':fmt(v/PRESSURE_UNITS[pUnit])+' '+pUnit}</b></span>})}</div></ScrollView></>:<span className="saturation-readout-empty">Move over or tap the plot to inspect values.</span>}</div>
  <div className="saturation-help"><span className="saturation-desktop-hint">Scroll to zoom · drag to pan</span><span className="saturation-touch-hint">{panMode?'Pinch / drag · hand off to scroll':'Tap to inspect · hand on to navigate'}</span><span>Pure liquids only</span></div>
 </div></div>;
}
