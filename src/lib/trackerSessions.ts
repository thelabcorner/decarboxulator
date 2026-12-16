import { parseTrackerReadings, validWorkspaceValue, type TrackerReading } from './workspacePayload';
import { DEFAULT_ACID_CANNABINOID, isAcidCannabinoid } from './cannabinoids';
import { openRecordDatabase, RECORD_LIBRARY_LIMIT, notifyLibraryChange } from './recordLibrary';

/** Each laboratory run is its own independent, versioned record. */
export const TRACKER_DEFAULTS = {
  unit: 'g', tare: '5', thca: '28', other: '0', current: '',
  trackerMode: 'manual', totalContent: '30', acidPercent: '85',
  otherPercent: '15', autoBalance: 'yes', scaleResolution: '0.01',
  measurementTempC: '', measurementNote: '', startWeight: '',
  cannabinoid: DEFAULT_ACID_CANNABINOID,
} as const;
export type TrackerFields = { -readonly [K in keyof typeof TRACKER_DEFAULTS]: string };
/** Do not create plausible-looking lab values for a run the user has not measured.
 * Legacy defaults above remain only for reading older saved records.
 */
export const FRESH_TRACKER_FIELDS: TrackerFields = {
  ...TRACKER_DEFAULTS, trackerMode:'baseline', tare:'', thca:'', other:'0',
  startWeight:'', totalContent:'', acidPercent:'', otherPercent:'100',
};
export type TrackerStatus = 'draft' | 'running' | 'paused' | 'completed';
export interface TrackerSession {
  id: string;
  schemaVersion: 1;
  title: string;
  notes: string;
  status: TrackerStatus;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  completedAt: number | null;
  fields: TrackerFields;
  readings: TrackerReading[];
}
export interface TrackerCollection { activeId: string; sessions: TrackerSession[] }

export const LEGACY_TRACKER_KEY = 'decarboxulator-v4:workspace:tracker';
const STATUS: TrackerStatus[] = ['draft', 'running', 'paused', 'completed'];
export const MAX_SESSIONS = RECORD_LIBRARY_LIMIT;

export function newTrackerSession(now = Date.now()): TrackerSession {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `run-${now}-${Math.random().toString(36).slice(2)}`,
    schemaVersion: 1, title: `Decarb run · ${new Date(now).toLocaleDateString()}`,
    notes: '', status: 'draft', createdAt: now, updatedAt: now,
    startedAt: null, completedAt: null, fields: {...FRESH_TRACKER_FIELDS}, readings: [],
  };
}

/** Reject corrupt or non-physical imported records before rendering any measurements. */
export function parseTrackerSession(raw: unknown): TrackerSession | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<TrackerSession>;
  if (r.schemaVersion !== 1 || typeof r.id !== 'string' || r.id.length > 120 ||
      !r.id || typeof r.title !== 'string' || r.title.length > 120 ||
      typeof r.notes !== 'string' || r.notes.length > 4000 ||
      !STATUS.includes(r.status as TrackerStatus) ||
      ![r.createdAt,r.updatedAt].every(x => Number.isSafeInteger(x) && x! > 0) ||
      !(r.updatedAt! >= r.createdAt!) ||
      (r.startedAt !== null && (!Number.isSafeInteger(r.startedAt) || r.startedAt! < r.createdAt!)) ||
      (r.completedAt !== null && (!Number.isSafeInteger(r.completedAt) || r.completedAt! < r.createdAt!))) return null;
  if (r.status === 'completed' && !r.completedAt) return null;
  if (r.status !== 'completed' && r.completedAt !== null) return null;
  if (!r.fields || typeof r.fields !== 'object' || Array.isArray(r.fields)) return null;
  const fields = {...TRACKER_DEFAULTS} as TrackerFields;
  for (const key of Object.keys(fields) as (keyof TrackerFields)[]) {
    const value = r.fields[key];
    // New per-reading optional fields preserve v1 archive compatibility.
    if (value === undefined && (key==='measurementTempC'||key==='measurementNote'||key==='startWeight'||key==='cannabinoid')) continue;
    if (key==='cannabinoid') {
      if (!isAcidCannabinoid(value)) return null;
      fields[key]=value;
      continue;
    }
    if (typeof value !== 'string') return null;
    if (key==='measurementNote') {
      if (value.length>300) return null;
      fields[key]=value;
      continue;
    }
    const valid = validWorkspaceValue(key,value,TRACKER_DEFAULTS[key]);
    // Draft numeric inputs can be temporarily empty / incomplete during
    // typing. Rejecting the entire *saved run* on reload would lose readings
    // merely because the user left a measurement input blank or typed "1e".
    const editableNumeric = !['unit','trackerMode','autoBalance','cannabinoid'].includes(key);
    const editingValue = editableNumeric && value.length <= 40 && /^[0-9eE.+-]*$/.test(value);
    if (!valid && !editingValue) return null;
    fields[key] = value;
  }
  if (!Array.isArray(r.readings)) return null;
  // IndexedDB's structured-clone format permits cyclic objects; a damaged
  // record must be rejected, not throw from transaction.oncomplete and hang
  // the entire tracker library in its loading state.
  let readings: TrackerReading[] | null;
  try { readings = parseTrackerReadings(JSON.stringify(r.readings)); }
  catch { return null; }
  if (!readings || readings.some((reading,i) =>
    i > 0 && reading.timestamp <= readings[i-1].timestamp ||
    reading.timestamp < (r.startedAt ?? r.createdAt!))) return null;
  return {...r,fields,readings} as TrackerSession;
}

