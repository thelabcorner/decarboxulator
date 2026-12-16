import { createFileRoute } from '@tanstack/react-router';
import { MicronWorkbench } from '../../components/MicronWorkbench';
import { ToolHeading } from '../../components/ui';
import { ToolReference } from '../../components/ToolReference';
import { ToolFAQ } from '../../components/ToolFAQ';
import { getTool,pageHead } from '../../lib/site';
const tool=getTool('micron-calculator');
export const Route=createFileRoute('/tools/micron-calculator')({
 head:()=>pageHead(tool),
 component:()=> <div className="calculator-route-shell">
  <ToolHeading title={tool.heading} description={tool.summary}/>
  <MicronWorkbench/>
  <ToolReference><h2>Nominal intervals and recorded mass</h2><p>Nominal apertures define nonoverlapping half-open geometric intervals. Independent fraction records retain their recorded bounds even when the aperture diagram changes. Mass shares use entered weights only. Combined ranges describe a mathematical union, not a measured size distribution or chemical composition.</p></ToolReference>
  <ToolFAQ tool="micron-calculator"/>
 </div>,
});
