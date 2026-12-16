import { SCIENCE_CATEGORIES, type ScienceQuestion } from './scienceFaq';

/** Normalize compatibility characters (CO₂ → CO2), accents and case.
 * Keep original offsets so highlights never alter the displayed scientific text.
 */
function folded(value:string){
 let text='';
 const starts:number[]=[],ends:number[]=[];
 let offset=0;
 for(const ch of value){
  const next=offset+ch.length;
  const part=ch.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  for(let i=0;i<part.length;i++){starts.push(offset);ends.push(next);}
  text+=part;offset=next;
 }
 return {text,starts,ends};
}
const normalize=(value:string)=>folded(value).text;
export function scienceSearchTerms(query:string){
 return [...new Set(normalize(query).trim().split(/\s+/u).filter(Boolean))];
}
export function scienceMatchRanges(value:string,terms:readonly string[]):[number,number][]{
 if(!terms.length)return [];
 const {text,starts,ends}=folded(value),ranges:[number,number][]=[];
 for(const term of terms){
  if(!term)continue;
  let cursor=0;
  while(cursor<text.length){
   const index=text.indexOf(term,cursor);
   if(index<0)break;
   ranges.push([starts[index],ends[index+term.length-1]]);
   cursor=index+term.length;
  }
 }
 ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
 const merged:[number,number][]=[];
 for(const range of ranges){
  const last=merged[merged.length-1];
  if(last&&range[0]<=last[1])last[1]=Math.max(last[1],range[1]);
  else merged.push(range);
 }
 return merged;
}
export function searchScienceQuestions(entries:readonly ScienceQuestion[],query:string){
 const terms=scienceSearchTerms(query),phrase=terms.join(' ');
 return entries.map((entry,index)=>{
  const title=normalize(entry.question),answer=normalize(entry.answer),category=normalize(SCIENCE_CATEGORIES[entry.category]);
  const match=terms.every(term=>title.includes(term)||answer.includes(term)||category.includes(term));
  const score=terms.length? (title.includes(phrase)?100:0)+(answer.includes(phrase)?10:0)+terms.reduce((sum,term)=>sum+(title.includes(term)?8:0)+(answer.includes(term)?2:0)+(category.includes(term)?1:0),0):0;
  return {entry,index,match,score};
 }).filter(item=>item.match).sort((a,b)=>b.score-a.score||a.index-b.index);
}
