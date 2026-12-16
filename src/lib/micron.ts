/** Continuous particle-size classes. HashAPP's descending boundary convention
 * is preserved, but its integer upperBound=previousSize-1 is replaced by
 * half-open intervals. No composition or material quality is inferred. */
export const MAX_MICRON_BOUNDARIES=24;
export const MAX_MICRON_OBSERVATIONS=200;
export type MicronUnit='um'|'mm';
export type MicronClass={lower:number;upper:number|null;count:number;fraction:number|null;cumulativeBelow:number|null};
export function parseMicronValues(raw:string,limit:number,allowZero:boolean):number[]|null{
 if(raw.length>4800)return null;
 const trimmed=raw.trim();
 if(!trimmed)return [];
 const parts=trimmed.split(/[\s,;]+/);
 if(parts.length>limit)return null;
 const out:number[]=[];
 for(const part of parts){
  if(part.length>20||!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(part))return null;
  const n=Number(part);
  if(!Number.isFinite(n)||n>1e9||n<0||(!allowZero&&n===0)||n>0&&n<1e-9)return null;
  out.push(n);
 }
 return out;
}
export function micronScale(unit:MicronUnit){return unit==='mm'?1000:1;}
export function convertMicronValues(raw:string,from:MicronUnit,to:MicronUnit,limit:number,allowZero:boolean){
 const values=parseMicronValues(raw,limit,allowZero);
 if(!values)return null;
 const result=values.map(n=>Number((n*micronScale(from)/micronScale(to)).toPrecision(14))).join(', ');
 return parseMicronValues(result,limit,allowZero)!==null?result:null;
}
export function empiricalQuantile(sorted:readonly number[],q:number):number|null{
 if(!sorted.length||!Number.isFinite(q)||q<0||q>1)return null;
 const rank=(sorted.length-1)*q,i=Math.floor(rank),f=rank-i;
 return sorted[i]+f*(sorted[Math.min(i+1,sorted.length-1)]-sorted[i]);
}
export function analyzeMicronMeasurements(boundaries:readonly number[],samples:readonly number[]){
 if(boundaries.length>MAX_MICRON_BOUNDARIES||samples.length>MAX_MICRON_OBSERVATIONS||
  boundaries.some(n=>!Number.isFinite(n)||n<=0||n>1e12)||samples.some(n=>!Number.isFinite(n)||n<0||n>1e12))return null;
 const cuts=[...new Set(boundaries)].sort((a,b)=>a-b),sorted=[...samples].sort((a,b)=>a-b);
 const classes:MicronClass[]=[{lower:0,upper:cuts[0]??null,count:0,fraction:null,cumulativeBelow:null}];
 for(let i=0;i<cuts.length;i++)classes.push({lower:cuts[i],upper:cuts[i+1]??null,count:0,fraction:null,cumulativeBelow:null});
 // Ordered observations and boundaries give an O(n+k) partition after sorting.
 let j=0;for(const diameter of sorted){while(j<cuts.length&&diameter>=cuts[j])j++;classes[j].count++;}
 let cumulative=0;
 for(const row of classes){cumulative+=row.count;row.fraction=sorted.length?row.count/sorted.length:null;row.cumulativeBelow=sorted.length?cumulative/sorted.length:null;}
 const n=sorted.length;
 // Welford recurrence avoids cancellation when observations are close.
 let mean=0,m2=0,k=0;
 for(const x of sorted){k++;const delta=x-mean;mean+=delta/k;m2+=delta*(x-mean);}
 const sd=n>1?Math.sqrt(Math.max(0,m2/(n-1))):null;
 return {classes:classes.reverse(),boundaries:cuts,duplicates:boundaries.length-cuts.length,sorted,n,
  min:n?sorted[0]:null,max:n?sorted[n-1]:null,mean:n?mean:null,sd,
  d10:empiricalQuantile(sorted,.1),d50:empiricalQuantile(sorted,.5),d90:empiricalQuantile(sorted,.9)};
}
export type MicronAnalysis=NonNullable<ReturnType<typeof analyzeMicronMeasurements>>;
export function micronInterval(row:Pick<MicronClass,'lower'|'upper'>,format:(x:number)=>string){
 return row.upper===null?(row.lower===0?'All sizes':'≥ '+format(row.lower)):(row.lower===0?'< '+format(row.upper):format(row.lower)+' – < '+format(row.upper));
}

/** Nominal aperture ranges and independently recorded fraction inventories.
 * A range describes a label, not a measured particle-size distribution. */
