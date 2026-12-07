import { useState } from 'react';
import { Activity, AlertCircle, ArrowRight, Check, ChevronDown, Clock3, FlaskConical, Info, Pause, Play, RotateCcw, Save, Settings2, SlidersHorizontal } from 'lucide-react';
import { NumberField } from './NumberField';
import { Selector } from './ui';
import { CannabinoidSelector } from './CannabinoidSelector';
import { cannabinoidChemistry, DEFAULT_ACID_CANNABINOID, isAcidCannabinoid, type AcidCannabinoid } from '../lib/cannabinoids';
import { formatNumber, parseAmount, type TrackerConfig, type TrackerSetup, type TrackerSnapshot } from '../lib/decarb';
import { FRESH_TRACKER_FIELDS, type TrackerSession } from '../lib/trackerSessions';
import { useTrackerSessions } from '../lib/useTrackerSessions';
import { MAX_TRACKER_READINGS } from '../lib/workspacePayload';
import './TrackerDashboard.css';

type SessionStore = ReturnType<typeof useTrackerSessions>;
type TrackerMode = 'baseline' | 'manual' | 'percentage';

interface Props {
  ws: SessionStore;
  session: TrackerSession | null;
  cfg: TrackerConfig | null;
  setup: TrackerSetup | null;
  latestSnapshot: TrackerSnapshot | null;
  latestWeightG: number | null;
  currentSnapshot: TrackerSnapshot | null;
  isTracking: boolean;
  mode: TrackerMode;
  locked: boolean;
  readingCount: number;
  onStart: () => void;
  onReading: () => void;
  onReadings: () => void;
  onAnalysis: () => void;
}

