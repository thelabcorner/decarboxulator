import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { APP_MAJOR_VERSION, TOOL_GROUPS, getTool } from '../lib/site';
import { VersionBadge } from './VersionBadge';

/** One compact, consistent directory for the overview and calculator routes. */
export function CalculatorDirectory({currentPath}:{currentPath?:string}) {
  const tools=TOOL_GROUPS.flatMap(group=>group.tools.map(getTool));
  const entries=currentPath?tools.filter(tool=>tool.path!==currentPath):tools;
  return <section className="workbench-tools calculator-directory" aria-label={currentPath?'Other calculators':'Calculators'}>
    <div className="workbench-section-heading">
      <h2>{currentPath?'Other calculators':'Calculators'}</h2>
      <span className="section-count">{entries.length}</span>
    </div>
    <nav className="workbench-tool-directory" aria-label="Calculator directory">
      {entries.map(tool=><Link to={tool.path} className="workbench-tool-row" key={tool.id}
        title={tool.name}>
        <span className="workbench-tool-icon"><tool.icon size={16} strokeWidth={1.75} aria-hidden="true"/></span>
        <span className="workbench-tool-name"><strong>{tool.name}</strong></span>
        <VersionBadge version={APP_MAJOR_VERSION}/>
        <ArrowUpRight size={14} aria-hidden="true"/>
      </Link>)}
    </nav>
  </section>;
}
