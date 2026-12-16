import { createFileRoute, Link } from '@tanstack/react-router';
import { TotalThcWorkbench } from '../../components/TotalThcWorkbench';
import { ToolHeading } from '../../components/ui';
import { ToolReference } from '../../components/ToolReference';
import { ToolFAQ } from '../../components/ToolFAQ';
import { getTool,pageHead } from '../../lib/site';
const tool=getTool('total-thc');
export const Route=createFileRoute('/tools/total-thc')({
 head:()=>pageHead(tool),
 component:()=> <div className="calculator-route-shell">
  <ToolHeading title={tool.heading} description={tool.summary}/>
  <TotalThcWorkbench/>
  <ToolReference><h2>Total THC formula and reporting basis</h2><p>Total potential THC is measured delta-9 THC plus the neutral mass equivalent of measured THCa. Both concentrations must use the same sample basis. The molar-mass convention follows the existing Decarboxulator chemistry model; the rounded 0.877 convention follows published laboratory reporting methods.</p><p><Link to="/learn/total-thc-formula">Read the total THC formula and scientific explanation.</Link> See also <a href="https://www.govinfo.gov/content/pkg/CFR-2026-title7-vol8/xhtml/CFR-2026-title7-vol8-part990.html">7 CFR Part 990</a> for the published reporting definition. The calculator is not a legal compliance test.</p></ToolReference>
  <ToolFAQ tool="total-thc"/>
 </div>,
});
