import { useCallback, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpenText, Check, Info, X, Activity, LayoutDashboard, ListChecks, ChartNoAxesCombined, ChevronDown } from 'lucide-react';
import { ScrollView } from './ScrollView';
import { cannabinoidChemistry } from '../lib/cannabinoids';
import './TrackerTutorial.css';

export type TutorialLesson = {
 title:string; heading:string; description:string; tab:'Dashboard'|'Readings'|'Analysis';
 previewTitle:string; previewRows:readonly (readonly [string,string])[];
 highlight:number; callout:string;
 steps:readonly string[];
 topics:readonly (readonly [string,string])[];
 visual?:'mass'|'bubbles'|'pressure'|'history';
 check?:{question:string;options:readonly string[];correct:number;explanation:string};
};
type Props={id:string;title:string;subtitle:string;lessons:readonly TutorialLesson[]};
const tabs=[['Dashboard',LayoutDashboard],['Readings',ListChecks],['Analysis',ChartNoAxesCombined]] as const;

function ConceptVisual({kind}:{kind:NonNullable<TutorialLesson['visual']>}){
 const chemistry=cannabinoidChemistry('THCa');
 if(kind==='mass')return <div className="tutorial-concept">
  <div className="tutorial-concept-label">WHY THE MATH WORKS</div>
  <div className="tutorial-mass-equation"><strong>1.000</strong><span>=</span><strong>{chemistry.ratio.toFixed(3)}</strong><span>+</span><strong className="tutorial-gas">{chemistry.co2Ratio.toFixed(3)}</strong></div>
  <div className="tutorial-mass-bar" aria-hidden="true"><span style={{flex:chemistry.ratio}}/><span style={{flex:chemistry.co2Ratio}}/></div>
  <div className="tutorial-concept-key"><span><i/>Neutral product</span><span><i/>Carbon dioxide (CO2)</span></div>
  <div className="tutorial-fraction-examples" aria-label="Illustrative theoretical carbon dioxide mass fractions">
   {[0,.5,1].map(f=><div key={f}><span>{f*100}% model reference</span><strong>{(chemistry.co2Ratio*f).toFixed(4)}</strong><small>CO2 mass fraction</small><div className="tutorial-mini-rail"><i style={{width:f*100+'%'}}/></div></div>)}
  </div>
  <p className="tutorial-concept-caption">The halfway reference is half of the theoretical gas fraction, not half of the neutral-product fraction. These are idealized THCa mass fractions, not measured conversion or an operating endpoint.</p>
 </div>;
 if(kind==='bubbles')return <div className="tutorial-concept tutorial-concept-split">
  <div><svg viewBox="0 0 120 68" aria-hidden="true"><path d="M24 12v43q0 6 6 6h60q6 0 6-6V12" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M24 39h72v16q0 6-6 6H30q-6 0-6-6Z" fill="currentColor" opacity=".12"/>{[[40,32,4],[61,22,6],[81,32,3],[53,48,3],[72,44,4]].map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r} fill="none" stroke="currentColor" opacity=".65"/>)}</svg><b>Watching bubbles</b><small>Appearance, not a measurement</small></div>
  <div><svg viewBox="0 0 120 68" aria-hidden="true"><rect x="24" y="13" width="72" height="44" rx="6" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M34 44h52M34 38h52M34 32h52" stroke="currentColor" opacity=".24"/><path d="m34 44 16-6 13-13 15 5 8-10" fill="none" stroke="var(--accent-ink)" strokeWidth="2.5"/></svg><b>Reading measurements</b><small>Numbers with model assumptions</small></div>
 </div>;
 if(kind==='pressure')return <div className="tutorial-concept tutorial-concept-split">
  <div><svg viewBox="0 0 120 68" aria-hidden="true"><rect x="32" y="9" width="56" height="50" rx="8" fill="none" stroke="currentColor" strokeWidth="2"/>{[[45,22],[74,21],[57,35],[76,45],[45,49]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="3" fill="currentColor"/>)}</svg><b>Pressure</b><small>How strongly gas pushes</small></div>
  <div><svg viewBox="0 0 120 68" aria-hidden="true"><rect x="32" y="9" width="56" height="50" rx="8" fill="none" stroke="currentColor" strokeWidth="2"/>{[[45,22],[74,21],[57,35],[76,45],[45,49]].map(([x,y])=><g key={x+'-'+y}><circle cx={x} cy={y} r="3" fill="currentColor"/><path d={'M'+(x+4)+' '+y+'h6'} stroke="var(--accent-ink)"/></g>)}</svg><b>Temperature matters</b><small>Same gas can push harder when warmer</small></div>
 </div>;
 return <div className="tutorial-concept"><div className="tutorial-concept-label">ILLUSTRATIVE MODEL SCALE</div><div className="tutorial-history-rail"><span/><span/><span/></div><div className="tutorial-concept-key"><span>Start</span><span>Intermediate</span><span>Reference</span></div><p className="tutorial-concept-caption">A model reference is not a measured chemical endpoint.</p></div>;
}

