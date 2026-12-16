import { useEffect, useRef, type ReactNode, type PointerEvent, type KeyboardEvent } from 'react';
import './DockedLibrary.css';

const KEY = 'decarboxulator-library-width';
const DEFAULT = 660, MIN = 320, MAX = 1040, WORKSPACE_MIN = 400;
function readWidth() {
  try {
    const n=Number(localStorage.getItem(KEY));
    return Number.isFinite(n)&&n>=MIN&&n<=MAX?n:DEFAULT;
  } catch { return DEFAULT; }
}
function saveWidth(n:number) { try { localStorage.setItem(KEY,String(n)); } catch { /* private browsing */ } }
type Drag={pointer:number; x:number; width:number; previous:number};

export function DockedLibrary({children}:{children:ReactNode}) {
  const dock=useRef<HTMLDivElement>(null);
  const handle=useRef<HTMLDivElement>(null);
  const preferred=useRef(DEFAULT);
  const active=useRef<Drag|null>(null);
  const queued=useRef(DEFAULT);
  const frame=useRef<number|null>(null);
  function maxWidth() {
    return Math.max(MIN,Math.min(MAX,(dock.current?.parentElement?.clientWidth??MAX+WORKSPACE_MIN)-WORKSPACE_MIN));
  }
  function clamp(n:number) {return Math.round(Math.max(MIN,Math.min(maxWidth(),n)));}
  function sync() {
    if(!dock.current||!handle.current)return;
    const width=Math.round(dock.current.getBoundingClientRect().width);
    handle.current.setAttribute('aria-valuemin',String(MIN));
    handle.current.setAttribute('aria-valuemax',String(maxWidth()));
    handle.current.setAttribute('aria-valuenow',String(clamp(width)));
    handle.current.setAttribute('aria-valuetext',width+' pixels');
  }
  function apply(n:number) {
    dock.current?.style.setProperty('--library-preferred-width',n+'px');
  }
  function commit(n:number){preferred.current=n;apply(n);saveWidth(n);}
  function stopFrame(){if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}}
  useEffect(()=>{
    preferred.current=readWidth();apply(preferred.current);
    const observer=new ResizeObserver(sync);
    if(dock.current){observer.observe(dock.current);if(dock.current.parentElement)observer.observe(dock.current.parentElement);}
    sync();
    return ()=>{observer.disconnect();stopFrame();};
  },[]);
  function begin(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0||active.current||!dock.current)return;
    e.preventDefault();e.currentTarget.focus({preventScroll:true});e.currentTarget.setPointerCapture(e.pointerId);
    active.current={pointer:e.pointerId,x:e.clientX,width:dock.current.getBoundingClientRect().width,previous:preferred.current};
    dock.current.dataset.resizing='true';
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const d=active.current;if(!d||e.pointerId!==d.pointer)return;
    queued.current=clamp(d.width+d.x-e.clientX);
    if(frame.current===null)frame.current=requestAnimationFrame(()=>{frame.current=null;apply(queued.current);});
  }
  function finish(e:PointerEvent<HTMLDivElement>,cancel=false){
    const d=active.current;if(!d||e.pointerId!==d.pointer)return;
    stopFrame();active.current=null;
    if(cancel)apply(d.previous);else commit(clamp(d.width+d.x-e.clientX));
    if(dock.current)delete dock.current.dataset.resizing;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function keyboard(e:KeyboardEvent<HTMLDivElement>){
    const width=dock.current?.getBoundingClientRect().width??preferred.current;
    const step=e.shiftKey?64:16;
    let n:number;
    switch(e.key){
      case 'ArrowLeft':n=width+step;break;
      case 'ArrowRight':n=width-step;break;
      case 'Home':n=MIN;break;
      case 'End':n=maxWidth();break;
      case 'Enter':n=DEFAULT;break;
      case 'Escape':{
        const d=active.current;if(!d)return;
        e.preventDefault();e.stopPropagation();stopFrame();active.current=null;apply(d.previous);
        if(dock.current)delete dock.current.dataset.resizing;
        if(e.currentTarget.hasPointerCapture(d.pointer))e.currentTarget.releasePointerCapture(d.pointer);
        return;
      }
      default:return;
    }
    e.preventDefault();e.stopPropagation();commit(e.key==='Enter'?DEFAULT:clamp(n));
  }
  return <div id="saved-library-dock" className="workspace-library-dock" ref={dock}>
    <div ref={handle} className="workspace-library-resizer" role="separator" tabIndex={0}
      aria-label="Resize saved library" aria-controls="saved-library-dock" aria-orientation="vertical"
      aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={DEFAULT}
      title="Drag to resize · Double-click to reset · Arrow keys to adjust"
      onPointerDown={begin} onPointerMove={move} onPointerUp={finishUp}
      onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}
      onKeyDown={keyboard} onDoubleClick={()=>commit(DEFAULT)}/>
    {children}
  </div>;
  function finishUp(e:PointerEvent<HTMLDivElement>){finish(e);}
}
