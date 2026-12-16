import type { ReactNode } from 'react';
import { Activity, BarChart3, ChartPie, ClipboardList, Database, FlaskConical, Gauge, Info, Layers3, Scale, Sigma, Timer, type LucideIcon } from 'lucide-react';
import './BreakdownDashboard.css';

const icons={result:Activity,metrics:Gauge,balance:Scale,composition:ChartPie,records:ClipboardList,chart:BarChart3,model:FlaskConical,reference:Sigma,data:Database,stages:Layers3,time:Timer,info:Info} satisfies Record<string,LucideIcon>;
export function BreakdownCard({title,kind='metrics',detail,wide=false,children,action}:{
 title:string;kind?:keyof typeof icons;detail?:string;wide?:boolean;children:ReactNode;action?:ReactNode;
}){
 const Icon=icons[kind];
 return <section className="breakdown-card" data-wide={wide} data-kind={kind}>
  <header className="breakdown-card-header">
   <span className="breakdown-card-icon"><Icon size={15} strokeWidth={1.8} aria-hidden="true"/></span>
   <div className="breakdown-card-copy"><h3>{title}</h3>{detail&&<p>{detail}</p>}</div>{action}
  </header>
  <div className="breakdown-card-content">{children}</div>
 </section>;
}
export function BreakdownGrid({children}:{children:ReactNode}){
 return <div className="breakdown-grid">{children}</div>;
}
export function BreakdownNotes({children}:{children:ReactNode}){
 return <div className="breakdown-notes">{children}</div>;
}
