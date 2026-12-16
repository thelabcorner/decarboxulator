import {beforeEach,describe,expect,it,vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {openRecordDatabase} from '../src/lib/recordLibrary';
import {initializeTrackerCollection,newTrackerSession,parseTrackerSession,readTrackerCollection,recoverTrackerCollection,sameTrackerSession,TrackerConflictError,writeTrackerDelta} from '../src/lib/trackerSessions';
const t=1790000000000;
beforeEach(()=>{vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('window',undefined);});
describe('tracker optimistic concurrency and recovery',()=>{
 it('accepts legacy records with missing optional fields and reordered properties',async()=>{
  const db=await openRecordDatabase();
  const initial=newTrackerSession(t);
  const {measurementNote,measurementTempC,startWeight,cannabinoid,...legacyFields}=initial.fields;
  void [measurementNote,measurementTempC,startWeight,cannabinoid];
  const raw={...initial,fields:legacyFields,readings:[{timestamp:t+5,weightG:10}]};
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('sessions','readwrite');tx.objectStore('sessions').put(raw);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
  const base=await readTrackerCollection(db);
  expect(JSON.stringify(raw)).not.toBe(JSON.stringify(base.sessions[0]));
  expect(sameTrackerSession(raw,base.sessions[0])).toBe(true);
  const edited={...base.sessions[0],notes:'Edited old run',updatedAt:t+6};
  await writeTrackerDelta(db,[edited],[],edited.id,new Map([[edited.id,base.sessions[0]]]));
  expect((await readTrackerCollection(db)).sessions[0]).toEqual(edited);
  db.close();
 });
 it('does not mistake equal timestamps for equal content',()=>{
  const s=newTrackerSession(t);
  expect(sameTrackerSession(s,{...s,notes:'different'})).toBe(false);
  expect(sameTrackerSession(s,{...s,fields:{...s.fields,current:'20'}})).toBe(false);
  expect(sameTrackerSession(s,{...s,readings:[{weightG:9,timestamp:t+1}]})).toBe(false);
  expect(sameTrackerSession(s,{...s,fields:{...s.fields,unit:'invalid'}})).toBe(false);
  expect(sameTrackerSession(s,parseTrackerSession(s))).toBe(true);
 });
 it('preserves both versions after a real conflict and saves uncontested edits',async()=>{
  const db=await openRecordDatabase(),other=await openRecordDatabase();
  const initial=await initializeTrackerCollection(db,null),a=initial.sessions[0],b=newTrackerSession(a.createdAt+1);
  await writeTrackerDelta(db,[b],[],a.id,new Map());
  const base=await readTrackerCollection(db);
  const remote={...a,notes:'remote',updatedAt:a.updatedAt+1,readings:[{weightG:7,timestamp:a.createdAt+2}]};
  const local={...a,notes:'local',updatedAt:a.updatedAt+1,readings:[{weightG:8,timestamp:a.createdAt+3}]};
  const bEdit={...b,notes:'independent',updatedAt:b.updatedAt+2};
  await writeTrackerDelta(other,[remote],[],a.id,new Map([[a.id,a]]));
  await expect(writeTrackerDelta(db,[local,bEdit],[],a.id,new Map(base.sessions.map(s=>[s.id,s])))).rejects.toBeInstanceOf(TrackerConflictError);
  expect((await readTrackerCollection(db)).sessions.find(s=>s.id===b.id)).toEqual(b);
  const recovered=await recoverTrackerCollection(db,base,{activeId:a.id,sessions:[local,bEdit]});
  expect(recovered.sessions).toHaveLength(3);
  expect(recovered.sessions.find(s=>s.id===a.id)).toEqual(remote);
  expect(recovered.sessions.find(s=>s.id===b.id)).toEqual(bEdit);
  expect(recovered.sessions.find(s=>s.id===recovered.activeId)).toMatchObject({title:'Recovered: '+local.title,notes:'local',readings:local.readings});
  expect(await readTrackerCollection(db)).toEqual(recovered);
  db.close();other.close();
 });
 it('never resurrects a remotely deleted run under its original ID or repeats a stale delete',async()=>{
  const db=await openRecordDatabase();
  const initial=await initializeTrackerCollection(db,null),a=initial.sessions[0],b=newTrackerSession(a.createdAt+1);
  await writeTrackerDelta(db,[b],[],a.id,new Map());
  const base=await readTrackerCollection(db);
  await writeTrackerDelta(db,[],[a.id],b.id,new Map([[a.id,a]]));
  const recovered=await recoverTrackerCollection(db,base,{activeId:a.id,sessions:[{...a,notes:'local edit'}]});
  expect(recovered.sessions.some(s=>s.id===a.id)).toBe(false);
  expect(recovered.sessions.some(s=>s.id===b.id)).toBe(true);
  expect(recovered.sessions.find(s=>s.id===recovered.activeId)?.notes).toBe('local edit');
  db.close();
 });
 it('reconnects without replacing an existing run even without a baseline',async()=>{
  const db=await openRecordDatabase(),base=await initializeTrackerCollection(db,null),a=base.sessions[0];
  const recovered=await recoverTrackerCollection(db,null,{activeId:a.id,sessions:[{...a,notes:'offline draft'}]});
  expect(recovered.sessions).toHaveLength(2);
  expect(recovered.sessions.find(s=>s.id===a.id)).toEqual(a);
  expect(recovered.sessions.find(s=>s.id===recovered.activeId)?.notes).toBe('offline draft');
  db.close();
 });
});
import {createTrackerRecoveryJournal,decodeTrackerRecoveryJournal,restoreTrackerRecovery} from '../src/lib/trackerRecoveryJournal';

describe('emergency checkpoint',()=>{
 it('retains only dirty records and preserves the pre-conflict baseline across reload',()=>{
  const a=newTrackerSession(t),b=newTrackerSession(t+1);
  const local={...a,notes:'unsaved'};
  const remote={...a,notes:'remote'};
  const base={activeId:a.id,sessions:[a,b]};
  const journal=createTrackerRecoveryJournal(base,{activeId:a.id,sessions:[local,b]})!;
  expect(journal.changes).toHaveLength(1);
  const decoded=decodeTrackerRecoveryJournal(JSON.stringify(journal))!;
  const recovered=restoreTrackerRecovery({activeId:a.id,sessions:[remote,b]},decoded)!;
  expect(recovered.base.sessions.find(s=>s.id===a.id)).toEqual(a);
  expect(recovered.local.sessions.find(s=>s.id===a.id)).toEqual(local);
  expect(recovered.local.sessions.find(s=>s.id===b.id)).toEqual(b);
  expect(restoreTrackerRecovery({activeId:a.id,sessions:[local,b]},decoded)).toBeNull();
 });
 it('preserves pending deletions without adopting a remote revision as their baseline',()=>{
  const a=newTrackerSession(t),b=newTrackerSession(t+1),remote={...a,notes:'newer'};
  const journal=createTrackerRecoveryJournal({activeId:a.id,sessions:[a,b]},{activeId:b.id,sessions:[b]})!;
  const restored=restoreTrackerRecovery({activeId:a.id,sessions:[remote,b]},journal)!;
  expect(restored.base.sessions.find(s=>s.id===a.id)).toEqual(a);
  expect(restored.local.sessions.map(s=>s.id)).toEqual([b.id]);
  expect(decodeTrackerRecoveryJournal(JSON.stringify({...journal,changes:[{id:a.id,before:null,after:null}]}))).toBeNull();
 });
});