export type SizeRange={lower:number;upper:number|null};
export const APERTURE_PALETTE=[
 {size:220,color:'#166cd2'},{size:190,color:'#56b360'},{size:160,color:'#ba2f1e'},
 {size:120,color:'#ff9800'},{size:90,color:'#73737d'},{size:73,color:'#ffcb14'},
 {size:45,color:'#ced8dd'},{size:25,color:'#673ab7'},
] as const;
export const MAX_FRACTIONS=24;
export function apertureColor(size:number){return APERTURE_PALETTE.find(b=>b.size===size)?.color??'#a1a1aa';}
export function validRange(r:SizeRange){
 return Number.isFinite(r.lower)&&r.lower>=0&&r.lower<=1e6&&
  (r.upper===null||Number.isFinite(r.upper)&&r.upper>r.lower&&r.upper<=1e6);
}
export function parseApertures(raw:string){
 const values=parseMicronValues(raw,MAX_MICRON_BOUNDARIES,false);
 if(!values||values.some(x=>x<.001||x>1e6))return null;
 return [...new Set(values)].sort((a,b)=>b-a);
}
export function nominalStack(sizes:readonly number[]){
 if(sizes.length>MAX_MICRON_BOUNDARIES||sizes.some(x=>!Number.isFinite(x)||x<.001||x>1e6))return null;
 const sorted=[...new Set(sizes)].sort((a,b)=>b-a);
 return {ranges:sorted.map((lower,i):SizeRange=>({lower,upper:i===0?null:sorted[i-1]})),
  passThrough:{lower:0,upper:sorted.at(-1)??null} as SizeRange};
}
export function intersectRanges(a:SizeRange,b:SizeRange):SizeRange|null{
 const lower=Math.max(a.lower,b.lower),upper=Math.min(a.upper??Infinity,b.upper??Infinity);
 return upper>lower?{lower,upper:Number.isFinite(upper)?upper:null}:null;
}
export function unionRanges(ranges:readonly SizeRange[]):SizeRange[]{
 const sorted=[...ranges].sort((a,b)=>a.lower-b.lower),out:SizeRange[]=[];
 for(const r of sorted){
  if(!validRange(r))throw new RangeError('Invalid size interval');
  const last=out.at(-1);
  if(last&&(last.upper===null||r.lower<=last.upper)){
   last.upper=last.upper===null||r.upper===null?null:Math.max(last.upper,r.upper);
  }else out.push({lower:r.lower,upper:r.upper});
 }
 return out.reverse();
}
export const referenceBands=nominalStack(APERTURE_PALETTE.map(b=>b.size))!.ranges;
export type RecordedFraction=SizeRange & {id:string;massG:number|null;included:boolean};
export function parseFractionMass(raw:string):number|null{
 if(!raw.trim()||raw.length>24||!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()))return null;
 const n=Number(raw);
 return Number.isFinite(n)&&n>=0&&n<=1e9&&(n===0||n>=1e-9)?n:null;
}
export function parseRecordedFractions(raw:string):RecordedFraction[]|null{
 if(raw.length>4000)return null;
 try{
  const value:unknown=JSON.parse(raw);
  if(!Array.isArray(value)||value.length>MAX_FRACTIONS)return null;
  const seen=new Set<string>(),rows:RecordedFraction[]=[];
  for(const r of value){
   if(!r||typeof r!=='object'||Array.isArray(r)||typeof r.id!=='string'||!/^[a-zA-Z0-9_-]{1,24}$/.test(r.id)||seen.has(r.id)||
    typeof r.lower!=='number'||!(r.upper===null||typeof r.upper==='number')||!validRange(r)||
    !(r.massG===null||typeof r.massG==='number'&&Number.isFinite(r.massG)&&r.massG>=0&&r.massG<=1e9&&(r.massG===0||r.massG>=1e-9))||
    typeof r.included!=='boolean')return null;
   seen.add(r.id);rows.push({id:r.id,lower:r.lower,upper:r.upper,massG:r.massG,included:r.included});
  }
  return rows;
 }catch{return null;}
}
export function summarizeFractions(rows:readonly RecordedFraction[]){
 const selected=rows.filter(r=>r.included);
 const total=rows.reduce((a,r)=>a+(r.massG??0),0);
 const selectedMass=selected.reduce((a,r)=>a+(r.massG??0),0);
 const unweighed=rows.filter(r=>r.massG===null).length,selectedUnweighed=selected.filter(r=>r.massG===null).length;
 const represented=selected.filter(r=>r.massG!==0);
 const intervals=unionRanges(represented);
 const overlaps:{a:string;b:string;range:SizeRange}[]=[];
 for(let i=0;i<represented.length;i++)for(let j=i+1;j<represented.length;j++){
  const range=intersectRanges(represented[i],represented[j]);
  if(range)overlaps.push({a:represented[i].id,b:represented[j].id,range});
 }
 return {total,selectedMass,unweighed,selectedUnweighed,selectedCount:selected.length,intervals,overlaps,
  shares:rows.map(r=>({id:r.id,share:r.massG===null||total===0?null:r.massG/total}))};
}

/** Match only identical nominal intervals. Configuration changes must never
 * silently reinterpret an existing independently recorded mass. */
export function rangeKey(r:SizeRange){return r.lower+':'+(r.upper===null?'open':r.upper);}
export function groupRecordedFractions(ranges:readonly SizeRange[],rows:readonly RecordedFraction[]){
 const groups=new Map(ranges.map(r=>[rangeKey(r),[] as RecordedFraction[]]));
 const detached:RecordedFraction[]=[];
 for(const row of rows){
  const group=groups.get(rangeKey(row));
  if(group)group.push(row);else detached.push(row);
 }
 return {groups,detached};
}
