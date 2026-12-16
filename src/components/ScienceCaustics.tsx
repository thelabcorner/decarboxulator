import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

/** Decorative domain-warped caustics with ordered 4x4 Bayer quantization.
 * No scientific data or physical simulation is represented by this animation.
 * One small pixel buffer, no frame-by-frame React state or DOM allocations.
 */
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5] as const;
const PALETTE=[[14,14,16],[32,41,22],[79,110,36],[193,236,115],[170,255,0]] as const;
// Light-mode edge uses an actual light palette, not an opaque dark field blended into white.
const EDGE_LIGHT_PALETTE=[[255,255,255],[245,248,239],[222,235,201],[190,215,149],[153,193,93]] as const;
const EDGE_CELL=6;
const EDGE_DOMAIN_STEP=.12;

export function ScienceCaustics({variant='hero'}:{variant?:'hero'|'footer'|'header'|'edge'}){
 const decorative=variant==='header'||variant==='edge';
 const canvas=useRef<HTMLCanvasElement>(null);
 const [paused,setPaused]=useState(false),[reduced,setReduced]=useState(false);
 const time=useRef(0);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const sync=()=>setReduced(media.matches);sync();
  media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync);
 },[]);
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d',{alpha:false});
  if(!el||!ctx)return;
  let width=1,height=1,buffer=ctx.createImageData(1,1),visible=false,raf=0,last=0,drawn=false,elapsed=0;
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const interval=1000/(variant==='edge'?12:variant==='header'?20:24);
  let xs=new Float32Array(1),ys=new Float32Array(1);
  const render=()=>{
   const data=buffer.data,t=time.current,aspect=variant==='edge'?width*EDGE_DOMAIN_STEP:width/height;
    const palette=variant==='edge'&&!document.documentElement.classList.contains('dark')?EDGE_LIGHT_PALETTE:PALETTE;
   for(let y=0,i=0;y<height;y++){
    const py=ys[y],w1=Math.sin(py*6.7+t*.48),w2=Math.cos(py*4.1-t*.37);
    for(let x=0;x<width;x++,i+=4){
     const px=xs[x],u=px+.19*w1+.12*Math.sin(px*4.3+py*3.7-t*.55);
     const v=py+.16*Math.sin(px*5.1-t*.43)+.09*w2;
     const a=Math.sin(u*9.8+v*5.2+t*.52),b=Math.sin(u*5.6-v*11.2-t*.38);
     const c=Math.sin(u*7.3+v*8.8+Math.sin(v*3.5+t*.24)*1.6);
     const ridge=Math.abs(a+b*.76+c*.38);
     const glow=Math.exp(-ridge*ridge*5.6);
     const envelope=.62+.38*Math.cos((px/aspect-.38)*2.4+py*.9);
     const intensity=Math.max(0,Math.min(.999,(glow*.83+.11*(a*.5+.5))*envelope));
const q=intensity*(palette.length-1),floor=Math.floor(q),threshold=(BAYER[(y&3)*4+(x&3)]+.5)/16;
      const color=palette[Math.min(palette.length-1,floor+(q-floor>threshold?1:0))];
     data[i]=color[0];data[i+1]=color[1];data[i+2]=color[2];data[i+3]=255;
    }
   }
   ctx.putImageData(buffer,0,0);drawn=true;el.dataset.rendered='true';
  };
  const resize=()=>{
   const r=(variant==='edge'?el.parentElement??el:el).getBoundingClientRect();
   // Fixed square CSS pixels; clip the partial last column instead of stretching.
   width=variant==='edge'?Math.max(1,Math.ceil(r.width/EDGE_CELL)):Math.max(1,Math.min(variant==='header'?144:220,Math.round(r.width/3)));
   height=variant==='edge'?Math.max(1,Math.ceil(r.height/EDGE_CELL)):Math.max(1,Math.min(variant==='header'?40:112,Math.round(r.height/3)));
   el.width=width;el.height=height;
   if(variant==='edge'){el.style.width=width*EDGE_CELL+'px';el.style.height=height*EDGE_CELL+'px';}
   buffer=ctx.createImageData(width,height);
   xs=Float32Array.from({length:width},(_,x)=>variant==='edge'?(x+.5-width*.5)*EDGE_DOMAIN_STEP:(x+.5-width*.5)/height);
   ys=Float32Array.from({length:height},(_,y)=>variant==='edge'?(y+.5)*EDGE_DOMAIN_STEP:(y+.5)/height);
   render();
  };
  const animate=(now:number)=>{
   raf=0;
   if(!visible||document.hidden||paused||reduced||media.matches||(decorative&&elapsed>=4.6)){last=0;return;}
   if(!last||now-last>=interval){
    const dt=last?Math.min(now-last,150)/1000:0;
    elapsed+=dt;time.current+=dt;last=now;render();
   }
   raf=requestAnimationFrame(animate);
  };
  const update=()=>{
   if(raf){cancelAnimationFrame(raf);raf=0;}last=0;
   if(!drawn)render();
   if(visible&&!document.hidden&&!paused&&!reduced&&!media.matches&&(!decorative||elapsed<4.6))raf=requestAnimationFrame(animate);
  };
  const ro=new ResizeObserver(resize);ro.observe(variant==='edge'?el.parentElement??el:el);resize();
  const io=new IntersectionObserver(entries=>{const next=entries[0]?.isIntersecting??false;if(next&&!visible&&decorative)elapsed=0;visible=next;update();});io.observe(el);
const themeObserver=variant==='edge'?new MutationObserver(render):null;
   themeObserver?.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
   document.addEventListener('visibilitychange',update);update();
   return()=>{if(raf)cancelAnimationFrame(raf);ro.disconnect();io.disconnect();themeObserver?.disconnect();document.removeEventListener('visibilitychange',update);};
 },[paused,reduced,variant,decorative]);
 return <div className={variant==='edge'?'studio-closing-art':variant==='header'?'calculator-heading-art':variant==='footer'?'research-footer-art':'science-caustics'} aria-hidden={decorative?true:undefined}>
  <canvas ref={canvas} aria-hidden="true" width={variant==='edge'?96:variant==='header'?144:160} height={variant==='edge'?4:variant==='header'?28:80}/>
  {!decorative&&!reduced&&<button className={variant==='footer'?'research-footer-motion':'science-art-control'} type="button" onClick={()=>setPaused(v=>!v)} aria-label={variant==='footer'?(paused?'Play research artwork':'Pause research artwork'):(paused?'Play caustic animation':'Pause caustic animation')} title={paused?'Play animation':'Pause animation'}>{paused?<Play size={15}/>:<Pause size={15}/>}</button>}
 </div>;
}
