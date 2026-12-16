import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import './AdvancedFields.css';

/** Progressive disclosure only: fields stay mounted and model state is unchanged.
 * The summary reports active settings even when controls are collapsed.
 * An invalid active setting opens the disclosure on initial render. */
export function AdvancedFields({title='Advanced', summary, initiallyOpen=false, children}:{
  title?:string; summary:string; initiallyOpen?:boolean; children:ReactNode;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(()=>{if(initiallyOpen && details.current) details.current.open=true;},[initiallyOpen]);
  return <details ref={details} className="advanced-fields">
    <summary>
      <SlidersHorizontal size={14} aria-hidden="true"/>
      <span className="advanced-fields-title">{title}</span>
      <span className="advanced-fields-summary">{summary}</span>
      <ChevronDown className="advanced-fields-chevron" size={14} aria-hidden="true"/>
    </summary>
    <div className="advanced-fields-body">{children}</div>
  </details>;
}
