import { parseTrackerSession, sameTrackerSession, type TrackerCollection, type TrackerSession } from './trackerSessions';

// Per-tab emergency checkpoint, not the authoritative database. Store only
// dirty records and their original optimistic-concurrency baselines.
const KEY='decarboxulator-v4:tracker-recovery';
const LIMIT=4*1024*1024;
type Change={id:string;before:TrackerSession|null;after:TrackerSession|null};
export type TrackerRecoveryJournal={version:1;activeId:string;changes:Change[]};
let memory:TrackerRecoveryJournal|null=null;
export function createTrackerRecoveryJournal(base:TrackerCollection|null,local:TrackerCollection):TrackerRecoveryJournal|null{
 const prior=new Map(base?.sessions.map(s=>[s.id,s])??[]);
 const next=new Map(local.sessions.map(s=>[s.id,s]));
 const changes:Change[]=[];
 for(const [id,after] of next){
  const before=prior.get(id)??null;
  if(before!==after&&!sameTrackerSession(before,after))changes.push({id,before,after});
 }
 for(const [id,before] of prior)if(!next.has(id))changes.push({id,before,after:null});
 return changes.length?{version:1,activeId:local.activeId,changes}:null;
}
export function decodeTrackerRecoveryJournal(raw:string):TrackerRecoveryJournal|null{
 if(raw.length>LIMIT)return null;
 try{
  const r=JSON.parse(raw);
  if(r?.version!==1||typeof r.activeId!=='string'||!Array.isArray(r.changes)||!r.changes.length||r.changes.length>25565)return null;
  const seen=new Set<string>(),changes:Change[]=[];
  for(const c of r.changes){
   if(!c||typeof c.id!=='string'||seen.has(c.id))return null;
   const before=c.before===null?null:parseTrackerSession(c.before),after=c.after===null?null:parseTrackerSession(c.after);
   if((c.before!==null&&!before)||(c.after!==null&&!after)||(!before&&!after)||(before&&before.id!==c.id)||(after&&after.id!==c.id))return null;
   changes.push({id:c.id,before,after});seen.add(c.id);
  }
  return {version:1,activeId:r.activeId,changes};
 }catch{return null;}
}
/** If a queued write committed before reload, its checkpoint is obsolete.
 * Otherwise reconstruct the old baseline, never relabel a conflicting remote
 * record as the base for an unsaved local change. */
export function restoreTrackerRecovery(stored:TrackerCollection,journal:TrackerRecoveryJournal){
 const base=new Map(stored.sessions.map(s=>[s.id,s])),local=new Map(base);
 let dirty=false;
 for(const change of journal.changes){
  if(sameTrackerSession(base.get(change.id),change.after))continue;
  dirty=true;
  if(change.before)base.set(change.id,change.before);else base.delete(change.id);
  if(change.after)local.set(change.id,change.after);else local.delete(change.id);
 }
 if(!dirty)return null;
 const activeId=local.has(journal.activeId)?journal.activeId:local.has(stored.activeId)?stored.activeId:local.keys().next().value??'';
 return {base:{activeId:stored.activeId,sessions:[...base.values()]},local:{activeId,sessions:[...local.values()]}};
}
export function checkpointTrackerRecovery(base:TrackerCollection|null,local:TrackerCollection){
 memory=createTrackerRecoveryJournal(base,local);
 try{
  if(!memory){sessionStorage.removeItem(KEY);return;}
  const raw=JSON.stringify(memory);
  if(raw.length<=LIMIT)sessionStorage.setItem(KEY,raw);
  else sessionStorage.removeItem(KEY);
 }catch{/* In-memory checkpoint still protects route changes. */}
}
export function readTrackerRecovery(){
 if(memory)return memory;
 try{const raw=sessionStorage.getItem(KEY);return raw?decodeTrackerRecoveryJournal(raw):null;}catch{return null;}
}
export function clearTrackerRecovery(){
 memory=null;
 try{sessionStorage.removeItem(KEY);}catch{/* unavailable */}
}
