import { FieldHelp } from './FieldHelp';
import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight, FlaskConical, Info, Sigma } from 'lucide-react';
import { MathNotation } from './MathNotation';
import { ScienceCaustics } from './ScienceCaustics';
import { UNITS, UNIT_KEYS, type UnitKey } from '../lib/decarb';

/** WebSeal-size status chip: compact, filled, and intentionally not all-caps. */
export function StatusChip({children, neutral=false}: {children:ReactNode; neutral?:boolean}) {
  return <span className="status-chip" data-neutral={neutral}>{children}</span>;
}

export function Panel({
  title, detail, action, children, className = '',
}: { title?: string; detail?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`studio-panel ${className}`}>
      {title ? (
        <div className="panel-heading">
          <div className="panel-heading-copy">
            <h2>{title}</h2>
            {detail ? <p>{detail}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className="panel-content">{children}</div>
    </section>
  );
}

export function FieldGrid({ children }: {children: ReactNode}) {
  return <div className="field-grid">{children}</div>;
}

export function Selector<T extends string>({
  label, value, onChange, options, help,
}: {label: string; value: T; onChange: (value:T)=>void; options:ReadonlyArray<{value:T;label:string}>;help?:string}) {
  return (
    <div className="selector-field">
              {help?<div className="selector-heading"><label>{label}</label><FieldHelp label={label}>{help}</FieldHelp></div>:<label>{label}</label>}
      <div className="segmented-control" role="group" aria-label={label}>
        {options.map(option => (
          <button key={option.value} type="button" aria-pressed={value===option.value}
            data-selected={value===option.value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function UnitSelector({ value, onChange }: {value:UnitKey;onChange:(unit:UnitKey)=>void}) {
  return <Selector label="Units" value={value} onChange={onChange} options={UNIT_KEYS.map(key => ({value:key,label:UNITS[key].label}))}/>;
}

export function Metric({
  label, value, suffix, accent=false, note, className='',
}: {label:string;value:string|number;suffix?:string;accent?:boolean;note?:string;className?:string}) {
  return (
    <div className={`metric ${accent ? 'metric-accent' : ''} ${className}`}>
      <dt>{label}</dt>
      <dd><span>{value}</span>{suffix ? <small>{suffix}</small> : null}</dd>
      {note ? <p>{note}</p> : null}
    </div>
  );
}

export function Metrics({children}: {children:ReactNode}) {
  return <dl className="metric-grid">{children}</dl>;
}

export function PrimaryResult({ label, value, unit, note }: {label:string;value:string;unit?:string;note?:string}) {
  return (
    <div className="primary-result" aria-live="polite" aria-atomic="true">
      <div className="primary-label"><span className="result-pin" />{label}</div>
      <output className="primary-number">{value}{unit ? <small>{unit}</small> : null}</output>
      {note ? <p>{note}</p> : null}
    </div>
  );
}

export function Notice({children, variant='info'}: {children:ReactNode;variant?:'info'|'warning'}) {
  return <div className="notice" data-variant={variant}><Info size={14} aria-hidden="true" /><p>{children}</p></div>;
}

export function Unavailable({ children }: {children:string}) {
  return <div className="unavailable"><span>Awaiting valid input</span><p>{children}</p></div>;
}

export function Trail({ section, title }: {section:string;title:string}) {
  return <div className="trail"><span>{section}</span><ChevronRight size={12} /><span>{title}</span></div>;
}

/** Shared, noninteractive page identity. Workspace actions belong to their own toolbars. */
export function ToolHeading({title,description,experimental=false}:{title:string;description:string;experimental?:boolean}){
  return <header className="calculator-page-heading">
    <div className="calculator-heading-copy"><div className="calculator-heading-title"><h1>{title}</h1>{experimental&&<span className="metadata-badge calculator-heading-experimental"><FlaskConical size={11} aria-hidden="true"/> Experimental</span>}</div><p>{description}</p></div>
    <ScienceCaustics variant="header"/>
  </header>;
}

/** Real mathematical typesetting, while keeping live controls above the fold. */
export function Formula({tex,children,caption}: {tex:string;children?:ReactNode;caption?:string}) {
  return <details className="formula-disclosure">
    <summary><Sigma size={14} strokeWidth={1.9}/> Equation <ChevronDown size={14} strokeWidth={1.7}/></summary>
    <div className="formula">
      <MathNotation tex={tex}/>
      {caption&&<p className="studio-math-description">{caption}</p>}
      {children&&<div className="studio-math-description">{children}</div>}
    </div>
  </details>;
}
