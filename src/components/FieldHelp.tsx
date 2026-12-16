import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp } from 'lucide-react';
import './FieldHelp.css';

/** Small, non-modal contextual help. The portal avoids clipped dashboard cards. */
export function FieldHelp({label,children}:{label:string;children:string}){
 const id=useId(), trigger=useRef<HTMLButtonElement>(null), bubble=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false), [pinned,setPinned]=useState(false);
 const [position,setPosition]=useState({left:0,top:0,ready:false});
 const closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function cancelClose(){if(closeTimer.current){clearTimeout(closeTimer.current);closeTimer.current=null;}}
 function show(){cancelClose();setOpen(true);}
 function hide(){cancelClose();setPinned(false);setOpen(false);}
 function leave(){cancelClose();if(!pinned)closeTimer.current=setTimeout(()=>setOpen(false),160);}
 useEffect(()=>()=>{if(closeTimer.current)clearTimeout(closeTimer.current);},[]);
 useEffect(()=>{
  if(!open)return;
  const place=()=>{
   const a=trigger.current?.getBoundingClientRect(),b=bubble.current?.getBoundingClientRect();
   if(!a||!b)return;
   if(a.bottom<0||a.top>innerHeight){setOpen(false);setPinned(false);return;}
   const left=Math.max(8,Math.min(a.left+a.width/2-b.width/2,innerWidth-b.width-8));
   const below=a.bottom+8,above=a.top-b.height-8;
   const top=Math.max(8,Math.min(below+b.height<=innerHeight-8?below:above,innerHeight-b.height-8));
   setPosition({left,top,ready:true});
  };
  place();
  const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!bubble.current?.contains(e.target as Node)){setOpen(false);setPinned(false);}};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);setPinned(false);}};
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',key);
  window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};
 },[open,children]);
 return <span className="field-help">
  <button ref={trigger} type="button" className="field-help-trigger" aria-label={'Help: '+label}
   aria-expanded={open} aria-describedby={open?id:undefined}
   onPointerEnter={e=>{if(e.pointerType==='mouse')show();}}
   onPointerLeave={leave} onFocus={show} onBlur={leave}
   onClick={()=>{if(pinned)hide();else{show();setPinned(true);}}}>
   <CircleHelp size={14} strokeWidth={1.75} aria-hidden="true"/>
  </button>
  {open&&typeof document!=='undefined'&&createPortal(
   <div ref={bubble} id={id} role="tooltip" className="field-help-popover" style={{left:position.left,top:position.top,visibility:position.ready?'visible':'hidden'}}
    onPointerEnter={cancelClose} onPointerLeave={leave}>
    <strong>{label}</strong><p>{children}</p>
   </div>,document.body)}
 </span>;
}
