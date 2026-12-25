import { useId, useState } from 'react';
import { Info, RotateCcw, Sigma } from 'lucide-react';
import { NumberField } from './NumberField';
import { CONVERSION_RATIO, formatNumber, parseAmount, potentialTotalThcPercent } from '../lib/decarb';
import './TotalThcCalculator.css';

const DEFAULT_THCA = '20';
const DEFAULT_THC = '1';

/** Percentage-basis calculation for two measured cannabinoid fractions.
 * All arithmetic delegates to the shared validated chemistry module.
 * Display follows the progress article's live-model panel vocabulary.
 */
export function TotalThcCalculator() {
  const [thca, setThca] = useState(DEFAULT_THCA);
  const [thc, setThc] = useState(DEFAULT_THC);
  const parsedThca = parseAmount(thca, {max: 100});
  const parsedThc = parseAmount(thc, {max: 100});
  const result = parsedThca.value === null || parsedThc.value === null ? null :
    potentialTotalThcPercent(parsedThc.value, parsedThca.value);
  const sumError = parsedThca.value !== null && parsedThc.value !== null && result === null
    ? 'Percentages must be nonnegative and total no more than 100%.' : null;
  const thcaEquivalent = result === null || parsedThca.value === null ? null
    : parsedThca.value * CONVERSION_RATIO;
  const neutralShare = result !== null && result > 0 && parsedThc.value !== null
    ? parsedThc.value / result * 100 : 0;
  const acidShare = result !== null && result > 0 && thcaEquivalent !== null
    ? thcaEquivalent / result * 100 : 0;
  const reset = () => { setThca(DEFAULT_THCA); setThc(DEFAULT_THC); };
  const generated = useId();
  const resultId = generated + '-result';
  return <section className="total-thc-example" aria-label="Potential total THC calculator">
    <header className="total-thc-example-header">
      <div className="total-thc-example-title">
        <span className="total-thc-example-symbol"><Sigma size={17} aria-hidden="true"/></span>
        <div><strong>Potential total THC</strong><small>Live percentage-basis model</small></div>
      </div>
      <button type="button" className="total-thc-example-reset" onClick={reset}
        title="Restore the 20% THCa and 1% THC example"><RotateCcw size={13} aria-hidden="true"/> Reset</button>
    </header>
    <div className="total-thc-example-body">
      <div className="total-thc-example-inputs">
        <NumberField id="article-thca" label="THCa from report" value={thca}
          onChange={setThca} suffix="%" max={100}
          error={thca.trim() ? parsedThca.error : null}
          hint="Measured acidic fraction on the report basis"/>
        <NumberField id="article-thc" label="Delta-9 THC from report" value={thc}
          onChange={setThc} suffix="%" max={100}
          error={thc.trim() ? parsedThc.error : null}
          hint="Measured neutral fraction on the same basis"/>
      </div>
      <div className="total-thc-example-outcome">
        <div className="total-thc-example-value">
          <div className="total-thc-example-caption"><Sigma size={13} aria-hidden="true"/> Potential total THC</div>
          <output id={resultId} htmlFor="article-thca article-thc" aria-live="polite" aria-atomic="true">
            {result === null ? '–' : formatNumber(result, 3)}{result === null ? '' : '%'}
          </output>
          <p>Measured THC + THCa × {CONVERSION_RATIO.toFixed(5)}</p>
        </div>
        <div className="total-thc-example-facts">
          <div><span>THC equivalent per gram</span><strong>{result === null ? '–' : formatNumber(result * 10, 2)}{result === null ? '' : ' mg/g'}</strong></div>
          <div><span>Measured delta-9 THC</span><strong>{parsedThc.value === null ? '–' : formatNumber(parsedThc.value, 3) + '%'}</strong></div>
          <div><span>THCa equivalent</span><strong>{thcaEquivalent === null ? '–' : formatNumber(thcaEquivalent, 3) + '%'}</strong></div>
        </div>
      </div>
      {result !== null && result > 0 && <div className="total-thc-example-composition">
        <div className="total-thc-example-track" role="img"
          aria-label={'Composition of potential total THC: ' + formatNumber(neutralShare, 1) + '% measured THC, ' + formatNumber(acidShare, 1) + '% THCa equivalent'}>
          <span data-component="neutral" style={{width: neutralShare + '%'}}/>
          <span data-component="acid" style={{width: acidShare + '%'}}/>
        </div>
        <div className="total-thc-example-legend">
          <span><i data-component="neutral"/> Measured delta-9 THC</span>
          <span><i data-component="acid"/> THCa equivalent</span>
        </div>
      </div>}
      {sumError ? <p className="total-thc-example-error" role="alert">{sumError}</p> : null}
      <div className="total-thc-example-note">
        <Info size={14} aria-hidden="true"/>
        <span>THC + THCa × {CONVERSION_RATIO.toFixed(5)} on a shared percentage basis. Values describe potential THC-equivalent mass before incomplete conversion or recovery losses.</span>
      </div>
    </div>
  </section>;
}
