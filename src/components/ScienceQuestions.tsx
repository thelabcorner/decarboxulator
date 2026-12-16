import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, CircleHelp, Search, X } from 'lucide-react';
import { SCIENCE_FAQ, SCIENCE_CATEGORIES, type ScienceCategory } from '../lib/scienceFaq';
import { scienceMatchRanges, scienceSearchTerms, searchScienceQuestions } from '../lib/scienceSearch';

const categories=[['all','All questions'],...Object.entries(SCIENCE_CATEGORIES)] as Array<[ScienceCategory|'all',string]>;
type Category=ScienceCategory|'all';

function Highlight({value,terms}:{value:string;terms:readonly string[]}){
 const ranges=scienceMatchRanges(value,terms);
 if(!ranges.length)return <>{value}</>;
 const parts:ReactNode[]=[];let cursor=0;
 for(const [start,end] of ranges){
  if(start>cursor)parts.push(value.slice(cursor,start));
  parts.push(<mark className="science-search-mark" key={start}>{value.slice(start,end)}</mark>);
  cursor=end;
 }
 if(cursor<value.length)parts.push(value.slice(cursor));
 return <>{parts}</>;
}

/** Search and browse share the same source on both reference routes.
 * Search expansion is temporary; manually opened browse answers are retained.
 */
export function ScienceQuestions(){
 const [query,setQuery]=useState('');
 const [category,setCategory]=useState<Category>('all');
 const [browseOpen,setBrowseOpen]=useState<ReadonlySet<number>>(()=>new Set());
 const [searchClosed,setSearchClosed]=useState<ReadonlySet<number>>(()=>new Set());
 const input=useRef<HTMLInputElement>(null);
 const terms=useMemo(()=>scienceSearchTerms(query),[query]);
 const searching=terms.length>0;
 const matches=useMemo(()=>searchScienceQuestions(SCIENCE_FAQ,query),[query]);
 const questions=matches.filter(({entry})=>category==='all'||entry.category===category);
 const counts=Object.fromEntries(categories.map(([id])=>[id,id==='all'?matches.length:matches.filter(({entry})=>entry.category===id).length]));
 const isOpen=(index:number)=>searching?!searchClosed.has(index):browseOpen.has(index);
 const allOpen=questions.length>0&&questions.every(({index})=>isOpen(index));
 function changeQuery(value:string){setQuery(value);setSearchClosed(new Set());}
 function changeCategory(value:Category){setCategory(value);setSearchClosed(new Set());}
 function clear(){changeQuery('');input.current?.focus({preventScroll:true});}
 function toggle(index:number){
  const setter=searching?setSearchClosed:setBrowseOpen;
  setter(previous=>{const next=new Set(previous);if(next.has(index))next.delete(index);else next.add(index);return next;});
 }
 function toggleAll(){
  const setter=searching?setSearchClosed:setBrowseOpen;
  setter(previous=>{
   const next=new Set(previous);
   for(const {index} of questions){
    if(searching?allOpen:!allOpen)next.add(index);else next.delete(index);
   }
   return next;
  });
 }
 return <section className="science-section science-faq-panel" id="science-questions" data-searching={searching}>
  <div className="science-section-heading"><span className="science-section-icon"><CircleHelp size={18}/></span><div><h2>Questions &amp; answers</h2><p>Find an explanation by topic or keyword.</p></div><span className="science-tag">{SCIENCE_FAQ.length} questions</span></div>
  <div className="science-faq-controls">
   <div className="science-search" data-active={searching}><Search size={16} aria-hidden="true"/><input ref={input} value={query} onChange={e=>changeQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'&&query){e.preventDefault();e.stopPropagation();clear();}}} type="search" aria-label="Search science questions" placeholder="Search questions and answers…" autoComplete="off" spellCheck={false}/>
    {query&&<button type="button" aria-label="Clear question search" title="Clear search (Esc)" onClick={clear}><X size={15}/></button>}
   </div>
   <div className="science-filters" role="group" aria-label="FAQ category">
    {categories.map(([id,label])=><button type="button" key={id} aria-pressed={category===id} onClick={()=>changeCategory(id)}>{label}<span>{counts[id]}</span></button>)}
   </div>
  </div>
  <div className="science-results-toolbar">
   <div className="science-result-count" role="status">{searching?(category==='all'?questions.length+' match'+(questions.length===1?'':'es'):questions.length+' of '+matches.length+' matches'):questions.length+' question'+(questions.length===1?'':'s')}</div>
   {questions.length>0&&<button type="button" className="science-expand-control" onClick={toggleAll}>{allOpen?<ChevronsDownUp size={14}/>:<ChevronsUpDown size={14}/>} {allOpen?'Collapse all':'Expand all'}</button>}
  </div>
  {questions.length?<div className="science-question-list">{questions.map(({entry:f,index})=><details className="science-question" data-match={searching} key={f.question} open={isOpen(index)}>
   <summary onClick={event=>{event.preventDefault();toggle(index);}}><span className="science-question-number">{String(index+1).padStart(2,'0')}</span><span className="science-question-title"><Highlight value={f.question} terms={terms}/></span><span className="science-question-category"><Highlight value={SCIENCE_CATEGORIES[f.category]} terms={terms}/></span><ChevronDown size={15} aria-hidden="true"/></summary>
   <p><Highlight value={f.answer} terms={terms}/></p>
  </details>)}</div>:<div className="science-empty"><Search size={20} aria-hidden="true"/><strong>No matching questions</strong><button type="button" className="text-button" onClick={()=>{changeCategory('all');clear();}}>Clear filters</button></div>}
 </section>;
}
