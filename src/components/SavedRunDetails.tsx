import {useId,useMemo,useState} from 'react';
import {Activity, CalendarClock, ChartNoAxesCombined, ChevronDown, ClipboardList, FileText, Info, Settings2, Thermometer} from 'lucide-react';
import type {TrackerSession} from '../lib/trackerSessions';
import {parseAmount} from '../lib/decarb';
import {MEASUREMENT_TERMS as T} from '../lib/measurementTerms';
import './SavedRunDetails.css';

const number=new Intl.NumberFormat(undefined,{maximumFractionDigits:6});
const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const fmt=(n:number|null|undefined,unit='')=>n==null?'—':number.format(n)+(unit?' '+unit:'');
const stamp=(n:number|null|undefined)=>n==null?'—':date.format(n);
function elapsed(ms:number|null){if(ms===null||ms<0)return '—';const seconds=Math.floor(ms/1000),h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;return h?h+'h '+m+'m':m?m+'m '+s+'s':s+'s';}
export function describeRun(run:TrackerSession){
 const first=run.readings[0],last=run.readings.at(-1);
 const temperatures=run.readings.flatMap(r=>r.temperatureC===undefined?[]:[r.temperatureC]);
 const weights=run.readings.map(r=>r.weightG);
 return {first,last,count:weights.length,min:weights.length?Math.min(...weights):null,max:weights.length?Math.max(...weights):null,
  span:first&&last?last.timestamp-first.timestamp:null,temperatureCount:temperatures.length,
  temperatureMin:temperatures.length?Math.min(...temperatures):null,temperatureMax:temperatures.length?Math.max(...temperatures):null,
  notes:run.readings.filter(r=>r.note?.trim()).length};
}
function Value({label,value}:{label:string;value:string|number}){return <div className="run-archive-value"><dt>{label}</dt><dd>{value}</dd></div>;}
function Section({title,icon:Icon,count,children}:{title:string;icon:typeof Activity;count?:string|number;children:React.ReactNode}){
 return <section className="run-archive-section"><header><Icon size={14} aria-hidden="true"/><h4>{title}</h4>{count!==undefined&&<span className="metadata-badge">{count}</span>}</header>{children}</section>;
}
function WeightChart({run}:{run:TrackerSession}){
 const id=useId(),data=run.readings;
 if(!data.length)return <div className="run-archive-empty"><ChartNoAxesCombined size={19}/><span>No recorded weights</span></div>;
 const w=440,h=126,pad=10,top=10,bottom=101,lo=Math.min(...data.map(r=>r.weightG)),hi=Math.max(...data.map(r=>r.weightG)),time0=data[0].timestamp,time1=data.at(-1)!.timestamp;
 const pts=data.map(r=>({x:data.length===1?w/2:pad+(r.timestamp-time0)/(time1-time0||1)*(w-2*pad),y:hi===lo?(top+bottom)/2:bottom-(r.weightG-lo)/(hi-lo)*(bottom-top)}));
 const path=pts.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
 return <figure className="run-archive-chart"><svg viewBox={'0 0 '+w+' '+h} role="img" aria-labelledby={id}>
 <title id={id}>Recorded scale weights over time; lines connect observations, not predicted values</title>
 {[top,(top+bottom)/2,bottom].map(y=><line key={y} x1={pad} x2={w-pad} y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 4"/>)}
 <path d={path} fill="none" stroke="var(--accent-ink)" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/>
 {pts.map((p,i)=><circle key={data[i].timestamp} cx={p.x} cy={p.y} r={data.length>100?1.4:2.7} fill="var(--accent-ink)"><title>{stamp(data[i].timestamp)}: {fmt(data[i].weightG,'g')}</title></circle>)}
 <text x={pad} y={120} fontSize="10" fill="var(--muted)">First reading</text><text x={w-pad} y={120} fontSize="10" fill="var(--muted)" textAnchor="end">Latest reading</text>
 </svg><figcaption><span>Observed weights only</span><span>{fmt(lo,'g')} – {fmt(hi,'g')}</span></figcaption></figure>;
}
export function SavedRunDetails({run}:{run:TrackerSession}){
 const stats=useMemo(()=>describeRun(run),[run]),[limit,setLimit]=useState(25);
 const f=run.fields,quick=f.trackerMode==='baseline',pct=f.trackerMode==='percentage';
 const mode=quick?'Quick':pct?'Detailed · composition':'Detailed · known masses';
 // Display only the fields applicable to the recorded setup. Quick never records tare separately.
 const val=(raw:string,unit='g')=>raw.trim()===''?'Not entered':fmt(parseAmount(raw).value,unit);
 const scale=val(f.scaleResolution);
 return <div className="run-archive">
 <div className="run-archive-caption"><Info size={12} aria-hidden="true"/> Archived observations · read-only</div>
 <section className="run-archive-overview" aria-label="Observation summary">
  <div className="run-archive-main"><span>Recorded measurements</span><strong>{stats.count}</strong><span className="metadata-badge">{stats.count?elapsed(stats.span)+' observed':'No readings yet'}</span></div>
  <dl className="run-archive-grid"><Value label="First recorded scale weight" value={fmt(stats.first?.weightG,'g')}/><Value label="Latest recorded scale weight" value={fmt(stats.last?.weightG,'g')}/><Value label="Lowest recorded weight" value={fmt(stats.min,'g')}/><Value label="Highest recorded weight" value={fmt(stats.max,'g')}/></dl>
 </section>
 <Section title="Recorded setup" icon={Settings2} count={mode}>
 <dl className="run-archive-grid">
  <Value label="Starting compound" value={f.cannabinoid}/>
  <Value label={T.readability.label} value={scale}/>
  {quick?<><Value label={T.startingWeight.label} value={val(f.startWeight)}/><Value label={T.tare.label} value="Not recorded separately"/><Value label={f.cannabinoid+' mass'} value={val(f.thca)}/></>:<>
  <Value label={T.tare.label+' · empty vessel'} value={val(f.tare)}/>
  {pct?<><Value label={T.sampleMass.label} value={val(f.totalContent)}/><Value label={f.cannabinoid+' fraction'} value={val(f.acidPercent,'%')}/><Value label="Remaining fraction" value={f.autoBalance==='yes'?'Automatic':val(f.otherPercent,'%')}/></>:<><Value label={f.cannabinoid+' mass'} value={val(f.thca)}/><Value label="Other sample mass" value={val(f.other)}/></>}
  </>}
 </dl>
 <div className="run-archive-footnote">Recorded setup values, not independently verified measurements. Tare = empty vessel weight.</div>
 </Section>
 <Section title="Weight history" icon={Activity} count={stats.count}><WeightChart run={run}/></Section>
 <Section title="Measurement context" icon={Thermometer}>
 <dl className="run-archive-grid"><Value label="Temperature readings" value={stats.temperatureCount+' / '+stats.count}/><Value label="Annotated readings" value={stats.notes}/><Value label="Lowest recorded temperature" value={fmt(stats.temperatureMin,'°C')}/><Value label="Highest recorded temperature" value={fmt(stats.temperatureMax,'°C')}/></dl>
 </Section>
 <Section title="Readings" icon={ClipboardList} count={stats.count}>
 {stats.count?<><div className="run-archive-table-scroll" tabIndex={0} aria-label="Archived measurement table"><table><thead><tr><th scope="col">#</th><th scope="col">Recorded</th><th scope="col">Weight (g)</th><th scope="col">Temp (°C)</th><th scope="col">Note</th></tr></thead><tbody>{run.readings.slice().reverse().slice(0,limit).map((r,i)=><tr key={r.timestamp}><td>{stats.count-i}</td><td>{stamp(r.timestamp)}</td><td>{fmt(r.weightG)}</td><td>{fmt(r.temperatureC)}</td><td className="run-archive-note">{r.note||'—'}</td></tr>)}</tbody></table></div>{limit<stats.count&&<button type="button" className="saved-library-show-more run-archive-more" onClick={()=>setLimit(n=>n+25)}>Show more · {Math.min(limit,stats.count)} of {stats.count}</button>}</>:<div className="run-archive-empty"><ClipboardList size={17}/><span>No measurements saved</span></div>}
 </Section>
 <details className="run-archive-disclosure"><summary><CalendarClock size={14}/><strong>Run timeline</strong><ChevronDown size={13}/></summary><dl className="run-archive-grid"><Value label="Created" value={stamp(run.createdAt)}/><Value label="Started" value={stamp(run.startedAt)}/><Value label="Last updated" value={stamp(run.updatedAt)}/><Value label="Completed" value={stamp(run.completedAt)}/><Value label="First reading" value={stamp(stats.first?.timestamp)}/><Value label="Latest reading" value={stamp(stats.last?.timestamp)}/></dl></details>
 <details className="run-archive-disclosure" open={run.notes.trim()?true:undefined}><summary><FileText size={14}/><strong>Session notes</strong><span className="metadata-badge">{run.notes.trim()?'Recorded':'Empty'}</span><ChevronDown size={13}/></summary><p className="run-archive-session-note">{run.notes.trim()||'No notes added.'}</p></details>
 <div className="run-archive-caption"><Info size={12}/> Weight changes alone do not establish chemical conversion or potency.</div>
 </div>;
}
