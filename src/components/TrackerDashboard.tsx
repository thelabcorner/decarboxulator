import { MEASUREMENT_TERMS as T } from '../lib/measurementTerms';
import { FieldHelp } from './FieldHelp';
import { PROGRESS_HELP as H } from '../lib/progressTrackerHelp';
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
              <p>{status==='draft'?'Enter starting measurements':isTracking?'Weigh the same complete setup':'Your previous readings are preserved'}</p>
            </div>
            <span className="tracker-dashboard-state" data-status={status}>
              <span aria-hidden="true"/>{status==='draft'?'Not started':status==='running'?'Recording':status==='paused'?'Paused':'Complete'}
            </span>
          </div>

          {status==='draft' ? <div className="tracker-dashboard-controls">
            <div className="tracker-setup-method-row"><div className="tracker-dashboard-method" role="group" aria-label="Setup method">
              <button type="button" aria-pressed={quick}
                onClick={()=>ws.setField('trackerMode','baseline')}>Quick</button>
              <button type="button" aria-pressed={!quick}
                onClick={()=>ws.setField('trackerMode',mode==='percentage'?'percentage':'manual')}>Detailed</button>
            </div><FieldHelp label="Setup method">{quick?H.quick:H.detailed}</FieldHelp></div>
            <CannabinoidSelector value={acidId} onChange={value=>ws.setField('cannabinoid',value)} disabled={locked} context="tracker"/>
            {quick ? <>
              <div className="tracker-dashboard-fields">
                <NumberField id="tracker-thca" help={H.acidMass} label={chemistry.acid+' mass'} suffix="g" value={fields.thca}
                  hint={chemistry.acid+' only'}
                  error={fields.thca.trim()?acid.error:null} onChange={value=>ws.setField('thca',value)}/>
                <NumberField id="tracker-start-weight" help={H.startWeight} label={T.startingWeight.label} suffix="g" value={fields.startWeight}
                  hint="Tare + sample"
                  error={fields.startWeight.trim()?start.error:null}
                  onChange={value=>ws.setField('startWeight',value)}/>
              </div>
              {acid.value !== null && start.value !== null && start.value < acid.value &&
                <p role="alert" className="tracker-dashboard-validation"><AlertCircle size={15}/>
                  Starting scale weight cannot be less than {chemistry.acid} mass.</p>}
              <div className="tracker-dashboard-guidance">
                <Info size={15} strokeWidth={1.7} aria-hidden="true"/>
                <span>Tare is the empty vessel weight. Quick uses the loaded scale weight.</span>
              </div>
            </> : <>
              <Selector label="Material definition" help={H.materialDefinition} value={mode}
                onChange={value=>ws.setField('trackerMode',value)}
                options={[{value:'manual',label:'Known masses'},{value:'percentage',label:'Lab '+chemistry.acid+' %'}]}/>
              {mode==='manual' ? <div className="tracker-dashboard-fields">
                <NumberField id="tracker-tare" help={H.tare} label={T.tare.label} hint="Empty vessel + lid" suffix="g"
                  value={fields.tare} onChange={value=>ws.setField('tare',value)}
                  error={fields.tare.trim()?tare.error:null}/>
                <NumberField id="tracker-thca" help={H.acidMass} label={chemistry.acid+' mass'} suffix="g"
                  value={fields.thca} onChange={value=>ws.setField('thca',value)}
                  error={fields.thca.trim()?acid.error:null}/>
                <div className="tracker-dashboard-full">
                  <NumberField id="tracker-other" help={H.otherMass} label="Other sample mass" suffix="g"
                    value={fields.other} onChange={value=>ws.setField('other',value)}
                    error={fields.other.trim()?other.error:null}/>
                </div>
              </div> : <div className="tracker-dashboard-fields">
                <NumberField id="tracker-tare-pct" help={H.tare} label={T.tare.label} hint="Empty vessel + lid" suffix="g"
                  value={fields.tare} onChange={value=>ws.setField('tare',value)}
                  error={fields.tare.trim()?tare.error:null}/>
                <NumberField id="tracker-total-content" help={H.sampleMass} label={T.sampleMass.label} suffix="g"
                  value={fields.totalContent} onChange={value=>ws.setField('totalContent',value)}
                  error={fields.totalContent.trim()?sample.error:null}/>
                <NumberField id="tracker-acid-pct" help={H.acidPercent} label={chemistry.acid+' fraction'} suffix="%"
                  value={fields.acidPercent} onChange={setAcidPercent} max={100}
                  error={fields.acidPercent.trim()?acidPct.error:null}/>
                {fields.autoBalance==='no' && <NumberField id="tracker-other-pct" help={H.otherPercent} label="Other material" suffix="%"
                  value={fields.otherPercent} onChange={value=>ws.setField('otherPercent',value)} max={100}
                  error={fields.otherPercent.trim()?otherPct.error:null}/>}
                <div className="tracker-auto-balance-row tracker-dashboard-full"><label className="tracker-dashboard-checkbox">
                  <input type="checkbox" checked={fields.autoBalance==='yes'}
                    onChange={event=>ws.updateFields(event.target.checked
                      ? {autoBalance:'yes',otherPercent:String(100-(acidPct.value??0))}
                      : {autoBalance:'no'})}/>
                  Auto-calculate remaining percentage
                </label><FieldHelp label="Auto-calculate remaining percentage">{H.autoBalance}</FieldHelp></div>
              </div>}
            </>}
            <button type="button" className="tracker-dashboard-primary"
              disabled={!cfg||!setup||!ws.ready}
              onClick={onStart}><Play size={16} fill="currentColor" strokeWidth={1.5}/> Start tracking <ArrowRight size={17}/></button>
            <div className="tracker-dashboard-action-note">
              {cfg && setup ? 'Starting measurements ready.' :
                'Complete the required fields.'}
            </div>
          </div> : isTracking ? <div className="tracker-dashboard-controls">
            <div className="tracker-dashboard-fields tracker-dashboard-reading">
              <NumberField id="tracker-measurement" help={H.measurement} label={T.currentWeight.label} suffix="g"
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
                <NumberField id="tracker-observed-temp" help={H.temperature} label="Temperature" suffix="°C"
                  value={fields.measurementTempC} max={500} onChange={value=>ws.setField('measurementTempC',value)}
                  error={fields.measurementTempC.trim()?temp.error:null}/>
                <div className="tracker-help-text-field"><div className="tracker-help-caption">Note <FieldHelp label="Reading note">{H.note}</FieldHelp></div><label className="tracker-text-field sr-only" htmlFor="tracker-reading-note">Note</label>
                  <input id="tracker-reading-note" type="text" maxLength={300} value={fields.measurementNote}
                    onChange={event=>ws.setField('measurementNote',event.target.value)}/>
                </div>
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
              <span>Starting measurements</span>
              <strong>{cfg?formatNumber(cfg.thcaG,3)+' g '+chemistry.acid:'–'} <i>·</i> {setup?formatNumber(setup.initialTotalG,3)+' g starting scale weight':'–'}</strong>
              <button type="button" onClick={()=>setShowBaseline(!showBaseline)} aria-expanded={showBaseline}
                aria-label={showBaseline?'Hide starting measurements':'Show starting measurements'}>
                <ChevronDown size={15}/>
              </button>
            </div>}
            {locked && showBaseline && <div className="tracker-dashboard-baseline-readout">
              {mode==='baseline' ? <><span>{chemistry.acid}: {fields.thca} g</span><span>Starting scale weight: {fields.startWeight} g</span><span>Tare: not entered in Quick mode</span></> :
                <><span>Tare: {fields.tare} g</span><span>{chemistry.acid}: {cfg?.thcaG ?? '–'} g</span>
                  <span>Other sample mass: {cfg?.otherG ?? '–'} g</span></>}
              <span>Starting measurements are locked.</span>
            </div>}
            <details className="tracker-dashboard-optional tracker-dashboard-session-details">
              <summary><Settings2 size={15}/> Session details <span className="tracker-disclosure-caption">Name · notes · readability</span><ChevronDown size={15}/></summary>
              <div className="tracker-dashboard-optional-fields">
                <div className="tracker-help-text-field"><div className="tracker-help-caption">Session name <FieldHelp label="Session name">{H.sessionName}</FieldHelp></div><label className="sr-only" htmlFor="tracker-session-name">Session name</label>
                  <input id="tracker-session-name" type="text" maxLength={120} value={session?.title??''}
                    disabled={!ws.ready} onChange={event=>ws.updateActive({title:event.target.value})}/>
                </div>
                <div className="tracker-help-text-field"><div className="tracker-help-caption">Session notes <FieldHelp label="Session notes">{H.sessionNotes}</FieldHelp></div><label className="sr-only" htmlFor="tracker-session-notes">Session notes</label>
                  <textarea id="tracker-session-notes" rows={2} maxLength={4000} value={session?.notes??''}
                    disabled={!ws.ready} onChange={event=>ws.updateActive({notes:event.target.value})}/>
                </div>
                <fieldset className="tracker-dashboard-readability" disabled={locked}>
                  <NumberField id="tracker-resolution" help={H.readability} label={T.readability.label} value={fields.scaleResolution}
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
            <div className="tracker-dashboard-figure-label">Apparent progress <FieldHelp label="Apparent progress">{H.progress}</FieldHelp></div>
            <div className="tracker-dashboard-figure-value" data-empty={!shown} aria-live="polite" aria-atomic="true">
              <output>{currentPercent}</output>{shown&&<span>%</span>}
            </div>
            <p>{shown ? (preview?'Unsaved reading':'Latest saved reading')
              : outside?'This reading is outside the CO2-only model'
                : setup?'No saved reading yet':'Awaiting starting measurements'}</p>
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
              <span>Starting scale weight</span>
              <strong>{setup?formatNumber(setup.initialTotalG,4):'–'} <small>{setup?'g':''}</small></strong>
            </div>
            <div>
              <span>Max. CO2 loss <FieldHelp label="Max. CO2 loss">{H.maxLoss}</FieldHelp></span>
              <strong>{setup?formatNumber(setup.expectedCo2LossG,4):'–'} <small>{setup?'g':''}</small></strong>
            </div>
            <div>
              <span>50% reference <FieldHelp label="50% reference">{H.reference}</FieldHelp></span>
              <strong>{fiftyWeight===null?'–':formatNumber(fiftyWeight,4)} <small>{fiftyWeight===null?'':'g'}</small></strong>
            </div>
            <div>
              <span>{preview?'Entered weight':'Latest saved weight'}</span>
              <strong>{preview&&current.value!==null?formatNumber(current.value,4):
                latestWeightG===null?'–':formatNumber(latestWeightG,4)} <small>{preview||latestWeightG!==null?'g':''}</small></strong>
            </div>
          </div>
          {setup && theoreticalEnd !== null && <div className="tracker-dashboard-model-bound">
            <span>100% theoretical endpoint <FieldHelp label="100% theoretical endpoint">{H.reference}</FieldHelp></span>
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
