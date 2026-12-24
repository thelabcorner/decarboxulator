import { useCallback, useEffect, useRef, useState } from 'react';
import {
  canCreateTrackerSession, initializeTrackerCollection, newTrackerSession, LEGACY_TRACKER_KEY,
  openTrackerDatabase, readTrackerCollection, writeTrackerDelta, sameTrackerSession, TrackerConflictError, recoverTrackerCollection,
  type TrackerCollection, type TrackerFields, type TrackerSession, type TrackerStatus,
} from './trackerSessions';
import type { TrackerReading } from './workspacePayload';
import { decodeTrackerBackup, mergeTrackerBackup } from './trackerBackup';
import { readLibraryCounts } from './recordLibrary';
import { checkpointTrackerRecovery, clearTrackerRecovery, readTrackerRecovery, restoreTrackerRecovery } from './trackerRecoveryJournal';
import type { TrackerHandoffPayload } from './trackerHandoff';

// A quick return to this route must not race the previous instance's queued writes.
let trackerCloseQueue:Promise<void>=Promise.resolve();

export type TrackerSaveState = 'loading' | 'saved' | 'saving' | 'error';

/** IndexedDB is authoritative. localStorage is read solely for one-time legacy import. */
export function useTrackerSessions() {
  const [collection,setCollection] = useState<TrackerCollection>({activeId:'',sessions:[]});
  const [ready,setReady] = useState(false);
  const [calculationCount,setCalculationCount] = useState(0);
  const [saveState,setSaveState] = useState<TrackerSaveState>('loading');
  const [error,setError] = useState<string | null>(null);
  const [conflict,setConflict] = useState(false);
  const [recovering,setRecovering] = useState(false);
  const recoveryInFlight=useRef(false);
  const mounted=useRef(false);
  const dbRef = useRef<IDBDatabase | null>(null);
  const lastScheduled = useRef<TrackerCollection | null>(null);
  // Reconstruct deltas from transactions actually committed, not queued UI edits.
  const lastCommitted = useRef<TrackerCollection | null>(null);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const latestCollection = useRef(collection);
  const saveFailed=useRef(false);
  function reportError(e:unknown){
    saveFailed.current=true;
    checkpointTrackerRecovery(lastCommitted.current,latestCollection.current);
    if(e instanceof Error&&e.name==='InvalidStateError'){dbRef.current?.close();dbRef.current=null;}
    if(mounted.current){setSaveState('error');setConflict(e instanceof TrackerConflictError);setError(e instanceof Error?e.message:'Could not save the tracker session');}
  }
  function reportSaved(){
    saveFailed.current=false;
    if(!pending.current&&lastCommitted.current===latestCollection.current)clearTrackerRecovery();
    if(mounted.current&&!pending.current){setSaveState('saved');setError(null);setConflict(false);}
  }

  function scheduleSave(collection:TrackerCollection){
    if (!dbRef.current) return;
    const previous = lastScheduled.current;
    if (!previous) return;
    if (previous===collection) return;
    lastScheduled.current=collection;
    pending.current+=1;
    setSaveState('saving');
    const db=dbRef.current;
    writeQueue.current=writeQueue.current.catch(()=>{}).then(()=>{
      const persisted=lastCommitted.current;
      if (!persisted) throw new Error('Tracker storage has not loaded');
      const previousById=new Map(persisted.sessions.map(s=>[s.id,s]));
      const currentIds=new Set(collection.sessions.map(s=>s.id));
      const changed=collection.sessions.filter(s=>previousById.get(s.id)!==s&&!sameTrackerSession(previousById.get(s.id),s));
      const removed=persisted.sessions.filter(s=>!currentIds.has(s.id)).map(s=>s.id);
      return (!changed.length&&!removed.length&&persisted.activeId===collection.activeId)
        ? Promise.resolve()
        : writeTrackerDelta(db,changed,removed,collection.activeId,
          new Map(persisted.sessions.map(item=>[item.id,item])));
    }).then(()=>{
      lastCommitted.current=collection;
      pending.current-=1;
      reportSaved();
      if(mounted.current&&!pending.current)window.dispatchEvent(new Event("decarboxulator:library-changed"));
    }).catch(e=>{
      pending.current-=1;
      reportError(e);
    });
  }

  const mutateCollection=useCallback((update:(prev:TrackerCollection)=>TrackerCollection)=>{
    if(recoveryInFlight.current||!lastScheduled.current)return;
    const next=update(latestCollection.current);
    if(next===latestCollection.current)return;
    // Admit the write at the same time as the mutation. A route transition
    // between render and useEffect must not strand the last measurement.
    latestCollection.current=next;
    setCollection(next);
    scheduleSave(next);
    if(saveFailed.current||!dbRef.current)checkpointTrackerRecovery(lastCommitted.current,next);
  },[]);

  useEffect(() => {
    let disposed = false;
    mounted.current=true;
    void (async () => {
      try {
        await trackerCloseQueue;
        if(disposed)return;
        const db = await openTrackerDatabase();
        const legacy = (()=>{try{return localStorage.getItem(LEGACY_TRACKER_KEY);}catch{return null;}})();
        const initial = await initializeTrackerCollection(db,legacy);
        const totals = await readLibraryCounts(db);
        if (disposed) { db.close();return; }
        setCalculationCount(totals.calculations);
        dbRef.current = db;
        lastScheduled.current = initial;
        lastCommitted.current = initial;
        latestCollection.current=initial;
        setCollection(initial);
        setReady(true);
        const journal=readTrackerRecovery();
        const recovered=journal&&restoreTrackerRecovery(initial,journal);
        if(recovered){
          lastCommitted.current=recovered.base;
          lastScheduled.current=recovered.local;
          latestCollection.current=recovered.local;
          setCollection(recovered.local);
          reportError(new TrackerConflictError(recovered.local.activeId));
        }else{clearTrackerRecovery();setSaveState('saved');}
      } catch (e) {
        if (disposed) return;
        // Remain functional, but never pretend volatile data is autosaved.
        const draft = newTrackerSession();
        const fallback={activeId:draft.id,sessions:[draft]};
        const journal=readTrackerRecovery();
        const recovered=journal&&restoreTrackerRecovery({activeId:'',sessions:[]},journal);
        const initial=recovered?.local??fallback;
        lastCommitted.current=recovered?.base??null;
        lastScheduled.current = initial;
        latestCollection.current=initial;
        setCollection(initial);
        setReady(true);
        reportError(e);
      }
    })();
    return () => { disposed=true;mounted.current=false;
      const db=dbRef.current;dbRef.current=null;
      if(saveFailed.current||pending.current)checkpointTrackerRecovery(lastCommitted.current,latestCollection.current);
      // A route change must not close a connection with queued writes.
      trackerCloseQueue=writeQueue.current.finally(()=>{
        db?.close();
        if(!mounted.current){dbRef.current?.close();dbRef.current=null;}
      }).catch(()=>{});
    };
  },[]);


  useEffect(()=>{
    const warn=(event:BeforeUnloadEvent)=>{
      if (pending.current>0 || saveFailed.current || lastScheduled.current!==latestCollection.current) {
        checkpointTrackerRecovery(lastCommitted.current,latestCollection.current);
        event.preventDefault();
        event.returnValue='';
      }
    };
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[]);

  useEffect(()=>{
    let generation=0;
    const update=async()=>{
      const ticket=++generation;
      const db=dbRef.current;
      if(!db)return;
      try{
        const counts=await readLibraryCounts(db);
        setCalculationCount(counts.calculations);
        if(ticket!==generation||pending.current||saveFailed.current||recoveryInFlight.current||lastScheduled.current!==latestCollection.current||dbRef.current!==db)return;
        const stored=await readTrackerCollection(db);
        if(ticket!==generation||pending.current||saveFailed.current||recoveryInFlight.current||lastScheduled.current!==latestCollection.current||dbRef.current!==db)return;
        const committed=lastCommitted.current;
        if(committed && (stored.activeId!==committed.activeId ||
          stored.sessions.length!==committed.sessions.length ||
          stored.sessions.some((item,i)=>item.id!==committed.sessions[i]?.id ||
            !sameTrackerSession(item,committed.sessions[i])))){
          lastCommitted.current=stored;
          lastScheduled.current=stored;
          latestCollection.current=stored;
          setCollection(stored);
        }
      }catch{/* A refresh failure is not an autosave failure. The next write verifies its baseline. */}
    };
    window.addEventListener('decarboxulator:library-changed',update);
    let channel:BroadcastChannel|null=null;
    try{channel=new BroadcastChannel('decarboxulator-v4:library');channel.onmessage=()=>void update();}catch{/* unavailable */}
    return ()=>{generation++;window.removeEventListener('decarboxulator:library-changed',update);channel?.close();};
  },[]);

  const active = collection.sessions.find(s=>s.id===collection.activeId) ?? null;
  const updateActive = useCallback((patch: Partial<TrackerSession>) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==prev.activeId?s:{
      ...s,...patch,updatedAt:Date.now(),
    })}));
  },[mutateCollection]);
  const updateFields = useCallback((patch: Partial<TrackerFields>) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==prev.activeId?s:{
      ...s,fields:{...s.fields,...patch},updatedAt:Date.now(),
    })}));
  },[mutateCollection]);
  const setField = useCallback((key: keyof TrackerFields,value:string) => updateFields({[key]:value}),[updateFields]);
  const newSession = useCallback(() => {
    mutateCollection(prev=>{
      if (!canCreateTrackerSession(prev.sessions.length,calculationCount)) return prev;
      const s=newTrackerSession();
      const sessions=prev.sessions.map(old=>old.id===prev.activeId && old.status==='running'?
        {...old,status:'paused' as TrackerStatus,updatedAt:Date.now()}:old);
      return {activeId:s.id,sessions:[s,...sessions]};
    });
  },[calculationCount,mutateCollection]);
  /** Fresh unstarted draft from a formulation handoff. Tare and readings stay blank for the user. */
  const createHandoffDraft = useCallback((handoff: TrackerHandoffPayload) => {
    mutateCollection(prev=>{
      if (!canCreateTrackerSession(prev.sessions.length,calculationCount)) return prev;
      const s=newTrackerSession();
      s.fields={...s.fields,trackerMode:'manual',tare:'',thca:String(handoff.thcaG),other:String(handoff.otherG),
        cannabinoid:handoff.cannabinoid,current:'',measurementNote:'',measurementTempC:''};
      s.notes=handoff.note.slice(0,4000);
      const sessions=prev.sessions.map(old=>old.id===prev.activeId && old.status==='running'?
        {...old,status:'paused' as TrackerStatus,updatedAt:Date.now()}:old);
      return {activeId:s.id,sessions:[s,...sessions]};
    });
  },[calculationCount,mutateCollection]);
  const selectSession = useCallback((id:string) => {
    mutateCollection(prev=>{
      if (prev.activeId===id || !prev.sessions.some(s=>s.id===id)) return prev;
      return {activeId:id,sessions:prev.sessions.map(s=>s.id===prev.activeId&&s.status==='running'
        ? {...s,status:'paused' as TrackerStatus,updatedAt:Date.now()}:s)};
    });
  },[mutateCollection]);
  const removeSession = useCallback((id:string) => {
    mutateCollection(prev=>{
      if (!prev.sessions.some(s=>s.id===id)) return prev;
      const sessions=prev.sessions.filter(s=>s.id!==id);
      if (!sessions.length) {
        const s=newTrackerSession();
        return {activeId:s.id,sessions:[s]};
      }
      return {activeId:prev.activeId===id?sessions[0].id:prev.activeId,sessions};
    });
  },[mutateCollection]);
  const cloneSession = useCallback((id:string) => {
    mutateCollection(prev=>{
      if (!canCreateTrackerSession(prev.sessions.length,calculationCount)) return prev;
      const source=prev.sessions.find(s=>s.id===id);
      if (!source) return prev;
      const fresh=newTrackerSession();
      fresh.title=`Copy of ${source.title}`.slice(0,120);
      fresh.fields={...source.fields,current:''};
      return {activeId:fresh.id,sessions:[fresh,...prev.sessions.map(s=>s.id===prev.activeId&&s.status==='running'?
        {...s,status:'paused' as TrackerStatus,updatedAt:Date.now()}:s)]};
    });
  },[calculationCount,mutateCollection]);
  const start = useCallback(() => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==prev.activeId?s:{
      ...s,status:'running',startedAt:s.startedAt??Date.now(),completedAt:null,updatedAt:Date.now(),
    })}));
  },[mutateCollection]);
  const pause = useCallback(() => updateActive({status:'paused'}),[updateActive]);
  const complete = useCallback(() => updateActive({status:'completed',completedAt:Date.now()}),[updateActive]);
  const reopen = useCallback(() => updateActive({status:'paused',completedAt:null}),[updateActive]);
  const markSessionComplete = useCallback((id:string) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==id || !s.readings.length ||
      s.status==='completed'?s:{...s,status:'completed',completedAt:Date.now(),updatedAt:Date.now()})}));
  },[mutateCollection]);
  const reopenSession = useCallback((id:string) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==id || s.status!=='completed'
      ?s:{...s,status:'paused',completedAt:null,updatedAt:Date.now()})}));
  },[mutateCollection]);
  const addReading = useCallback((reading:TrackerReading) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==prev.activeId?s:{
      ...s,readings:[...s.readings,reading],fields:{...s.fields,current:'',measurementNote:''},
      updatedAt:Date.now(),
    })}));
  },[mutateCollection]);
  const removeReading = useCallback((index:number) => {
    mutateCollection(prev=>({...prev,sessions:prev.sessions.map(s=>s.id!==prev.activeId?s:{
      ...s,readings:s.readings.filter((_,i)=>i!==index),updatedAt:Date.now(),
    })}));
  },[mutateCollection]);
  const importBackup = useCallback((raw: string) => {
    if (recoveryInFlight.current) throw new Error("Tracker recovery is in progress.");
    if (!ready || !dbRef.current) throw new Error('IndexedDB must be available to restore a backup.');
    const imported = decodeTrackerBackup(raw);
    // Validate the entire archive and capacity before committing any in-memory changes.
    const result = mergeTrackerBackup(latestCollection.current, imported,undefined,calculationCount);
    if (result.report.added) mutateCollection(()=>result.collection);
    return result.report;
  }, [ready,calculationCount,mutateCollection]);

  const retrySave = useCallback(() => {
    if(recoveryInFlight.current)return;
    recoveryInFlight.current=true;setRecovering(true);pending.current+=1;setSaveState('saving');
    writeQueue.current=writeQueue.current.catch(()=>{}).then(async()=>{
      const snapshot=latestCollection.current;
      let db=dbRef.current;
      if(!db){db=await openTrackerDatabase();dbRef.current=db;}
      const persisted=lastCommitted.current;
      await readTrackerCollection(db); // refuse writes over an unsupported library
      const oldById=new Map(persisted?.sessions.map(s=>[s.id,s])??[]);
      const nextIds=new Set(snapshot.sessions.map(s=>s.id));
      const changed=snapshot.sessions.filter(s=>!sameTrackerSession(oldById.get(s.id),s));
      const removed=(persisted?.sessions??[]).filter(s=>!nextIds.has(s.id)).map(s=>s.id);
      await writeTrackerDelta(db,changed,removed,snapshot.activeId,oldById);
      lastCommitted.current=snapshot;lastScheduled.current=snapshot;
    }).then(()=>{
      pending.current-=1;reportSaved();
    }).catch(e=>{
      pending.current-=1;reportError(e);
    }).finally(()=>{
      recoveryInFlight.current=false;
      if(mounted.current){setRecovering(false);if(!saveFailed.current)window.dispatchEvent(new Event('decarboxulator:library-changed'));}
    });
  },[]);
  const recoverSave=useCallback(()=>{
    if(recoveryInFlight.current)return;
    recoveryInFlight.current=true;setRecovering(true);pending.current+=1;setSaveState('saving');
    writeQueue.current=writeQueue.current.catch(()=>{}).then(async()=>{
      let db=dbRef.current;
      if(!db){db=await openTrackerDatabase();dbRef.current=db;}
      const recovered=await recoverTrackerCollection(db,lastCommitted.current,latestCollection.current);
      lastCommitted.current=recovered;lastScheduled.current=recovered;
      latestCollection.current=recovered;
      if(mounted.current)setCollection(recovered);
    }).then(()=>{
      pending.current-=1;reportSaved();
    }).catch(e=>{
      pending.current-=1;reportError(e);
    }).finally(()=>{
      recoveryInFlight.current=false;if(mounted.current)setRecovering(false);
    });
  },[]);
  return {
    active,sessions:collection.sessions,activeId:collection.activeId,ready,saveState,error,conflict,recovering,calculationCount,
    updateActive,setField,updateFields,newSession,selectSession,removeSession,cloneSession,createHandoffDraft,
    start,pause,complete,reopen,markSessionComplete,reopenSession,addReading,removeReading,retrySave,recoverSave,importBackup,
  };
}