function InterfacePreview({lesson}:{lesson:TutorialLesson}){
 return <figure className="tutorial-preview">
  <div className="tutorial-preview-window">
   <div className="tutorial-preview-top"><Activity size={15}/><b>Where to look</b><span>Illustration</span></div>
   <div className="tutorial-preview-tabs" aria-label="Example workspace tabs">{tabs.map(([label,Icon])=><span key={label} data-active={lesson.tab===label}><Icon size={12}/>{label}</span>)}</div>
   <div className="tutorial-preview-panel">
    <div className="tutorial-preview-title">{lesson.previewTitle}</div>
    {lesson.previewRows.map(([label,value],index)=><div className="tutorial-preview-row" data-highlight={index===lesson.highlight} key={label}>
     <span>{label}</span><strong>{value}</strong>{index===lesson.highlight&&<span className="tutorial-focus-mark" aria-label="Highlighted field"/>}
    </div>)}
   </div>
  </div>
  <figcaption><Info size={15}/>{lesson.callout}</figcaption>
 </figure>;
}

export function TrackerTutorial({id,title,subtitle,lessons}:Props){
 const uid=useId(), dialog=useRef<HTMLDialogElement>(null), opener=useRef<HTMLButtonElement>(null);
 const heading=useRef<HTMLHeadingElement>(null), body=useRef<HTMLDivElement|null>(null), nav=useRef<HTMLDivElement|null>(null);
 const setBody=useCallback((node:HTMLDivElement|null)=>{body.current=node;},[]);
 const setNav=useCallback((node:HTMLDivElement|null)=>{nav.current=node;},[]);
 const [step,setStep]=useState(0),[seen,setSeen]=useState<readonly number[]>([0]);
 const [answers,setAnswers]=useState<Record<number,number>>({});
 const lesson=lessons[step],complete=step===lessons.length-1;
 function go(index:number){
  if(index<0||index>=lessons.length)return;
  setStep(index);setSeen(previous=>previous.includes(index)?previous:[...previous,index]);
  requestAnimationFrame(()=>{body.current?.scrollTo({top:0});heading.current?.focus({preventScroll:true});const v=nav.current,b=v?.querySelector('[aria-current=step]');if(v&&b){const a=v.getBoundingClientRect(),r=b.getBoundingClientRect();if(r.top<a.top)v.scrollTop+=r.top-a.top;else if(r.bottom>a.bottom)v.scrollTop+=r.bottom-a.bottom;}});
 }
 function open(){dialog.current?.showModal();requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));}
 function close(){dialog.current?.close();}
 return <section id={id} className="tracker-tutorial-launch" aria-label={title}>
  <div className="tutorial-launch-icon"><BookOpenText size={21} strokeWidth={1.65}/></div>
  <div className="tutorial-launch-copy"><h2>{title}</h2><p>{subtitle}</p></div>
  <span className="tutorial-launch-count">{lessons.length} steps</span>
  <button ref={opener} className="tutorial-launch-button" type="button" onClick={open}>{seen.length>1?'Continue tutorial':'Start tutorial'}<ArrowRight size={15}/></button>
  <dialog ref={dialog} className="tracker-tutorial-dialog" aria-labelledby={uid+'-title'} onClose={()=>opener.current?.focus({preventScroll:true})}
   onClick={event=>{if(event.target===event.currentTarget)close();}}>
   <div className="tutorial-shell">
    <header className="tutorial-header">
     <div className="tutorial-header-icon"><BookOpenText size={19}/></div>
     <div><h2 id={uid+'-title'}>{title}</h2><span>Standard operating procedure (SOP) · app walkthrough</span></div>
     <button type="button" className="tutorial-close" aria-label="Close tutorial" onClick={close}><X size={19}/></button>
    </header>
    <div className="tutorial-layout">
     <ScrollView as="nav" className="tutorial-nav" aria-label="Tutorial lessons" viewportLabel="Lesson list" viewportTabIndex={-1} viewportRef={setNav}>
      <div className="tutorial-nav-label">Walkthrough <span>{seen.length}/{lessons.length}</span></div>
      {lessons.map((item,index)=><button type="button" key={item.title} aria-current={index===step?'step':undefined} onClick={()=>go(index)}>
       <span className="tutorial-nav-number">{seen.includes(index)&&index!==step?<Check size={13}/>:index+1}</span><span>{item.title}</span>
      </button>)}
     </ScrollView>
     <ScrollView className="tutorial-body" viewportLabel="Lesson content" viewportRef={setBody}>
      <div className="tutorial-lesson-meta"><span>STEP {String(step+1).padStart(2,'0')} / {String(lessons.length).padStart(2,'0')}</span><span>{lesson.tab}</span></div>
      <h3 ref={heading} tabIndex={-1}>{lesson.heading}</h3>
      <p className="tutorial-description">{lesson.description}</p>
      {lesson.visual&&<ConceptVisual kind={lesson.visual}/>}
      <div className="tutorial-workspace">
       <div className="tutorial-instructions"><h4>In the app</h4><ol>{lesson.steps.map((instruction,index)=><li key={instruction}><span aria-hidden="true">{index+1}</span><p>{instruction}</p></li>)}</ol></div>
       <InterfacePreview lesson={lesson}/>
      </div>
      {lesson.check&&<fieldset className="tutorial-check"><legend>Quick check</legend><p>{lesson.check.question}</p>
       <div>{lesson.check.options.map((option,index)=><button type="button" key={option} aria-pressed={answers[step]===index} data-correct={answers[step]===index?index===lesson.check!.correct:undefined}
        onClick={()=>setAnswers(previous=>({...previous,[step]:index}))}>{option}</button>)}</div>
       {answers[step]!==undefined&&<p className="tutorial-feedback" role="status"><strong>{answers[step]===lesson.check.correct?'Correct.':'Not quite.'}</strong> {lesson.check.explanation}</p>}
      </fieldset>}
      <details key={step} className="tutorial-topics"><summary>Technical reference <ChevronDown size={14}/></summary><dl>{lesson.topics.map(([name,description])=><div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl></details>
     </ScrollView>
    </div>
    <footer className="tutorial-footer">
     <button type="button" className="tutorial-back" disabled={step===0} onClick={()=>go(step-1)}><ArrowLeft size={16}/> Back</button>
     <div className="tutorial-progress" aria-label={`Step ${step+1} of ${lessons.length}`}><div>{lessons.map((item,index)=><span key={item.title} data-active={index<=step}/>)}</div><span>{step+1} / {lessons.length}</span></div>
     <button type="button" className="tutorial-next" onClick={()=>complete?close():go(step+1)}>{complete?'Finish':'Next lesson'}{complete?<Check size={16}/>:<ArrowRight size={16}/>}</button>
    </footer>
   </div>
  </dialog>
 </section>;
}
