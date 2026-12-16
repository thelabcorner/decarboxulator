import { PROGRESS_HELP } from '../lib/progressTrackerHelp';
import { CompactSelect } from './CompactSelect';
import { PRESSURE_HELP } from '../lib/pressureTrackerHelp';
import { compoundColor } from '../lib/compoundColors';
import './CannabinoidSelector.css';
import { ACID_CANNABINOID_KEYS, cannabinoidChemistry, type AcidCannabinoid } from '../lib/cannabinoids';

export type CompoundContext = 'conversion' | 'batch' | 'analysis' | 'pressure' | 'tracker' | 'instrument';

const CONTEXT: Record<CompoundContext, {label:string; product:string; hint:string}> = {
  conversion: {label:'Starting acidic compound', product:'Neutral product', hint:'Theoretical mass balance, not reaction completion.'},
  batch: {label:'Acid measured in the batch', product:'Potential product', hint:'Fraction of this acid only.'},
  analysis: {label:'Assumed source of CO2', product:'Inferred product', hint:'Assumes this acid is the sole source of mass loss as CO2.'},
  pressure: {label:'Acid producing modeled CO2', product:'Potential product', hint:'Theoretical CO2 only; not a safety limit.'},
  tracker: {label:'Acid in the starting material', product:'Modeled product', hint:'Locked after recording starts.'},
  instrument: {label:'Starting compound', product:'Modeled product', hint:''},
};

/** Context-aware chemical identity field. One species is chosen, its product is derived.
 * The menu never pretends neutral -> acid is a chemical reaction.
 * Uses the existing portal context menu for mobile/keyboard/focus geometry. */
export function CannabinoidSelector({
  value, onChange, disabled = false, context = 'conversion', label,
}: {
  value: AcidCannabinoid;
  onChange: (next: AcidCannabinoid) => void;
  disabled?: boolean;
  context?: CompoundContext;
  label?: string;
}) {
  const chemistry = cannabinoidChemistry(value);
  const copy = CONTEXT[context];
  return <div className="studio-chemical-identity" data-context={context} data-acid={value}>
    <div className="studio-chemical-identity-grid">
      <CompactSelect className="studio-cannabinoid-select"
        label={label ?? copy.label} ariaLabel={label ?? copy.label} help={context==='tracker'?PROGRESS_HELP.compound:context==='pressure'||context==='instrument'?PRESSURE_HELP.compound:undefined}
        value={value} onChange={onChange} disabled={disabled} compactOptions
        options={ACID_CANNABINOID_KEYS.map(key => ({
          value:key, label:key,
          description:`Potential ${cannabinoidChemistry(key).neutral}`, color:compoundColor(key),
        }))}/>
      <div className="studio-chemical-product">
        <span className="studio-field-caption">{copy.product}</span>
        <div className="studio-chemical-product-value">
          <strong><i className="studio-compact-swatch" style={{background:compoundColor(chemistry.neutral)}} aria-hidden="true"/>{chemistry.neutral}</strong>
        </div>
      </div>
    </div>
    {copy.hint&&<p className="studio-chemical-hint">{copy.hint}</p>}
  </div>;
}
