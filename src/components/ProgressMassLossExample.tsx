import { useId, useState } from 'react';
import { Activity, Calculator, Info, RotateCcw } from 'lucide-react';
import { formatNumber, parseAmount, trackerSetup, trackerSnapshot } from '../lib/decarb';
import './ProgressMassLossExample.css';

const EXAMPLE_THCA = '10';
const EXAMPLE_LOSS = '0.614';
const PRESETS = [0, 25, 50, 75, 100] as const;

/**
 * Interactive reading companion for the progress-tracking research article.
 * Use trackerSetup/trackerSnapshot so the article and real session tracker
 * share exactly one physical interpretation, validation policy and precision.
 * This is not a replacement for a saved, time-series tracker session.
 */
export function ProgressMassLossExample() {
  const id = useId();
  const [thcaText, setThcaText] = useState(EXAMPLE_THCA);
  const [lossText, setLossText] = useState(EXAMPLE_LOSS);

  const thca = parseAmount(thcaText, { min: 0.000001 });
  const loss = parseAmount(lossText);
  const cfg = thca.value !== null && thca.value > 0
    ? { tareG: 0, thcaG: thca.value, otherG: 0 }
    : null;
  const setup = cfg ? trackerSetup(cfg) : null;
  const expectedLoss = setup?.expectedCo2LossG ?? null;
  const withinModel = cfg && setup && loss.value !== null
    ? trackerSnapshot(setup.initialTotalG - loss.value, cfg, setup)
    : null;
  const completion = withinModel?.completion ?? null;
  const error = thca.error ?? (thca.value === 0 ? 'Starting THCa must be greater than zero.' : null)
    ?? loss.error
    ?? (expectedLoss !== null && loss.value !== null && loss.value > expectedLoss
      ? 'Observed mass loss exceeds the maximum THCa-derived CO2. This reading cannot be explained by the CO2-only model.'
      : null);
  const setPreset = (percent: number) => {
    if (expectedLoss === null) return;
    const target = expectedLoss * percent / 100;
    if (target === 0) { setLossText('0'); return; }
    // Preserve ~8 significant decimal places without rounding a valid 100%
    // milestone *above* the canonical CO2 maximum (which the tracker rejects).
    const places = Math.max(0, Math.min(14, 7 - Math.floor(Math.log10(target))));
    const scale = 10 ** places;
    const conservative = Math.min(target, Math.floor(target * scale) / scale);
    setLossText(String(conservative));
  };
  const reset = () => {
    setThcaText(EXAMPLE_THCA);
    setLossText(EXAMPLE_LOSS);
  };

  return (
    <section className="progress-example" aria-label="Interactive CO2 mass-loss progress model">
      <header className="progress-example-header">
        <div className="progress-example-title">
          <span className="progress-example-symbol"><Calculator size={17} aria-hidden="true"/></span>
          <div><strong>Mass-loss progress</strong><small>Live stoichiometric model</small></div>
        </div>
        <button type="button" className="progress-example-reset" onClick={reset}
          title="Restore the 10 g example"><RotateCcw size={13} aria-hidden="true"/> Reset</button>
      </header>
      <div className="progress-example-body">
        <div className="progress-example-inputs">
          <div className="progress-example-field">
            <label htmlFor={id + '-acid'}>Starting THCa mass <span>g</span></label>
            <input id={id + '-acid'} inputMode="decimal" type="text" value={thcaText}
              onChange={event => setThcaText(event.target.value)}
              aria-invalid={thca.error !== null || thca.value === 0}
              aria-describedby={id + '-mass-note'} spellCheck={false} autoComplete="off"/>
            <small id={id + '-mass-note'}>THCa content, not total sample weight</small>
          </div>
          <div className="progress-example-field">
            <label htmlFor={id + '-loss'}>Observed mass lost <span>g</span></label>
            <input id={id + '-loss'} inputMode="decimal" type="text" value={lossText}
              onChange={event => setLossText(event.target.value)}
              aria-invalid={loss.error !== null || (expectedLoss !== null && loss.value !== null && loss.value > expectedLoss)}
              aria-describedby={id + '-loss-note'} spellCheck={false} autoComplete="off"/>
            <small id={id + '-loss-note'}>Difference from the original scale reading</small>
          </div>
        </div>
        <div className="progress-example-presets" aria-label="Example progress milestones">
          <span>Simulate CO2 loss</span>
          <div>
            {PRESETS.map(percent =>
              <button type="button" key={percent} onClick={() => setPreset(percent)}
                disabled={expectedLoss === null} aria-label={'Simulate ' + percent + '% apparent conversion'}
                aria-pressed={completion !== null && Math.abs(completion - percent) < 0.0001}>
                {percent}%
              </button>
            )}
          </div>
        </div>
        <div className="progress-example-outcome">
          <div className="progress-example-value">
            <div className="progress-example-caption"><Activity size={13} aria-hidden="true"/> Apparent conversion</div>
            <output htmlFor={id + '-acid ' + id + '-loss'} aria-live="polite" aria-atomic="true">
              {completion === null ? '–' : completion.toFixed(1) + '%'}
            </output>
            <p>Observed mass loss ÷ maximum possible CO2 loss</p>
          </div>
          <div className="progress-example-facts">
            <div><span>Maximum CO2 at 100%</span><strong>{expectedLoss === null ? '–' : formatNumber(expectedLoss, 4) + ' g'}</strong></div>
            <div><span>Observed loss</span><strong>{loss.value === null ? '–' : formatNumber(loss.value, 4) + ' g'}</strong></div>
            <div><span>Modeled THCa remaining</span><strong>{withinModel === null ? '–' : formatNumber(withinModel.remainingThcaG, 4) + ' g'}</strong></div>
          </div>
        </div>
        {completion !== null && <div className="progress-example-scale"
          role="progressbar" aria-label="Apparent conversion based on CO2 loss"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion}>
          <div className="progress-example-track"><span style={{width: completion + '%'}}/></div>
          <div className="progress-example-scale-labels"><span>0%</span><span>50%</span><span>100%</span></div>
        </div>}
        {error && <p className="progress-example-error" role="alert">{error}</p>}
        <div className="progress-example-note">
          <Info size={14} aria-hidden="true"/>
          <span>Conditional CO2-only estimate. Water, solvent, terpenes, a changing vessel tare, or trapped CO2 invalidate the inference. Actual chemical conversion requires independent analysis.</span>
        </div>
      </div>
    </section>
  );
}
