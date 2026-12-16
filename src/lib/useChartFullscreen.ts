import {useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';

type Mode='inline'|'native'|'overlay';

export function useChartFullscreen(root:RefObject<HTMLDivElement|null>,trigger:RefObject<HTMLButtonElement|null>,closeTransient:()=>void){
 const [mode,setMode]=useState<Mode>('inline'),[pending,setPending]=useState(false),[placeholder,setPlaceholder]=useState(0);
 const current=useRef<Mode>('inline'),alive=useRef(false),request=useRef(0);
 const expanded=mode!=='inline';
 function update(next:Mode){current.current=next;setMode(next)}
 function hideOverlay(el:HTMLDivElement){
  if(el.hasAttribute('popover')){try{el.hidePopover()}catch{}el.removeAttribute('popover')}
 }
 useEffect(()=>{
  alive.current=true;
  const el=root.current;
  const change=()=>{
   if(document.fullscreenElement===el)update('native');
   else if(current.current==='native')update('inline');
  };
  document.addEventListener('fullscreenchange',change);
  return()=>{alive.current=false;request.current++;document.removeEventListener('fullscreenchange',change);if(el){hideOverlay(el);if(document.fullscreenElement===el)void document.exitFullscreen().catch(()=>{})}};
 },[root]);
 async function toggle(){
  const el=root.current;if(!el||pending)return;
  closeTransient();
  if(current.current==='native'){try{await document.exitFullscreen()}catch{}return}
  if(current.current==='overlay'){hideOverlay(el);update('inline');return}
  setPlaceholder(el.getBoundingClientRect().height);
  const token=++request.current;setPending(true);
  try{
   if(document.fullscreenEnabled&&typeof el.requestFullscreen==='function'){
    try{await el.requestFullscreen();if(alive.current&&request.current===token){update('native');return}if(document.fullscreenElement===el)await document.exitFullscreen();return}catch{}
   }
   if(!alive.current||request.current!==token)return;
   // Manual popover provides a top-layer fallback inside transformed ancestors.
   if(typeof el.showPopover==='function'){
    try{el.setAttribute('popover','manual');el.showPopover()}catch{el.removeAttribute('popover')}
   }
   update('overlay');
  }finally{if(alive.current&&request.current===token)setPending(false)}
 }
 useLayoutEffect(()=>{
  if(!expanded)return;
  const el=root.current;if(!el)return;
  const html=document.documentElement,body=document.body;
  const previous=[html.style.overflow,body.style.overflow] as const;
  const scrollX=window.scrollX,scrollY=window.scrollY;
  html.style.overflow='hidden';body.style.overflow='hidden';
  const inerted:HTMLElement[]=[];
  for(let node:HTMLElement|null=el;node&&node!==body;node=node.parentElement){
   for(const sibling of Array.from(node.parentElement?.children??[])){
    if(sibling!==node&&sibling instanceof HTMLElement&&!sibling.inert){sibling.inert=true;inerted.push(sibling)}
   }
  }
  trigger.current?.focus({preventScroll:true});
  const keys=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&current.current==='overlay'&&!event.defaultPrevented){
    if(el.querySelector('.saturation-picker'))return;
    event.preventDefault();hideOverlay(el);update('inline');return;
   }
   if(event.key!=='Tab')return;
   const items=Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),[tabindex]:not([tabindex="-1"])')).filter(item=>item.getClientRects().length>0&&item.tabIndex>=0);
   const first=items[0],last=items[items.length-1];if(!first||!last)return;
   if(event.shiftKey&&(document.activeElement===first||!el.contains(document.activeElement))){event.preventDefault();last.focus()}
   else if(!event.shiftKey&&(document.activeElement===last||!el.contains(document.activeElement))){event.preventDefault();first.focus()}
  };
  document.addEventListener('keydown',keys);
  return()=>{document.removeEventListener('keydown',keys);for(const item of inerted)item.inert=false;html.style.overflow=previous[0];body.style.overflow=previous[1];window.scrollTo(scrollX,scrollY);trigger.current?.focus({preventScroll:true})};
 },[expanded,root,trigger]);
 return {expanded,mode,pending,placeholder,toggle};
}