/** Existing v4 localStorage tracker data is imported once, never erased. */
export function migrateLegacyTracker(raw: string | null, now = Date.now()): TrackerSession | null {
  if (!raw) return null;
  let input: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    input = parsed as Record<string, unknown>;
  } catch { return null; }
  const s = newTrackerSession(now);
  // Old V4 localStorage had no quick-baseline mode; interpret its fields
  // using the original manual/percentage model, never the new simple model.
  s.fields = {...TRACKER_DEFAULTS};
  for (const key of Object.keys(s.fields) as (keyof TrackerFields)[]) {
    if (key in input && validWorkspaceValue(key,input[key],TRACKER_DEFAULTS[key])) {
      s.fields[key] = input[key] as string;
    }
  }
  const readings = typeof input.readings === 'string' ? parseTrackerReadings(input.readings) : null;
  if (readings && readings.length) {
    const monotone = readings.every((p,i) => !i || p.timestamp > readings[i-1].timestamp);
    if (monotone) {
      s.readings = readings;
      s.createdAt = Math.min(s.createdAt, readings[0].timestamp);
      s.startedAt = readings[0].timestamp;
      s.status = input.tracking === 'yes' ? 'running' : 'paused';
    }
  }
  if (typeof input.startedAt === 'string' && Number.isSafeInteger(Number(input.startedAt)) &&
      Number(input.startedAt) > 0) {
    const t = Number(input.startedAt);
    if (!s.readings.length || t <= s.readings[0].timestamp) {
      s.startedAt = t;
      s.createdAt = Math.min(s.createdAt,t);
      s.status = input.tracking === 'yes' ? 'running' : 'paused';
    }
  }
  s.title = 'Recovered v4 tracker run';
  return s;
}

export const openTrackerDatabase = openRecordDatabase;
const compareTrackerSessions=(a:TrackerSession,b:TrackerSession)=>b.updatedAt-a.updatedAt||(a.id<b.id?-1:a.id>b.id?1:0);

export function readTrackerCollection(db: IDBDatabase): Promise<TrackerCollection> {
  return new Promise((resolve,reject) => {
    const tx=db.transaction(['sessions','meta'],'readonly');
    const sessionsReq=tx.objectStore('sessions').getAll();
    const activeReq=tx.objectStore('meta').get('activeId');
    tx.oncomplete = () => {
      const parsed=(sessionsReq.result as unknown[]).map(parseTrackerSession);
      if (parsed.some(s=>s===null))
        return reject(new Error('Some tracker records are damaged or use an unsupported schema. No records were modified.'));
      const sessions=(parsed as TrackerSession[]).sort(compareTrackerSessions);
      const activeId = activeReq.result?.value;
      resolve({sessions,activeId: typeof activeId === 'string' && sessions.some(s=>s.id===activeId)
        ? activeId : sessions[0]?.id ?? ''});
    };
    tx.onerror=()=>reject(tx.error ?? new Error('Could not read tracker sessions'));
    tx.onabort=()=>reject(tx.error ?? new Error('Tracker read transaction aborted'));
  });
}

/** Compare validated domain values, not structured-clone property insertion order.
 * Older v1 records can omit newly introduced optional fields. */
