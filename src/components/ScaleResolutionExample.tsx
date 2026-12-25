import { useState } from 'react';
import { Activity, Info, RotateCcw, Ruler } from 'lucide-react';
import { formatNumber, parseAmount } from '../lib/decarb';
import { scaleResolution } from '../lib/instrumentResolution';
import './ScaleResolutionExample.css';

const DEFAULT_SAMPLE = '10';
const DEFAULT_ACID = '80';
const DEFAULT_INCREMENT = '0.01';
const DEFAULT_LOSS = '0.4911';
const INCREMENT_PRESETS = [0.1, 0.01, 0.001, 0.0001] as const;

/**
 * Reading interpreter for the scale-resolution research article.
 * Uses the shared scaleResolution quantization model, so the article and
 * the dedicated calculator agree on the CO2 budget and sensitivity.
 * The bound shown counts display rounding only, not accuracy or chemistry.
 */
export function ScaleResolutionExample() {
  const [sampleText, setSampleText] = useState(DEFAULT_SAMPLE);
  const [acidText, setAcidText] = useState(DEFAULT_ACID);
  const [incrementText, setIncrementText] = useState(DEFAULT_INCREMENT);
  const [lossText, setLossText] = useState(DEFAULT_LOSS);

  const sample = parseAmount(sampleText, { min: Number.MIN_VALUE });
  const acid = parseAmount(acidText, { min: Number.MIN_VALUE, max: 100 });
  const increment = parseAmount(incrementText, { min: Number.MIN_VALUE });
  const loss = parseAmount(lossText);
  const model = sample.value !== null && acid.value !== null
    ? scaleResolution({ sampleMassG: sample.value, acidPercent: acid.value, minimumTargetPp: 1, recommendedTargetPp: 0.1 })
    : null;
  const boundPp = model !== null && increment.value !== null
    ? model.percentagePointsPerUnit * increment.value : null;
  const apparent = model !== null && loss.value !== null && loss.value <= model.theoreticalCo2G
    ? loss.value / model.theoreticalCo2G * 100 : null;
  const error = sample.error ?? acid.error ?? increment.error ?? loss.error
    ?? (model !== null && loss.value !== null && loss.value > model.theoreticalCo2G
      ? 'Observed mass loss exceeds the maximum THCa-derived CO2. This reading cannot be explained by the CO2-only model.'
      : null);
  const reset = () => {
    setSampleText(DEFAULT_SAMPLE);
    setAcidText(DEFAULT_ACID);
    setIncrementText(DEFAULT_INCREMENT);
    setLossText(DEFAULT_LOSS);
  };

  return (
    <section className="scale-resolution-example" aria-label="Scale resolution reading interpreter">
      <header className="scale-resolution-example-header">
        <div className="scale-resolution-example-title">
          <span className="scale-resolution-example-symbol"><Ruler size={17} aria-hidden="true"/></span>
          <div><strong>Reading interpretation</strong><small>Display rounding bound, live model</small></div>
        </div>
        <button type="button" className="scale-resolution-example-reset" onClick={reset}
          title="Restore the 10 g example"><RotateCcw size={13} aria-hidden="true"/> Reset</button>
      </header>
      <div className="scale-resolution-example-body">
        <div className="scale-resolution-example-inputs">
          <div className="scale-resolution-example-field">
            <label htmlFor="scale-resolution-sample">Starting sample mass <span>g</span></label>
            <input id="scale-resolution-sample" inputMode="decimal" type="text" value={sampleText}
              onChange={event => setSampleText(event.target.value)}
              aria-invalid={sample.error !== null} spellCheck={false} autoComplete="off"/>
            <small>Total material weighed, before heating</small>
          </div>
          <div className="scale-resolution-example-field">
            <label htmlFor="scale-resolution-acid">THCa fraction <span>%</span></label>
            <input id="scale-resolution-acid" inputMode="decimal" type="text" value={acidText}
              onChange={event => setAcidText(event.target.value)}
              aria-invalid={acid.error !== null} spellCheck={false} autoComplete="off"/>
            <small>Starting THCa share of the sample</small>
          </div>
          <div className="scale-resolution-example-field">
            <label htmlFor="scale-resolution-increment">Display increment <span>g</span></label>
            <input id="scale-resolution-increment" inputMode="decimal" type="text" value={incrementText}
              onChange={event => setIncrementText(event.target.value)}
              aria-invalid={increment.error !== null} spellCheck={false} autoComplete="off"/>
            <small>One step in the last displayed digit</small>
          </div>
          <div className="scale-resolution-example-field">
            <label htmlFor="scale-resolution-loss">Observed mass lost <span>g</span></label>
            <input id="scale-resolution-loss" inputMode="decimal" type="text" value={lossText}
              onChange={event => setLossText(event.target.value)}
              aria-invalid={loss.error !== null || (model !== null && loss.value !== null && loss.value > model.theoreticalCo2G)}
              spellCheck={false} autoComplete="off"/>
            <small>Difference between recorded readings</small>
          </div>
        </div>
        <div className="scale-resolution-example-presets">
          <span>Display increment</span>
          <div>
            {INCREMENT_PRESETS.map(step =>
              <button type="button" key={step} onClick={() => setIncrementText(String(step))}
                aria-label={'Use a display increment of ' + step + ' grams'}
                aria-pressed={increment.value === step}>
                {step} g
              </button>
            )}
          </div>
        </div>
        <div className="scale-resolution-example-outcome">
          <div className="scale-resolution-example-value">
            <div className="scale-resolution-example-caption"><Activity size={13} aria-hidden="true"/> Apparent progress</div>
            <output htmlFor="scale-resolution-sample scale-resolution-acid scale-resolution-increment scale-resolution-loss"
              aria-live="polite" aria-atomic="true">
              {apparent === null ? '–' : apparent.toFixed(1) + '%'}
            </output>
            <p>{boundPp === null ? 'Enter a valid sample, fraction, and increment'
              : 'Plus or minus ' + formatNumber(boundPp, 2) + ' percentage points from display rounding alone'}</p>
          </div>
          <div className="scale-resolution-example-facts">
            <div><span>Maximum CO2 loss</span><strong>{model === null ? '–' : formatNumber(model.theoreticalCo2G, 4) + ' g'}</strong></div>
            <div><span>Worst-case rounding bound</span><strong>{boundPp === null ? '–' : '±' + formatNumber(boundPp, 2) + ' pp'}</strong></div>
            <div><span>Observed loss</span><strong>{loss.value === null ? '–' : formatNumber(loss.value, 4) + ' g'}</strong></div>
          </div>
        </div>
        {error && <p className="scale-resolution-example-error" role="alert">{error}</p>}
        <div className="scale-resolution-example-note">
          <Info size={14} aria-hidden="true"/>
          <span>Rounding bound only. Calibration, repeatability, drift, tare changes, and non-CO2 losses can be larger, and a weight change alone does not prove chemical conversion.</span>
        </div>
      </div>
    </section>
  );
}
