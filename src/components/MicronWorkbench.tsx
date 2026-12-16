import { useId,useMemo,useRef,useState,type CSSProperties } from 'react';
import { ArrowDown, Check, CircleHelp, Combine, Layers, Plus, ScanLine, Scale, X } from 'lucide-react';
import { CalculatorStudio } from './CalculatorStudio';
import { WorkspaceActions } from './WorkspaceActions';
import { BreakdownCard,BreakdownGrid,BreakdownNotes } from './BreakdownDashboard';
import { Notice,Panel } from './ui';
import { useCalculatorWorkspace } from '../lib/useCalculatorWorkspace';
import { APERTURE_PALETTE,apertureColor,nominalStack,intersectRanges,parseApertures,referenceBands,micronInterval,MAX_MICRON_BOUNDARIES,MAX_FRACTIONS,parseRecordedFractions,parseFractionMass,summarizeFractions,validRange,groupRecordedFractions,rangeKey,type RecordedFraction,type SizeRange } from '../lib/micron';
import './MicronWorkbench.css';

export const MICRON_DEFAULTS={unit:'g' as const,micronBags:'',micronFractions:'[]'};
const fmt=(n:number)=>n.toLocaleString('en-US',{maximumSignificantDigits:12});
const rangeLabel=(r:SizeRange)=>micronInterval(r,fmt)+(r.lower===0&&r.upper===null?'':' µm');
const massLabel=(n:number)=>fmt(n)+' g';
const pct=(n:number|null)=>n===null?'Not available':(100*n).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
const colorStyle=(size:number)=>({'--bag-color':apertureColor(size)} as CSSProperties);
function RangeBadge({range}:{range:SizeRange}){return <span className="metadata-badge micron-range-badge">{rangeLabel(range)}</span>}
function Mesh({size}:{size:number}){return <span className="micron-mesh" style={colorStyle(size)} aria-hidden="true"><svg viewBox="0 0 32 29" fill="none"><path d="M4 5h24l-3 19H7L4 5Z" stroke="currentColor" strokeWidth="1.5"/><path d="M4 8h24M6 13h20M7 18h18M10 9l2 15M16 9v15M22 9l-2 15" stroke="currentColor" strokeOpacity=".45"/><path d="M3 5h26" stroke="var(--bag-color)" strokeWidth="3" strokeLinecap="round"/></svg></span>}
function BandChips({range}:{range:SizeRange}){
 const bands=referenceBands.filter(b=>intersectRanges(b,range));
 return <div className="micron-band-chips">{bands.map(b=><span key={b.lower} title={'Intersection: '+rangeLabel(intersectRanges(b,range)!)} className="metadata-badge" style={colorStyle(b.lower)}><i/>{fmt(b.lower)} µm band</span>)}{range.lower<25&&<span className="metadata-badge">Below 25 µm</span>}</div>
}
function Stack({ranges,pass,onRemove}:{ranges:readonly SizeRange[];pass:SizeRange;onRemove?:(n:number)=>void}){
 return <div className="micron-stack">
  <div className="micron-stack-caption"><ArrowDown size={13}/> Descending aperture order <span className="metadata-badge">Nominal geometry</span></div>
  {ranges.map((r,i)=><div className="micron-stack-row" key={r.lower} style={colorStyle(r.lower)}>
   <span className="micron-stack-index">{String(i+1).padStart(2,'0')}</span><Mesh size={r.lower}/>
   <div className="micron-stack-copy"><strong>{fmt(r.lower)} <small>µm</small></strong><span>Nominal interval</span><RangeBadge range={r}/><BandChips range={r}/></div>
   {onRemove&&<button type="button" className="micron-icon-button" aria-label={'Remove '+fmt(r.lower)+' micron bag'} title="Remove aperture" onClick={()=>onRemove(r.lower)}><X size={14}/></button>}
  </div>)}
  <div className="micron-stack-tail"><ScanLine size={16}/><div><strong>{ranges.length?'Below smallest aperture':'No apertures selected'}</strong><RangeBadge range={pass}/></div></div>
 </div>
}
function FractionSummary({rows}:{rows:readonly RecordedFraction[]}){
 const result=summarizeFractions(rows);
 return <div className="micron-accounting">
  <div className="micron-metric-grid">
   <div><span>Recorded mass</span><strong>{massLabel(result.total)}</strong><small>{result.unweighed?result.unweighed+' unweighed':'All entries weighed'}</small></div>
   <div><span>Selected mass</span><strong>{massLabel(result.selectedMass)}</strong><small>{result.selectedUnweighed?result.selectedUnweighed+' unweighed':result.selectedCount+' selected'}</small></div>
  </div>
  {result.total>0&&<div className="micron-mass-strip" aria-label="Share of independently recorded mass">{rows.filter(r=>(r.massG??0)>0).map(r=><span key={r.id} title={rangeLabel(r)+' · '+massLabel(r.massG!)} style={{...colorStyle(r.lower),flex:r.massG!}}/>)}</div>}
  <div className="micron-fraction-table" role="table" aria-label="Recorded mass accounting">
   <div role="row" className="micron-table-head"><span role="columnheader">Recorded interval</span><span role="columnheader">Mass</span><span role="columnheader">Share</span></div>
   {rows.map((r,i)=><div role="row" key={r.id}><span role="cell"><i style={colorStyle(r.lower)}/><span>#{i+1} · {rangeLabel(r)}</span>{r.included&&<span className="metadata-badge">Selected</span>}</span><span role="cell">{r.massG===null?'Unweighed':massLabel(r.massG)}</span><span role="cell">{pct(result.shares[i].share)}</span></div>)}
  </div>
  {!rows.length&&<p className="micron-caption">No independent fractions recorded.</p>}
  <p className="micron-caption">Shares use the sum of entered masses only. Blank masses are unknown, not zero. Each row represents a separately weighed quantity.</p>
 </div>
}
function BlendSummary({rows}:{rows:readonly RecordedFraction[]}){
 const result=summarizeFractions(rows);
 return <div className="micron-blend">
  <div className="micron-metric-grid"><div><span>Selected records</span><strong>{result.selectedCount}</strong></div><div><span>Nominal union</span><strong>{result.intervals.length} <small>intervals</small></strong></div></div>
  {result.intervals.length>0?<div className="micron-union-ranges">{result.intervals.map(r=><RangeBadge key={r.lower} range={r}/>)}</div>:<p className="micron-caption">Select independently recorded fractions to describe their combined nominal ranges.</p>}
  {result.intervals.length>1&&<p className="micron-caption">Disjoint intervals are preserved; gaps are not represented.</p>}
  {!!result.overlaps.length&&<div className="micron-overlap"><span className="metadata-badge">{result.overlaps.length} overlapping {result.overlaps.length===1?'pair':'pairs'}</span><p className="micron-caption">Overlapping labels do not establish the mass within the overlap.</p><details><summary>Inspect nominal overlaps</summary>{result.overlaps.map(o=><div key={o.a+':'+o.b}><span>#{rows.findIndex(r=>r.id===o.a)+1} / #{rows.findIndex(r=>r.id===o.b)+1}</span><RangeBadge range={o.range}/></div>)}</details></div>}
  <p className="micron-caption">This is an inventory summary, not a measured size distribution. Zero-mass records do not contribute to the range union; unknown masses remain explicitly unknown.</p>
 </div>
}

function InlineMass({row,range,onCommit,disabled,primary=false}:{row?:RecordedFraction;range:SizeRange;onCommit:(mass:number|null)=>void;disabled?:boolean;primary?:boolean}){
 const [draft,setDraft]=useState<string|null>(null);
 const text=draft??(row?.massG===null||row?.massG===undefined?'':String(row.massG));
 const invalid=text.trim()!==''&&parseFractionMass(text)===null;
 function commit(){
  if(draft===null||invalid)return;
  if(text.trim()!==''||row)onCommit(text.trim()===''?null:parseFractionMass(text));
  setDraft(null);
 }
 return <div className="micron-inline-mass">
  <div className="micron-inline-field"><input aria-label={'Recorded mass for '+rangeLabel(range)+(row&&!primary?' ('+row.id+')':'')} title="Measured mass in grams; Enter or leave field to save" inputMode="decimal" maxLength={24} value={text} disabled={disabled} placeholder="Unweighed" aria-invalid={invalid} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setDraft(null);}}}/><span>g</span></div>
  {invalid&&<span className="micron-inline-error" role="alert">Invalid mass</span>}
 </div>;
}
function IntegratedLedger({ranges,rows,onChange,onRemoveAperture}:{ranges:SizeRange[];rows:RecordedFraction[];onChange:(rows:RecordedFraction[])=>void;onRemoveAperture:(n:number)=>void}){
 const grouped=useMemo(()=>groupRecordedFractions(ranges,rows),[ranges,rows]);
 const accounting=useMemo(()=>summarizeFractions(rows),[rows]);
 const [external,setExternal]=useState(false);
 const [lower,setLower]=useState(''),[upper,setUpper]=useState(''),[mass,setMass]=useState(''),[open,setOpen]=useState(false),[error,setError]=useState('');
 const [editing,setEditing]=useState<string|null>(null);
 const id=useId();
 const full=rows.length>=MAX_FRACTIONS;
 function patchRow(row:RecordedFraction,patch:Partial<RecordedFraction>){onChange(rows.map(r=>r.id===row.id?{...r,...patch}:r));}
 function create(range:SizeRange,massG:number|null,included=false){
  if(full){setError('Record limit reached.');return;}
  onChange([...rows,{...range,id:crypto.randomUUID().replaceAll('-','').slice(0,24),massG,included}]);setError('');
 }
 function resetForm(){setLower('');setUpper('');setMass('');setOpen(false);setEditing(null);setError('');}
 function saveExternal(){
  const lo=parseFractionMass(lower),hi=open?null:parseFractionMass(upper),m=mass.trim()?parseFractionMass(mass):null;
  if(lo===null||(!open&&hi===null)||!validRange({lower:lo,upper:hi})||(mass.trim()&&m===null)){setError('Enter valid bounds and a nonnegative mass, or leave mass blank.');return;}
  const row=rows.find(r=>r.id===editing);
  if(row)patchRow(row,{lower:lo,upper:hi,massG:m});
  else {if(full){setError('Record limit reached.');return;}create({lower:lo,upper:hi},m);}
  resetForm();setExternal(false);
 }
 function editExternal(row:RecordedFraction){setExternal(true);setEditing(row.id);setLower(String(row.lower));setUpper(row.upper===null?'':String(row.upper));setOpen(row.upper===null);setMass(row.massG===null?'':String(row.massG));setError('');}
 function controls(range:SizeRange,row?:RecordedFraction,primary=false){
  const share=row?accounting.shares.find(s=>s.id===row.id)?.share??null:null;
  return <div className="micron-inline-controls" key={primary?'primary':row?.id??'empty'}>
   <InlineMass primary={primary} key={primary?rangeKey(range):row?.id??rangeKey(range)} range={range} row={row} disabled={!row&&full} onCommit={massG=>row?patchRow(row,{massG}):create(range,massG)}/>
   <span className="micron-inline-share" title="Share of all entered masses">{share===null?'—':pct(share)}</span>
   <button className="micron-icon-button micron-blend-toggle" type="button" title="Include in combined range summary" aria-label={'Include '+rangeLabel(range)+(row&&!primary?' ('+row.id+')':'')+' in blend summary'} aria-pressed={row?.included??false} disabled={!row&&full} onClick={()=>row?patchRow(row,{included:!row.included}):create(range,null,true)}>{row?.included?<Check size={14}/>:<Combine size={14}/>}</button>
   {row?<button className="micron-icon-button" type="button" title="Remove recorded measurement" aria-label={'Remove recorded mass '+rangeLabel(range)+' ('+row.id+')'} onClick={()=>{onChange(rows.filter(r=>r.id!==row.id));if(editing===row.id){resetForm();setExternal(false);}}}><X size={13}/></button>:<span className="micron-inline-spacer"/>}
  </div>;
 }
 return <section className="micron-integrated-ledger" aria-label="Aperture order and fraction ledger">
  <div className="micron-input-head"><span className="micron-input-icon"><Scale size={15}/></span><div><strong>Aperture order &amp; recorded masses</strong><small>Enter measured mass in its corresponding interval</small></div><span className="metadata-badge">{rows.length} / {MAX_FRACTIONS}</span></div>
  {ranges.length>0&&<div className="micron-ledger-column-head"><span>Nominal interval</span><span>Mass (g)</span><span>Share</span><span title="Include in combined range summary"><Combine size={13}/></span><span/></div>}
  <div className="micron-stack micron-integrated-stack">
   {ranges.map((range,index)=>{
    const matched=grouped.groups.get(rangeKey(range))??[];
    return <div className="micron-stack-row micron-integrated-row" key={rangeKey(range)} style={colorStyle(range.lower)}>
     <div className="micron-integrated-identity"><span className="micron-stack-index">{String(index+1).padStart(2,'0')}</span>{range.lower===0?<ScanLine size={18}/>:<Mesh size={range.lower}/>}
      <div className="micron-stack-copy"><strong>{range.lower===0?'Pass-through':<>{fmt(range.lower)} <small>µm</small></>}</strong><RangeBadge range={range}/></div>
      {range.lower!==0&&<button type="button" className="micron-icon-button" title="Remove aperture, retain recorded masses" aria-label={'Remove '+fmt(range.lower)+' micron bag'} onClick={()=>onRemoveAperture(range.lower)}><X size={14}/></button>}
     </div>
     <div className="micron-integrated-measurements">{(matched.length?matched:[undefined]).map((row,i)=>controls(range,row,i===0))}
      {matched.length>1&&<span className="micron-caption">{matched.length} independent records for this interval</span>}
     </div>
     <BandChips range={range}/>
    </div>;
   })}
  </div>
  {!ranges.length&&<p className="micron-caption micron-ledger-empty">Select aperture labels to show their nominal intervals and inline measurement fields.</p>}
  {grouped.detached.length>0&&<section className="micron-detached"><div className="micron-detached-heading"><strong>Other recorded intervals</strong><span className="metadata-badge">{grouped.detached.length}</span></div><p className="micron-caption">Original bounds preserved. These entries do not match a current interval.</p>
   {grouped.detached.map(row=><div className="micron-detached-row" key={row.id} style={colorStyle(row.lower)}><button className="micron-fraction-edit" type="button" title="Edit external interval" aria-label={'Edit interval '+rangeLabel(row)} onClick={()=>editExternal(row)}><strong>{rangeLabel(row)}</strong><small>Independent record</small></button>{controls(row,row)}</div>)}
  </section>}
  <div className="micron-ledger-footer"><span className="micron-caption">Blank = unknown. Enter or leave a field to save.</span><button type="button" className="micron-secondary" aria-expanded={external} disabled={full&&!editing} onClick={()=>{resetForm();setExternal(!external);}}><Plus size={13}/> External fraction</button></div>
  {external&&<form className="micron-fraction-form" onSubmit={e=>{e.preventDefault();saveExternal();}}>
   <strong>{editing?'Edit independent interval':'Add external fraction'}</strong>
   <div className="micron-form-grid"><label htmlFor={id+'-lower'}>Lower (µm)<input id={id+'-lower'} inputMode="decimal" value={lower} onChange={e=>setLower(e.target.value)} placeholder="Lower bound"/></label><label htmlFor={id+'-upper'}>Upper (µm)<input id={id+'-upper'} disabled={open} inputMode="decimal" value={upper} onChange={e=>setUpper(e.target.value)} placeholder="Upper bound"/></label><label htmlFor={id+'-mass'}>Mass (g)<input id={id+'-mass'} inputMode="decimal" value={mass} onChange={e=>setMass(e.target.value)} placeholder="Unknown"/></label></div>
   <label className="micron-check"><input type="checkbox" checked={open} onChange={e=>setOpen(e.target.checked)}/> Unbounded upper interval</label>
   {error&&<p className="field-error" role="alert">{error}</p>}
   <div className="micron-form-actions"><button type="button" className="micron-secondary" onClick={()=>{resetForm();setExternal(false);}}>Cancel</button><button type="submit" className="micron-secondary"><Plus size={13}/>{editing?'Save changes':'Add fraction'}</button></div>
  </form>}
 </section>;
}
export function MicronWorkbench(){
 const ws=useCalculatorWorkspace('micron-calculator',MICRON_DEFAULTS),s=ws.values;
 const sizes=useMemo(()=>parseApertures(s.micronBags)??[],[s.micronBags]);
 const rows=useMemo(()=>parseRecordedFractions(s.micronFractions)??[],[s.micronFractions]);
 const model=useMemo(()=>nominalStack(sizes)!,[sizes]);
 const accounting=useMemo(()=>summarizeFractions(rows),[rows]);
 const [custom,setCustom]=useState(''),[error,setError]=useState('');
 const [customOpen,setCustomOpen]=useState(false);
 const inputId=useId();
 const customTrigger=useRef<HTMLButtonElement>(null);
 const closeCustom=()=>{setCustomOpen(false);setError('');setCustom('');customTrigger.current?.focus({preventScroll:true});};
 const customSizes=sizes.filter(n=>!APERTURE_PALETTE.some(b=>b.size===n));
 const update=(next:number[])=>{ws.setField('micronBags',next.slice().sort((a,b)=>b-a).join(','));setError('');};
 const toggle=(n:number)=>{
  if(sizes.includes(n))update(sizes.filter(v=>v!==n));
  else if(sizes.length<MAX_MICRON_BOUNDARIES)update([...sizes,n]);
  else setError('Maximum number of apertures reached.');
 };
 const add=()=>{
  const values=parseApertures(custom);
  if(!values||values.length!==1||!/^\s*(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?\s*$/i.test(custom)){setError('Enter one valid aperture in micrometers.');return;}
  if(sizes.includes(values[0])){setError('This aperture is already selected.');return;}
  if(sizes.length>=MAX_MICRON_BOUNDARIES){setError('Maximum number of apertures reached.');return;}
  update([...sizes,values[0]]);closeCustom();
 };
 const result=sizes.length||rows.length?sizes.length+' apertures · '+rows.length+' fractions · '+massLabel(accounting.total)+' recorded':null;
 const summary=<><FractionSummary rows={rows}/><BlendSummary rows={rows}/></>;
 const changeRows=(next:RecordedFraction[])=>ws.setField("micronFractions",JSON.stringify(next));
 return <CalculatorStudio name="Micron calculator" category="Tracking & instruments" summary="Nominal size ranges and recorded fraction accounting"
  label="Recorded fraction mass" value={result?fmt(accounting.total):null} unit="g" note="Sum of entered independent masses. Nominal labels do not establish actual size distributions."
  metrics={[{label:'Selected apertures',value:String(sizes.length)},{label:'Recorded fractions',value:String(rows.length)},{label:'Selected mass',value:fmt(accounting.selectedMass),unit:'g'},{label:'Unweighed records',value:String(accounting.unweighed)}]}
  overviewExtra={<div className="micron-overview">
   {rows.length>0?summary:<div className="micron-empty"><Scale size={26}/><strong>No recorded masses</strong><span>Enter measured masses directly beside the corresponding intervals.</span></div>}
  </div>}
  input={<Panel title="Micron workspace" detail="Aperture diagram and inline recorded masses" action={<WorkspaceActions onReset={()=>{ws.reset();setError('');setCustom('');setCustomOpen(false);}} shareUrl={ws.shareUrl} tool="Micron calculator" result={result}/>}>
   <div className="micron-workbench input-stack">
    <div className="micron-input-head"><span className="micron-input-icon"><Layers size={15}/></span><div><strong>Reference apertures</strong><small>Color-coded nominal sizes</small></div><span className="metadata-badge">{sizes.length} selected</span></div>
    <div className="micron-bag-grid">{APERTURE_PALETTE.map(b=><button type="button" className="micron-aperture-card" key={b.size} aria-label={b.size+' micron bag'} aria-pressed={sizes.includes(b.size)} style={colorStyle(b.size)} onClick={()=>toggle(b.size)}><Mesh size={b.size}/><span className="micron-aperture-value"><strong>{b.size}</strong><small>µm</small></span><span className="micron-bag-check" aria-hidden="true">{sizes.includes(b.size)&&<Check size={13}/>}</span></button>)}
     {customSizes.map(n=><button type="button" className="micron-aperture-card micron-user-aperture" key={n} aria-label={'Remove custom '+n+' micron bag'} aria-pressed="true" title="Remove custom aperture" style={colorStyle(n)} onClick={()=>toggle(n)}><Mesh size={n}/><span className="micron-aperture-value"><strong>{fmt(n)}</strong><small>µm · Custom</small></span><span className="micron-bag-check" aria-hidden="true"><Check size={13}/></span></button>)}
     <button ref={customTrigger} type="button" className="micron-custom-card" aria-label="Custom aperture" aria-expanded={customOpen} aria-controls={customOpen?inputId+'-custom-panel':undefined} onClick={()=>{if(customOpen)closeCustom();else{setCustomOpen(true);setError('');}}}>
      <span className="micron-custom-glyph" aria-hidden="true">{customOpen?<X size={19}/>:<Plus size={19}/>}</span><span className="micron-custom-copy"><strong>Custom</strong><small>{customOpen?'Close editor':'Add size'}</small></span>
     </button>
    </div>
    {customOpen&&<section className="micron-input-card micron-custom-panel" id={inputId+'-custom-panel'} aria-label="Custom aperture editor" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeCustom();}}}>
     <div className="micron-custom-heading"><span className="micron-custom-heading-icon"><Plus size={14}/></span><div><strong>Custom aperture</strong><small>Enter a nominal size in micrometers.</small></div><span className="metadata-badge">µm</span></div>
     <form className="micron-custom" onSubmit={e=>{e.preventDefault();add();}}><label htmlFor={inputId} className="sr-only">Custom micron aperture</label><div className="micron-custom-field"><input autoFocus id={inputId} inputMode="decimal" maxLength={20} value={custom} onChange={e=>{setCustom(e.target.value);setError('');}} aria-invalid={Boolean(error)} aria-describedby={error?inputId+'-custom-error':undefined} placeholder="Enter size"/><span>µm</span></div><button type="button" className="micron-secondary micron-custom-cancel" aria-label="Close custom aperture" onClick={closeCustom}>Cancel</button><button type="submit" className="micron-secondary micron-custom-add" disabled={!custom.trim()}><Plus size={14}/> Add</button></form>
     {error&&<p className="field-error" id={inputId+'-custom-error'} role="alert">{error}</p>}
    </section>}
    {!customOpen&&error&&<p className="field-error" role="alert">{error}</p>}
    <IntegratedLedger ranges={sizes.length?[...model.ranges,model.passThrough]:[]} rows={rows} onChange={changeRows} onRemoveAperture={toggle}/>
    <div className="micron-method-note"><CircleHelp size={15}/><span>Colors identify nominal sizes, not material grade. Recorded fraction bounds remain unchanged when the diagram is edited.</span></div>
   </div>
  </Panel>}
  output={<Panel title="Micron breakdown" detail="Geometric intervals and independently measured inventory"><BreakdownGrid>
    <BreakdownCard title="Nominal aperture diagram" kind="data" wide><Stack ranges={model.ranges} pass={model.passThrough}/></BreakdownCard>
    <BreakdownCard title="Fraction accounting" kind="balance" wide><FractionSummary rows={rows}/></BreakdownCard>
    <BreakdownCard title="Combined nominal ranges" kind="composition" wide><BlendSummary rows={rows}/></BreakdownCard>
    <BreakdownNotes><Notice>Nominal intervals are lower-inclusive and upper-exclusive. No chemical identity, material quality, separation efficiency or process settings are inferred.</Notice></BreakdownNotes>
   </BreakdownGrid></Panel>}/>;
}