export function sameTrackerSession(a:unknown,b:unknown):boolean {
  if(a==null||b==null)return a==null&&b==null;
  const left=parseTrackerSession(a),right=parseTrackerSession(b);
  if(!left||!right)return false;
  const key=(r:TrackerSession)=>JSON.stringify([
    r.id,r.schemaVersion,r.title,r.notes,r.status,r.createdAt,r.updatedAt,r.startedAt,r.completedAt,
    r.fields,r.readings,
  ]);
  return key(left)===key(right);
}
export class TrackerConflictError extends Error {
  readonly runId:string;
  constructor(runId:string){
    super('This tracker run changed in another tab or the saved library. No changes were overwritten.');
    this.name='TrackerConflictError';
    this.runId=runId;
  }
}

/** Session edits + active pointer commit together: never create a split state. */
export function writeTrackerDelta(
  db: IDBDatabase, changes: TrackerSession[], removed: string[], activeId: string,
  expected?: ReadonlyMap<string,TrackerSession>,
): Promise<void> {
  return new Promise((resolve,reject) => {
    let tx: IDBTransaction;
    let conflict:Error|null=null;
    try {
      if(changes.some(s=>!parseTrackerSession(s)))throw new Error('Invalid tracker record. No changes were saved.');
      tx=db.transaction(['sessions','meta','calculations'],'readwrite',{durability:'strict'});
      const store=tx.objectStore('sessions');
      if(expected){
        for(const id of new Set([...changes.map(s=>s.id),...removed])){
          const request=store.get(id);
          request.onsuccess=()=>{
            const recorded=request.result??null;
            const previously=expected.get(id)??null;
            if(!sameTrackerSession(recorded,previously)){
              conflict=new TrackerConflictError(id);
              tx.abort();
            }
          };
        }
      }
      for (const s of changes) store.put(s);
      for (const id of removed) store.delete(id);
      tx.objectStore('meta').put({key:'activeId',value:activeId});
      // Capacity is checked by the database after the changes, not by a
      // potentially stale React array. Abort atomically on overflow.
      const sessionCount=store.count();
      const calculationCount=tx.objectStore('calculations').count();
      let counted=0;
      const check=()=>{
        if(++counted===2&&sessionCount.result+calculationCount.result>RECORD_LIBRARY_LIMIT)tx.abort();
      };
      sessionCount.onsuccess=check;
      calculationCount.onsuccess=check;
    } catch (e) { reject(e); return; }
    tx.oncomplete=()=>{notifyLibraryChange();resolve();};
    tx.onerror=()=>reject(conflict??tx.error??new Error('Could not save tracker session'));
    tx.onabort=()=>reject(conflict??new Error('Tracker save aborted. The shared 25,565-entry limit or browser storage capacity may have been reached.'));
  });
}

export async function initializeTrackerCollection(db: IDBDatabase, legacy: string | null): Promise<TrackerCollection> {
  // Atomic read-or-create. React StrictMode and two adjacent browser tabs can
  // initialize concurrently; a separate getAll() then put() creates duplicate
  // first drafts. One readwrite transaction serializes the decision with put.
  return new Promise((resolve,reject) => {
    const tx=db.transaction(['sessions','meta','calculations'],'readwrite',{durability:'strict'});
    const store=tx.objectStore('sessions');
    const request=store.getAll();
    const activeRequest=tx.objectStore('meta').get('activeId');
    const calculationCount=tx.objectStore('calculations').count();
    let created: TrackerSession | null = null;
    let invalid=false;
    request.onsuccess=()=>{
      const entries=(request.result as unknown[]).map(parseTrackerSession);
      if(entries.some(s=>s===null)){
        invalid=true;
        tx.abort(); // Never hide or replace unknown records.
        return;
      }
      const existing=entries as TrackerSession[];
      if (!existing.length) {
        calculationCount.onsuccess=()=>{
          if(calculationCount.result>=RECORD_LIBRARY_LIMIT)return;
          created=migrateLegacyTracker(legacy) ?? newTrackerSession();
          store.put(created);
          tx.objectStore('meta').put({key:'activeId',value:created.id});
        };
      }
    };
    tx.oncomplete=()=>{
      if (created) return resolve({activeId:created.id,sessions:[created]});
      const sessions=(request.result as unknown[]).flatMap(item=>{
        const s=parseTrackerSession(item);
        return s?[s]:[];
      }).sort(compareTrackerSessions);
      const activeId=activeRequest.result?.value;
      resolve({activeId:typeof activeId==='string' && sessions.some(s=>s.id===activeId)
        ?activeId:sessions[0]?.id??'',sessions});
    };
    tx.onerror=()=>reject(invalid
      ?new Error('Some tracker records are damaged or use an unsupported schema. Existing records were preserved.')
      :tx.error??new Error('Could not initialize tracker database'));
    tx.onabort=()=>reject(invalid
      ?new Error('Some tracker records are damaged or use an unsupported schema. Existing records were preserved.')
      :tx.error??new Error('Tracker initialization aborted'));
  });
}

