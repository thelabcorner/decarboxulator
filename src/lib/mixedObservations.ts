/** Descriptive gravimetry only. Neither mass loss nor starting composition
 * identifies individual chemical conversion, recovery, or reaction completion. */
export const MIXED_IDENTITIES=['THCa','CBDa','CBGa','CBCa','CBNa','THC','CBD','CBG','CBC','CBN','THCV','Terpenes','Other'] as const;
export type MixedIdentity=typeof MIXED_IDENTITIES[number];
export type MixedComponent={id:number;identity:MixedIdentity;fraction:string};
export type MixedReading={id:number;at:string;mass:number};
export type MixedSession={id:number;name:string;baseline:string;components:MixedComponent[];readings:MixedReading[]};
export const MIXED_STORAGE='dcxr:mixed-observations:v1';
export function finiteMeasurement(value:string,min=0,max=1e9):number|null{
 if(!value.trim()||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(value.trim()))return null;
 const n=Number(value);return Number.isFinite(n)&&n>=min&&n<=max?n:null;
}
export function compositionSummary(rows:readonly MixedComponent[]){
 const values=rows.map(row=>finiteMeasurement(row.fraction,0,100));
 const unique=new Set(rows.map(row=>row.identity)).size===rows.length;
 const total=values.reduce<number>((sum,n)=>sum+(n??0),0);
 const valid=rows.length>0&&rows.length<=MIXED_IDENTITIES.length&&unique&&values.every(n=>n!==null)&&total<=100+1e-9;
 return {total,unreported:valid?Math.max(0,100-total):null,valid,unique};
}
export function observedChange(baseline:number,current:number){
 if(!Number.isFinite(baseline)||baseline<=0||!Number.isFinite(current)||current<0)return null;
 const difference=current-baseline;
 return {difference,percent:100*(difference/baseline)};
}
export function emptyMixedSession(id=1):MixedSession{return {id,name:'Untitled sample',baseline:'',components:[{id:1,identity:'THCa',fraction:''},{id:2,identity:'CBDa',fraction:''}],readings:[]};}
export function restoreMixedSessions(raw:string|null):MixedSession[]{
 try{
  const value:unknown=JSON.parse(raw??'null');
  if(!Array.isArray(value)||value.length>200)return [];
  const ids=new Set<number>(),valid:MixedSession[]=[];
  for(const s of value){
   if(!s||!Number.isSafeInteger(s.id)||s.id<1||ids.has(s.id)||typeof s.name!=='string'||s.name.length>100||typeof s.baseline!=='string'||!Array.isArray(s.components)||s.components.length<1||s.components.length>MIXED_IDENTITIES.length||!Array.isArray(s.readings)||s.readings.length>5000)continue;
   if(!s.components.every((c:MixedComponent)=>c&&Number.isSafeInteger(c.id)&&c.id>0&&MIXED_IDENTITIES.includes(c.identity)&&typeof c.fraction==='string')||new Set(s.components.map((c:MixedComponent)=>c.id)).size!==s.components.length)continue;
   if(!s.readings.every((r:MixedReading)=>r&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))&&typeof r.mass==='number'&&Number.isFinite(r.mass)&&r.mass>=0&&r.mass<=1e9)||new Set(s.readings.map((r:MixedReading)=>r.id)).size!==s.readings.length)continue;
   if(s.readings.length&&(finiteMeasurement(s.baseline,Number.MIN_VALUE)===null||!compositionSummary(s.components).valid))continue;
   ids.add(s.id);valid.push(s);
  }
  return valid;
 }catch{return [];}
}
export function mixedCsv(s:MixedSession){
 const escape=(v:string|number)=>{const text=String(v);const safe=typeof v==='string'&&/^[=+\-@\t\r]/.test(text)?"'"+text:text;return '"'+safe.replaceAll('"','""')+'"';};
 const base=finiteMeasurement(s.baseline,Number.MIN_VALUE);
 const rows:(string|number)[][]=[['Sample','Recorded at','Baseline (g)','Measured mass (g)','Signed mass change (g)','Mass change (%)'],...s.readings.map(r=>{const change=base===null?null:observedChange(base,r.mass);return [s.name,r.at,base??'',r.mass,change?.difference??'',change?.percent??''];})];
 return rows.map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n';
}
