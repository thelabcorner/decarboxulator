import type { CSSProperties, ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { compoundColor } from '../lib/compoundColors';
import './CompoundCards.css';

export function CompoundCard({identity,children,onRemove,removeLabel,disabled=false,variant='parts'}:{
 identity:string; children:ReactNode; onRemove:()=>void; removeLabel:string; disabled?:boolean;
 variant?:'parts'|'weight'|'concentration'|'desired';
}){
 return <div className="studio-builder-row compound-card" data-variant={variant} style={{'--compound-color':compoundColor(identity)} as CSSProperties}>
  <div className="compound-card-fields">
   {children}
   <button type="button" className="compound-card-remove" disabled={disabled}
    title={removeLabel} aria-label={removeLabel} onClick={onRemove}>
    <Trash2 size={14} aria-hidden="true"/>
   </button>
  </div>
 </div>;
}
