import { FieldHelp } from './FieldHelp';
import { PRESSURE_HELP } from '../lib/pressureTrackerHelp';
import { NumberField } from './NumberField';
import { FieldGrid, Selector } from './ui';
import { formatNumber } from '../lib/decarb';
import {
  ML_PER_US_FLOZ, resolveHeadspace, type HeadspaceFields,
} from '../lib/headspace';
import './HeadspaceEditor.css';

type Props = {
  fields: HeadspaceFields;
  sampleMassG: string;
  manualFloz: string;
  manualId?: string;
  onField: <K extends keyof HeadspaceFields>(key: K, value: HeadspaceFields[K]) => void;
  onManual: (value: string) => void;
  disabled?: boolean;
  compact?: boolean;
  externalMethod?: boolean;
};

export function HeadspaceMethodToggle({fields,onField,disabled=false}:Pick<Props,'fields'|'onField'|'disabled'>){
  return <span className="headspace-editor-toggle" role="group" aria-label="Headspace input method">
      <button type="button" aria-pressed={fields.headspaceMode==='manual'} disabled={disabled}
        onClick={()=>onField('headspaceMode','manual')}>Known</button>
      <button type="button" aria-pressed={fields.headspaceMode==='estimate'} disabled={disabled}
        onClick={()=>onField('headspaceMode','estimate')}>Estimate</button>
    </span>;
}

export function HeadspaceEditor({fields, sampleMassG, manualFloz, manualId, onField, onManual, disabled = false, compact = false, externalMethod = false}: Props) {
  const result = resolveHeadspace(fields, manualFloz, sampleMassG);
  const method=externalMethod?null:<HeadspaceMethodToggle fields={fields} onField={onField} disabled={disabled}/>;
  return <section className="headspace-editor" data-compact={compact} aria-label="Free gas headspace">
    {(!compact||(!externalMethod&&fields.headspaceMode==='estimate'))&&<div className="headspace-editor-top">
      <div><strong>Free gas headspace <FieldHelp label="Free gas headspace">{PRESSURE_HELP.headspace}</FieldHelp></strong><small>Gas volume, not vessel capacity</small></div>
      {method}
    </div>}
    {fields.headspaceMode==='manual'
      ? <div className="headspace-editor-fields">
          <NumberField id={manualId} label={externalMethod?'Free gas volume':'Measured free gas volume'} help={PRESSURE_HELP.headspace} value={manualFloz} onChange={onManual}
            suffix="fl oz" error={result.error} min={Number.MIN_VALUE} aside={compact?method:undefined}/>
          {!compact&&<p className="headspace-editor-note">Only know vessel capacity? Select <strong>Estimate</strong>.</p>}
        </div>
      : <fieldset className="headspace-editor-fields" disabled={disabled}>
          <FieldGrid>
            <NumberField label="Internal vessel capacity" help={"Actual internal volume, distinct from the space available to the gas."} value={fields.vesselCapacity}
              onChange={v=>onField('vesselCapacity',v)} suffix={fields.vesselCapacityUnit==='floz'?'fl oz':'mL'}/>
            <Selector label="Capacity units" value={fields.vesselCapacityUnit}
              onChange={v=>onField('vesselCapacityUnit',v)}
              options={[{value:'floz',label:'fl oz (US)'},{value:'ml',label:'mL'}]}/>
          </FieldGrid>
          <Selector label="Material displacement" value={fields.displacementMode}
            onChange={v=>onField('displacementMode',v)}
            options={[{value:'measured',label:'Known volume'},{value:'density',label:'Mass ÷ density'}]}/>
          <FieldGrid>
            {fields.displacementMode==='measured'
              ? <NumberField label="Material volume displaced" help={"Volume excluded from the communicating gas space. Packed material volume is not necessarily gas-excluded volume."} value={fields.displacedVolumeMl}
                  onChange={v=>onField('displacedVolumeMl',v)} suffix="mL"/>
              : <NumberField label="Material density" help={"Density representing gas-excluded material volume, not bulk packed density."} value={fields.materialDensity}
                  onChange={v=>onField('materialDensity',v)} suffix="g/mL" min={Number.MIN_VALUE}/>}
            <NumberField label="Other displacement" help={"Volume excluded by internal hardware, inserts and other objects."} value={fields.internalsVolumeMl}
              onChange={v=>onField('internalsVolumeMl',v)} suffix="mL"
              hint="Probes, stir bars, inserts"/>
          </FieldGrid>
          {result.value===null
            ? <p className="headspace-editor-error" role="status">{result.error}</p>
            : <output className="headspace-editor-result">
                <span>Estimated free gas volume</span>
                <strong>{formatNumber(result.value,3)} <small>fl oz</small></strong>
                <span>{formatNumber(result.value*ML_PER_US_FLOZ,2)} mL gas · {formatNumber(result.occupiedMl!,2)} mL displaced</span>
              </output>}
          <p className="headspace-editor-note">Use actual gas-excluded volume, not bulk packed volume. Changing volume, foam and gas uptake are not modeled.</p>
        </fieldset>}
  </section>;
}