export function TrackerDashboard({
  ws, session, cfg, setup, latestSnapshot, latestWeightG, currentSnapshot,
  isTracking, mode, locked, readingCount, onStart, onReading, onReadings, onAnalysis,
}: Props) {
  const [showBaseline, setShowBaseline] = useState(false);
  const fields = session?.fields ?? FRESH_TRACKER_FIELDS;
  const acidId: AcidCannabinoid = isAcidCannabinoid(fields.cannabinoid) ? fields.cannabinoid : DEFAULT_ACID_CANNABINOID;
  const chemistry = cannabinoidChemistry(acidId);
  const acid = parseAmount(fields.thca);
  const start = parseAmount(fields.startWeight);
  const current = parseAmount(fields.current);
  const tare = parseAmount(fields.tare);
  const other = parseAmount(fields.other);
  const sample = parseAmount(fields.totalContent);
  const acidPct = parseAmount(fields.acidPercent, {max:100});
  const otherPct = parseAmount(fields.otherPercent, {max:100});
  const resolution = parseAmount(fields.scaleResolution,{min:0.000001,max:100});
  const temp = fields.measurementTempC.trim()==='' ? {value:null,error:null} : parseAmount(fields.measurementTempC,{max:500});
  const hasCurrent = isTracking && fields.current.trim() !== '';
  const preview = hasCurrent;
  const shown = preview ? currentSnapshot : latestSnapshot;
  const outside = preview ? current.value !== null && !currentSnapshot : latestWeightG !== null && !latestSnapshot;
  const status = session?.status ?? 'draft';
  const quick = mode === 'baseline';
  const canRecord = isTracking && current.value !== null && current.value > 0 && readingCount < MAX_TRACKER_READINGS;
  const currentPercent = shown ? formatNumber(shown.completion,1) : '–';
  const fiftyWeight = setup ? setup.initialTotalG-setup.expectedCo2LossG*0.5 : null;
  const theoreticalEnd = setup ? setup.initialTotalG-setup.expectedCo2LossG : null;

  function setAcidPercent(value: string) {
    const num = Number(value);
    if(fields.autoBalance==='yes' && value.trim()!=='' && Number.isFinite(num) && num>=0 && num<=100) {
      ws.updateFields({acidPercent:value,otherPercent:String(100-num)});
    } else ws.setField('acidPercent',value);
  }

  return (
    <section className="tracker-dashboard" role="tabpanel" id="tracker-panel-dashboard"
      aria-labelledby="tracker-tab-dashboard" data-session-status={status}>
      <div className="tracker-dashboard-board">
        <div className="tracker-dashboard-entry">
          <div className="tracker-dashboard-panel-heading">
            <div className="tracker-dashboard-panel-icon"><SlidersHorizontal size={18} strokeWidth={1.8} aria-hidden="true"/></div>
            <div className="tracker-dashboard-panel-title">
              <h2>{status==='draft'?'Session setup':isTracking?'Add measurement':status==='paused'?'Session paused':'Session finished'}</h2>
              <p>{status==='draft'?'Enter your measured starting values':isTracking?'Weigh the same complete setup':'Your previous readings are preserved'}</p>
            </div>
            <span className="tracker-dashboard-state" data-status={status}>
              <span aria-hidden="true"/>{status==='draft'?'Not started':status==='running'?'Recording':status==='paused'?'Paused':'Complete'}
            </span>
          </div>

          {status==='draft' ? <div className="tracker-dashboard-controls">
            <div className="tracker-dashboard-method" role="group" aria-label="Setup method">
              <button type="button" aria-pressed={quick}
                onClick={()=>ws.setField('trackerMode','baseline')}>Quick</button>
              <button type="button" aria-pressed={!quick}
                onClick={()=>ws.setField('trackerMode',mode==='percentage'?'percentage':'manual')}>Detailed</button>
            </div>
            <CannabinoidSelector value={acidId} onChange={value=>ws.setField('cannabinoid',value)} disabled={locked} context="tracker"/>
            {quick ? <>
              <div className="tracker-dashboard-fields">
                <NumberField id="tracker-thca" label={chemistry.acid+' mass'} suffix="g" value={fields.thca}
                  hint={chemistry.acid+' content, not container weight'}
                  error={fields.thca.trim()?acid.error:null} onChange={value=>ws.setField('thca',value)}/>
                <NumberField id="tracker-start-weight" label="Starting scale weight" suffix="g" value={fields.startWeight}
                  hint="Container + lid + sample"
                  error={fields.startWeight.trim()?start.error:null}
                  onChange={value=>ws.setField('startWeight',value)}/>
              </div>
              {acid.value !== null && start.value !== null && start.value < acid.value &&
                <p role="alert" className="tracker-dashboard-validation"><AlertCircle size={15}/>
                  Starting scale weight cannot be less than {chemistry.acid} mass.</p>}
              <div className="tracker-dashboard-guidance">
                <Info size={15} strokeWidth={1.7} aria-hidden="true"/>
                <span>Use the actual scale weight. Don't subtract the container.</span>
              </div>
            </> : <>
              <Selector label="Material definition" value={mode}
                onChange={value=>ws.setField('trackerMode',value)}
                options={[{value:'manual',label:'Known masses'},{value:'percentage',label:'Lab '+chemistry.acid+' %'}]}/>
              {mode==='manual' ? <div className="tracker-dashboard-fields">
                <NumberField id="tracker-tare" label="Empty container + lid" suffix="g"
                  value={fields.tare} onChange={value=>ws.setField('tare',value)}
                  error={fields.tare.trim()?tare.error:null}/>
                <NumberField id="tracker-thca" label="THCa mass" suffix="g"
                  value={fields.thca} onChange={value=>ws.setField('thca',value)}
                  error={fields.thca.trim()?acid.error:null}/>
                <div className="tracker-dashboard-full">
                  <NumberField id="tracker-other" label="Other nonvolatile sample material" suffix="g"
                    value={fields.other} onChange={value=>ws.setField('other',value)}
                    error={fields.other.trim()?other.error:null}/>
                </div>
              </div> : <div className="tracker-dashboard-fields">
                <NumberField id="tracker-tare-pct" label="Empty container + lid" suffix="g"
                  value={fields.tare} onChange={value=>ws.setField('tare',value)}
                  error={fields.tare.trim()?tare.error:null}/>
                <NumberField id="tracker-total-content" label="Total sample mass" suffix="g"
                  value={fields.totalContent} onChange={value=>ws.setField('totalContent',value)}
                  error={fields.totalContent.trim()?sample.error:null}/>
                <NumberField id="tracker-acid-pct" label={chemistry.acid+' in sample'} suffix="%"
                  value={fields.acidPercent} onChange={setAcidPercent} max={100}
                  error={fields.acidPercent.trim()?acidPct.error:null}/>
                {fields.autoBalance==='no' && <NumberField id="tracker-other-pct" label="Other material" suffix="%"
                  value={fields.otherPercent} onChange={value=>ws.setField('otherPercent',value)} max={100}
                  error={fields.otherPercent.trim()?otherPct.error:null}/>}
                <label className="tracker-dashboard-checkbox tracker-dashboard-full">
                  <input type="checkbox" checked={fields.autoBalance==='yes'}
                    onChange={event=>ws.updateFields(event.target.checked
                      ? {autoBalance:'yes',otherPercent:String(100-(acidPct.value??0))}
                      : {autoBalance:'no'})}/>
                  Auto-calculate remaining percentage
                </label>
              </div>}
            </>}
            <button type="button" className="tracker-dashboard-primary"
              disabled={!cfg||!setup||!ws.ready}
              onClick={onStart}><Play size={16} fill="currentColor" strokeWidth={1.5}/> Start tracking <ArrowRight size={17}/></button>
            <div className="tracker-dashboard-action-note">
              {cfg && setup ? 'Starting reference ready. Measurements will save automatically.' :
                'Enter your starting measurements to begin.'}
            </div>
          </div> : isTracking ? <div className="tracker-dashboard-controls">
            <div className="tracker-dashboard-fields tracker-dashboard-reading">
              <NumberField id="tracker-measurement" label="Weight shown on the scale" suffix="g"
                value={fields.current} prominent onChange={value=>ws.setField('current',value)}
                error={fields.current.trim()?current.error:null}/>
            </div>
            <button type="button" className="tracker-dashboard-primary"
              disabled={!canRecord} onClick={onReading}>
              <Save size={16}/> Save weight <ArrowRight size={17}/>
            </button>
            {hasCurrent && currentSnapshot && <div className="tracker-dashboard-preview">
              Preview: <strong>{formatNumber(currentSnapshot.completion,1)}%</strong> apparent progress
              <span>Save the reading to add it to your log.</span>
            </div>}
            {outside && <p role="alert" className="tracker-dashboard-validation">
              <AlertCircle size={15}/> Outside the CO2-only model. You can save the raw weight; no percentage will be assigned.</p>}
            <details className="tracker-dashboard-optional">
              <summary><Settings2 size={15}/> Temperature & note (optional) <ChevronDown size={15}/></summary>
              <div className="tracker-dashboard-optional-fields">
                <NumberField id="tracker-observed-temp" label="Temperature" suffix="°C"
                  value={fields.measurementTempC} max={500} onChange={value=>ws.setField('measurementTempC',value)}
                  error={fields.measurementTempC.trim()?temp.error:null}/>
                <label className="tracker-text-field">Note
                  <input type="text" maxLength={300} value={fields.measurementNote}
                    onChange={event=>ws.setField('measurementNote',event.target.value)}/>
                </label>
                {temp.error && <span className="tracker-dashboard-action-note">Invalid optional temperature will not be saved.</span>}
              </div>
            </details>
            <div className="tracker-dashboard-secondary-actions">
              <button type="button" onClick={ws.pause}><Pause size={14}/> Pause</button>
              {readingCount>0 && <button type="button" onClick={ws.complete}><Check size={14}/> End session</button>}
            </div>
          </div> : <div className="tracker-dashboard-controls tracker-dashboard-idle">
            <p>{status==='paused'?'Resume when you are ready to record another weight.':'All readings remain available in your session log.'}</p>
            <button type="button" className="tracker-dashboard-primary"
              onClick={status==='completed'?ws.reopen:ws.start} disabled={!cfg||!ws.ready}>
              {status==='completed'?<RotateCcw size={16}/>:<Play size={16}/>}
              {status==='completed'?'Reopen session':'Resume tracking'} <ArrowRight size={17}/>
            </button>
          </div>}

          <div className="tracker-dashboard-entry-bottom">
            {locked && <div className="tracker-dashboard-baseline-summary">
              <span>Session baseline</span>
              <strong>{cfg?formatNumber(cfg.thcaG,3)+' g '+chemistry.acid:'–'} <i>·</i> {setup?formatNumber(setup.initialTotalG,3)+' g starting scale':'–'}</strong>
              <button type="button" onClick={()=>setShowBaseline(!showBaseline)} aria-expanded={showBaseline}
                aria-label={showBaseline?'Hide baseline details':'Show baseline details'}>
                <ChevronDown size={15}/>
              </button>
            </div>}
            {locked && showBaseline && <div className="tracker-dashboard-baseline-readout">
              {mode==='baseline' ? <><span>{chemistry.acid}: {fields.thca} g</span><span>Starting scale: {fields.startWeight} g</span></> :
                <><span>Container tare: {fields.tare} g</span><span>{chemistry.acid}: {cfg?.thcaG ?? '–'} g</span>
                  <span>Other material: {cfg?.otherG ?? '–'} g</span></>}
              <span>This baseline cannot be edited after tracking starts.</span>
            </div>}
            <details className="tracker-dashboard-optional tracker-dashboard-session-details">
              <summary><Settings2 size={15}/> Session details <ChevronDown size={15}/></summary>
              <div className="tracker-dashboard-optional-fields">
                <label className="tracker-text-field">Session name
                  <input type="text" maxLength={120} value={session?.title??''}
                    disabled={!ws.ready} onChange={event=>ws.updateActive({title:event.target.value})}/>
                </label>
                <label className="tracker-text-field">Session notes
                  <textarea rows={2} maxLength={4000} value={session?.notes??''}
                    disabled={!ws.ready} onChange={event=>ws.updateActive({notes:event.target.value})}/>
                </label>
                <fieldset className="tracker-dashboard-readability" disabled={locked}>
                  <NumberField id="tracker-resolution" label="Scale readability" value={fields.scaleResolution}
                    suffix="g" min={0.000001} max={100}
                    onChange={value=>ws.setField('scaleResolution',value)}
                    error={fields.scaleResolution.trim()?resolution.error:null}/>
                </fieldset>
              </div>
            </details>
          </div>
        </div>

        <aside className="tracker-dashboard-model" aria-label="Weight-loss model">
          <div className="tracker-dashboard-model-header">
            <div className="tracker-dashboard-model-title">
              <Activity size={17} strokeWidth={1.75} aria-hidden="true"/>
              <h2>{chemistry.acid} → {chemistry.neutral} model</h2>
            </div>
            <span className="tracker-dashboard-model-state" data-state={preview?'preview':shown?'measured':outside?'invalid':'awaiting'}>
              {preview?'Preview':shown?'Calculated':outside?'Out of range':setup?'Ready':'Needs setup'}
            </span>
          </div>
          <div className="tracker-dashboard-figure">
            <div className="tracker-dashboard-figure-label">Apparent progress</div>
            <div className="tracker-dashboard-figure-value" data-empty={!shown} aria-live="polite" aria-atomic="true">
              <output>{currentPercent}</output>{shown&&<span>%</span>}
            </div>
            <p>{shown ? (preview?'Based on unsaved scale weight':'From your last saved weight')
              : outside?'This reading is outside the CO2-only model'
                : setup?'Waiting for the first scale reading':'Enter starting weights to activate the model'}</p>
          </div>
          <div className="tracker-dashboard-progress" aria-label="Theoretical CO2 release progress">
            {shown ? <div className="tracker-dashboard-progress-rail" role="progressbar"
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown.completion}
                aria-label="Apparent weight-loss progress">
              <span style={{width:shown.completion+'%'}}/>
            </div> : <div className="tracker-dashboard-progress-rail tracker-dashboard-progress-empty"><span/></div>}
            <div className="tracker-dashboard-progress-ticks"><span>0%</span><span>50%</span><span>100%</span></div>
          </div>
          <div className="tracker-dashboard-model-metrics">
            <div>
              <span>Starting weight</span>
              <strong>{setup?formatNumber(setup.initialTotalG,4):'–'} <small>{setup?'g':''}</small></strong>
            </div>
            <div>
              <span>Max. CO2 loss</span>
              <strong>{setup?formatNumber(setup.expectedCo2LossG,4):'–'} <small>{setup?'g':''}</small></strong>
            </div>
            <div>
              <span>50% reference</span>
              <strong>{fiftyWeight===null?'–':formatNumber(fiftyWeight,4)} <small>{fiftyWeight===null?'':'g'}</small></strong>
            </div>
            <div>
              <span>{preview?'Entered weight':'Latest saved weight'}</span>
              <strong>{preview&&current.value!==null?formatNumber(current.value,4):
                latestWeightG===null?'–':formatNumber(latestWeightG,4)} <small>{preview||latestWeightG!==null?'g':''}</small></strong>
            </div>
          </div>
          {setup && theoreticalEnd !== null && <div className="tracker-dashboard-model-bound">
            <span>100% theoretical endpoint</span>
            <strong>{formatNumber(theoreticalEnd,4)} g</strong>
          </div>}
          <div className="tracker-dashboard-disclaimer">
            <Info size={15} strokeWidth={1.7} aria-hidden="true"/>
            <span>Weight-loss estimate, not a chemical assay. Other volatile losses may change the result.</span>
          </div>
        </aside>
      </div>

      <div className="tracker-dashboard-foot">
        <div><Clock3 size={15} aria-hidden="true"/><strong>{readingCount}</strong> saved {readingCount===1?'reading':'readings'}</div>
        <button type="button" onClick={onReadings}>View readings <ArrowRight size={15}/></button>
        <button type="button" onClick={onAnalysis}><FlaskConical size={15}/> Advanced analysis <ArrowRight size={15}/></button>
      </div>
    </section>
  );
}