/**
 * Diff against the last confirmed IndexedDB commit, never the latest queued UI
 * state. A rejected transaction must not make subsequent edits appear saved.
 */
export function trackerCollectionDelta(previous: TrackerCollection, current: TrackerCollection) {
  const old = new Map(previous.sessions.map(session => [session.id, session]));
  const next = new Set(current.sessions.map(session => session.id));
  return {
    changed: current.sessions.filter(session => !sameTrackerSession(old.get(session.id),session)),
    removed: previous.sessions.filter(session => !next.has(session.id)).map(session => session.id),
    activeId: current.activeId,
  };
}

export function canCreateTrackerSession(length: number, calculationCount=0) { return length+calculationCount < MAX_SESSIONS; }
/** Recover a dirty snapshot in a single transaction. Existing saved runs stay
 * untouched on conflict; only locally changed records are copied. Uncontested
 * edits may update their originals. Stale deletions are deliberately not replayed. */
export function recoverTrackerCollection(db:IDBDatabase,base:TrackerCollection|null,local:TrackerCollection):Promise<TrackerCollection>{
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['sessions','meta','calculations'],'readwrite',{durability:'strict'});
    const store=tx.objectStore('sessions'),all=store.getAll(),count=tx.objectStore('calculations').count();
    let ready=0,result:TrackerCollection|null=null,failure:Error|null=null;
    const apply=()=>{
      if(++ready!==2)return;
      try{
        const parsed=(all.result as unknown[]).map(parseTrackerSession);
        if(parsed.some(s=>!s))throw new Error('Unsupported saved tracker data. No records were changed.');
        const saved=new Map((parsed as TrackerSession[]).map(s=>[s.id,s]));
        const prior=new Map(base?.sessions.map(s=>[s.id,s])??[]);
        const remap=new Map<string,string>();
        for(const candidate of local.sessions){
          const clean=parseTrackerSession(candidate);
          if(!clean)throw new Error('Invalid local tracker record. Export a backup before reloading.');
          const old=prior.get(clean.id),remote=saved.get(clean.id);
          if(sameTrackerSession(old,clean))continue;
          if(sameTrackerSession(remote,clean))continue;
          let next=clean;
          // A missing remote record with an existing baseline is a deletion,
          // not permission to resurrect its original ID.
          if(!sameTrackerSession(remote,old)){
            let id=newTrackerSession().id;
            while(saved.has(id))id=newTrackerSession().id;
            next={...clean,id,title:('Recovered: '+clean.title).slice(0,120),
              status:clean.status==='running'?'paused':clean.status};
            remap.set(clean.id,id);
          }
          saved.set(next.id,next);store.put(next);
        }
        if(saved.size+count.result>RECORD_LIBRARY_LIMIT)throw new Error('The shared 25,565-entry library limit would be exceeded. Export a backup or free space first.');
        const sessions=[...saved.values()].sort(compareTrackerSessions);
        const wanted=remap.get(local.activeId)??local.activeId;
        const activeId=saved.has(wanted)?wanted:sessions[0]?.id??'';
        tx.objectStore('meta').put({key:'activeId',value:activeId});
        result={sessions,activeId};
      }catch(e){failure=e instanceof Error?e:new Error('Unable to recover tracker runs');tx.abort();}
    };
    all.onsuccess=apply;count.onsuccess=apply;
    tx.oncomplete=()=>{notifyLibraryChange();resolve(result!);};
    tx.onerror=()=>reject(failure??tx.error??new Error('Tracker recovery failed'));
    tx.onabort=()=>reject(failure??tx.error??new Error('Tracker recovery aborted'));
  });
}
