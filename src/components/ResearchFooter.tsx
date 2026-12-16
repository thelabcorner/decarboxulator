import { ArrowUpRight, BookOpenText } from 'lucide-react';
import { ScienceCaustics } from './ScienceCaustics';
import './ResearchFooter.css';

export const RESEARCH_PAPER_URL = 'https://journal.thedabcorner.site/research/gravimetric-decarboxylation-co2-progress/';

export function ResearchFooter() {
  return <footer className="research-footer" aria-label="Research reference">
    <ScienceCaustics variant="footer"/>
    <a className="research-footer-link" href={RESEARCH_PAPER_URL} target="_blank" rel="noopener noreferrer">
      <span className="research-footer-icon"><BookOpenText size={19} strokeWidth={1.7} aria-hidden="true"/></span>
      <span className="research-footer-copy">
        <span className="research-footer-meta"><span className="metadata-badge">Research paper</span><span>TheDabCorner Journal</span></span>
        <div className="research-footer-title"><strong>Gravimetric decarboxylation &amp; CO2 progress</strong><span className="metadata-badge research-paper-version" aria-label="Paper version v0.11.0" title="Paper version">v0.11.0</span></div>
      </span>
      <span className="research-footer-action">Read paper <ArrowUpRight size={15} aria-hidden="true"/></span>
    </a>
  </footer>;
}
