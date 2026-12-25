import { Link, createFileRoute } from '@tanstack/react-router';
import { ArrowRight, ArrowUpRight, Atom, BookOpenText, CircleHelp, FlaskConical, Info, Scale, Sigma } from 'lucide-react';
import { MathEquation } from '../../components/MathNotation';
import { ScienceCaustics } from '../../components/ScienceCaustics';
import { CalculatorDirectory } from '../../components/CalculatorDirectory';
import { MW_THCA, MW_THC, MW_CO2, CONVERSION_RATIO, CO2_RATIO } from '../../lib/decarb';
import { SCIENCE_FAQ } from '../../lib/scienceFaq';
import { ScienceQuestions } from '../../components/ScienceQuestions';
import { GUIDE, pageHead } from '../../lib/site';
import { ARTICLES } from '../../lib/articles';
import './ScienceGuide.css';

export const Route=createFileRoute('/learn/decarboxylation-math')({
  head:()=>pageHead(GUIDE),component:ScienceGuide,
});
const SOURCES=[
 ['PubChem','THCa · Molecular identity','https://pubchem.ncbi.nlm.nih.gov/compound/98523'],
 ['PubChem','THC · Molecular identity','https://pubchem.ncbi.nlm.nih.gov/compound/16078'],
 ['PubChem','CO2 · Molecular identity','https://pubchem.ncbi.nlm.nih.gov/compound/280'],
 ['USDA','Total THC context','https://www.ams.usda.gov/rules-regulations/hemp'],
 ['Wang et al. (2016)','Decarboxylation kinetics','https://pubmed.ncbi.nlm.nih.gov/28861498/'],
 ['Dussy et al. (2005)','THCa conversion and recovery','https://pubmed.ncbi.nlm.nih.gov/15734104/'],
] as const;
function ScienceGuide(){
 const retained=(CONVERSION_RATIO*100).toFixed(3),released=(CO2_RATIO*100).toFixed(3);
 return <div className="science-studio">
  <header className="science-hero">
   <div className="science-hero-copy">
    <div className="science-eyebrow metadata-badge-group"><span className="metadata-badge"><BookOpenText size={11} aria-hidden="true"/> Reference</span><span className="metadata-badge">v4</span></div>
    <h1>Decarboxylation FAQ</h1>
    <p>The science behind the numbers. Explore the chemistry, mass balance and conversion equations behind the calculators, with {SCIENCE_FAQ.length} frequently asked questions and original research sources.</p>
    <div className="science-hero-actions"><a className="science-primary-link" href="#mass-balance">Explore the science <ArrowRight size={14}/></a><a className="science-secondary-link" href="#science-questions">Browse questions <CircleHelp size={14}/></a></div>
   </div>
   <ScienceCaustics/>
  </header>
  <nav className="science-page-nav" aria-label="FAQ sections">
   <a href="#mass-balance"><Atom size={15}/> Mass balance</a>
   <a href="#thca-to-thc-conversion-formula"><Sigma size={15}/> Formula</a>
   <a href="#science-library"><BookOpenText size={15}/> Research</a>
   <a href="#science-questions"><CircleHelp size={15}/> Questions <span>{SCIENCE_FAQ.length}</span></a>
   <a href="#science-calculators"><Scale size={15}/> Tools</a>
  </nav>
  <div className="science-studio-main">
   <section className="science-section" id="mass-balance">
    <div className="science-section-heading"><span className="science-section-icon"><Atom size={18}/></span><div><h2>Mass balance</h2><p>One molecule in, two products out.</p></div><span className="science-tag">01 · Fundamentals</span></div>
    <div className="science-balance">
     <div className="science-balance-visual">
      <div className="science-reaction" aria-label="THCa plus heat, a reaction condition, forms THC and carbon dioxide">
       <div className="science-molecule"><i/><span>THCa</span><small>Starting acid</small></div>
       <b aria-hidden="true">+</b>
       <div className="science-molecule" data-kind="heat"><i/><span>Heat</span><small>Reaction condition</small></div>
       <ArrowRight size={21} aria-hidden="true"/>
       <div className="science-molecule" data-kind="neutral"><i/><span>THC</span><small>Neutral product</small></div>
       <b aria-hidden="true">+</b>
       <div className="science-molecule" data-kind="gas"><i/><span>CO2</span><small>Released gas</small></div>
      </div>
      <div className="science-mass-heading"><span>Theoretical mass distribution</span><span>100%</span></div>
      <div className="science-mass-bar" role="img" aria-label={retained+' percent retained mass and '+released+' percent carbon dioxide mass'}><span style={{width:retained+'%'}}/><span style={{width:released+'%'}}/></div>
      <div className="science-mass-legend"><div><span><i/> Retained as THC</span><strong>{retained}<small>%</small></strong></div><div><span><i/> Carbon dioxide</span><strong>{released}<small>%</small></strong></div></div>
     </div>
     <div className="science-balance-copy">
      <h3>Mass does not disappear.</h3>
      <p>One mole of THCa yields one mole each of THC and CO2 in the simplified stoichiometric model.</p>
      <div className="science-inline-note"><Info size={16}/><p><strong>Mass fraction is not reaction efficiency.</strong> Actual recovery and chemical conversion are separate quantities.</p></div>
     </div>
    </div>
    <dl className="science-constants">
     <div><dt>THCa</dt><dd>{MW_THCA} <small>g/mol</small></dd></div>
     <div><dt>THC</dt><dd>{MW_THC} <small>g/mol</small></dd></div>
     <div><dt>CO2 released</dt><dd>{MW_CO2.toFixed(2)} <small>g/mol</small></dd></div>
     <div><dt>Mass ratio</dt><dd>{CONVERSION_RATIO.toFixed(5)}</dd></div>
    </dl>
   </section>
   <section className="science-section" id="thca-to-thc-conversion-formula">
    <div className="science-section-heading"><span className="science-section-icon"><Sigma size={18}/></span><div><h2>THCa to THC conversion rate and formula</h2><p>The origin of the 0.877 factor.</p></div><span className="science-tag">02 · Mathematics</span></div>
    <div className="science-formula-layout">
     <div className="science-formula-content">
      <MathEquation label="Reaction" tex={String.raw`\mathsf{THCa}\longrightarrow\mathsf{THC}+\mathsf{CO}_2`} compact/>
      <MathEquation label="Molar mass ratio" tex={String.raw`\frac{M_{\mathsf{THC}}}{M_{\mathsf{THCa}}}=\frac{314.46}{358.47}\approx0.87723`} compact/>
     </div>
     <div className="science-formula-explain">
      <h3>What the factor means</h3>
      <p>The theoretical retained mass is determined by the molecular masses. It does not mean that only 87.723% of the acid reacts.</p>
      <p>Real conversion, degradation, handling losses and evaporation are separate effects. Observed weight loss alone cannot distinguish them.</p>
      <div className="science-inline-note"><Info size={16}/><p>These equations are theoretical references, not validated reaction conditions or completion criteria.</p></div>
     </div>
    </div>
   </section>
   <section className="science-section" id="science-library">
    <div className="science-section-heading"><span className="science-section-icon"><FlaskConical size={18}/></span><div><h2>Research library</h2><p>Methods, examples and original scientific references.</p></div><span className="science-tag">Reference</span></div>
    <div className="science-library-grid">
     <div><h3 className="science-library-title">Methods &amp; examples</h3><div className="science-links">{ARTICLES.map(article=><Link to={article.path} key={article.path}><BookOpenText size={15}/><span>{article.title}</span><ArrowRight size={14}/></Link>)}</div></div>
    </div>
   </section>
    <ScienceQuestions/>
    <section className="science-section" id="science-sources">
     <div><h3 className="science-library-title">Scientific sources</h3><div className="science-sources">{SOURCES.map(([name,detail,url])=><a href={url} key={url} target="_blank" rel="noopener noreferrer"><span><strong>{name}</strong><small>{detail}</small></span><ArrowUpRight size={14}/></a>)}</div></div>
    </section>
   <div id="science-calculators"><CalculatorDirectory/></div>
  </div>
 </div>;
}
