import { CompactSelect } from './CompactSelect';
import { compoundColor } from '../lib/compoundColors';
import './CannabinoidSelector.css';
import { cannabinoidChemistry, isAcidCannabinoid } from '../lib/cannabinoids';

const NEUTRAL = ['THC','CBD','CBG','CBC','CBN','THCV'];

function detail(value:string) {
  if (isAcidCannabinoid(value)) {
    const chemistry=cannabinoidChemistry(value);
    return `Acidic precursor · potential ${chemistry.neutral} after decarboxylation`;
  }
  if (NEUTRAL.includes(value)) return 'Neutral cannabinoid · no decarboxylation required';
  if(value==='Terpenes') return 'Other blend fraction · no cannabinoid conversion';
  return 'Unmodeled component · mass carried unchanged';
}

function compactDetail(value:string) {
  if(isAcidCannabinoid(value)) return 'Acidic precursor · '+cannabinoidChemistry(value).neutral;
  if(NEUTRAL.includes(value)) return 'Neutral cannabinoid';
  return value==='Terpenes'?'Terpene fraction':'Other material';
}

/** Formulations pick an actual ingredient identity, not a reaction direction. */
export function CompoundIdentitySelect<T extends string>({
  id, value, onChange, types, label='Ingredient compound', compact=false, colors,
}: {
  id:string; value:T; onChange:(value:T)=>void; types:readonly T[]; label?:string;
  compact?:boolean; colors?:Partial<Record<T,string>>;
}) {
  return <div className="studio-compound-identity" data-compound={value}>
    <CompactSelect id={id} label={label} value={value} onChange={onChange}
      hideLabel={compact} compactOptions
      options={types.map(type=>({value:type,label:type,description:compact?compactDetail(type):detail(type),color:colors?.[type] ?? compoundColor(type)}))}/>
    <span className="studio-compound-kind" title={detail(value)}>{compact?compactDetail(value):detail(value)}</span>
  </div>;
}
