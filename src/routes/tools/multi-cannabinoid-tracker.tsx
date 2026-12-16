import {createFileRoute} from '@tanstack/react-router';
import {ToolHeading} from '../../components/ui';
import {ToolReference} from '../../components/ToolReference';
import {ToolFAQ} from '../../components/ToolFAQ';
import {MixedObservationTracker} from '../../components/MixedObservationTracker';
import {getTool,pageHead} from '../../lib/site';
const tool=getTool('multi-cannabinoid-tracker');
export const Route=createFileRoute('/tools/multi-cannabinoid-tracker')({head:()=>pageHead(tool),component:()=> <div className="tracker-route-shell">
 <ToolHeading title={tool.name} description={tool.summary} experimental/>
 <MixedObservationTracker/>
 <ToolReference><h2>What the measurements establish</h2><p>A recorded mass change is a scalar observation. With several compounds, the individual chemical changes are unknown. Evaporation, other material losses, and measurement errors may contribute to the observed difference.</p><p>Starting composition is independently reported metadata. It does not identify the amount of each compound that has reacted. The dashboard reports signed mass difference and relative mass change, not conversion, chemical yield, or completion.</p><p>Tare means empty vessel weight. Starting scale weight and current scale weight refer to the same complete setup, not tare. Compare only measurements taken on the same mass basis. Compound-specific results require independent chemical analysis.</p><p>Research context: <cite>Estimating Decarboxylation Progress Through Gravimetric CO2 Mass Loss</cite>, v0.11.0, §3.3 (Mixed Feeds). The paper is a draft; the measurement ledger does not establish chemical validation.</p></ToolReference>
 <ToolFAQ tool="multi-cannabinoid-tracker"/>
 </div>});
