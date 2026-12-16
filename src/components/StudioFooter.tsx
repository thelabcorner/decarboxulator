import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Code, BookOpenText, CircleHelp } from 'lucide-react';
import { ScienceCaustics } from './ScienceCaustics';
import { APP_MAJOR_VERSION, CREATOR_NAME, CREATOR_URL, FAQ_PATH, GUIDE_PATH, SOURCE_URL, TOOL_NAV_GROUPS } from '../lib/site';
import { DcxrMark } from './DcxrMark';
import './StudioFooter.css';

const groups = TOOL_NAV_GROUPS;
const columns = [
  ['conversion'],
  ['measurement','properties'],
  ['formulation','experimental'],
] as const;

export function StudioFooter(){
  return <footer className="studio-closing-footer" aria-label="Decarboxulator site footer">
    <ScienceCaustics variant="edge"/>
    <div className="studio-closing-top">
      <div className="studio-closing-brand">
        <Link to="/" className="studio-closing-lockup">
          <DcxrMark/>
          <span>Decarboxulator<sup>™</sup></span>
          <span className="metadata-badge">{APP_MAJOR_VERSION}</span>
        </Link>
        <p>Scientific calculation &amp; reference studio.</p>
        <a className="studio-closing-source" href={SOURCE_URL} target="_blank" rel="noopener noreferrer" aria-label="GitHub source code (opens in a new tab)">
          <Code size={15} strokeWidth={1.7} aria-hidden="true"/> Source code <ArrowUpRight size={11} aria-hidden="true"/>
        </a>
      </div>
      <nav className="studio-closing-nav" aria-label="Footer navigation">
        {columns.map((column,index)=><div className="studio-closing-column" key={index}>
          {column.map(id=>{
            const group=groups.find(g=>g.id===id);
            if(!group)return null;
            return <section className="studio-closing-group" key={id} data-experimental={id==='experimental'}>
              <h2 className="studio-closing-heading">{group.label}</h2>
              <ul>{group.items.map(item=><li key={item.path}><Link to={item.path} activeOptions={{exact:true}}><item.icon size={12} strokeWidth={1.65} aria-hidden="true"/><span>{item.name}</span></Link></li>)}</ul>
            </section>;
          })}
        </div>)}
        <div className="studio-closing-column">
          <section className="studio-closing-group">
            <h2 className="studio-closing-heading">Reference</h2>
            <ul>
              <li><Link to={FAQ_PATH} activeOptions={{exact:true}}><CircleHelp size={12} strokeWidth={1.65} aria-hidden="true"/><span>FAQ</span></Link></li>
              <li><Link to={GUIDE_PATH} hash="science-library"><BookOpenText size={12} strokeWidth={1.65} aria-hidden="true"/><span>Research library</span></Link></li>
            </ul>
          </section>
        </div>
      </nav>
    </div>
    <div className="studio-closing-base">
      <span>Created by <a href={CREATOR_URL} target="_blank" rel="noopener noreferrer">{CREATOR_NAME}</a></span>
      <a className="studio-closing-home" href={CREATOR_URL} target="_blank" rel="noopener noreferrer">TheDabCorner <ArrowUpRight size={12} aria-hidden="true"/></a>
    </div>
  </footer>;
}
