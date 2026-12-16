import { ToolHeading } from '../../components/ui';
import { ProgressTrackerGuide } from '../../components/ProgressTrackerGuide';
import { createFileRoute } from '@tanstack/react-router';
import { DcxTrackerCalculator } from '../../components/MoreCalculators';
import { ToolReference } from '../../components/ToolReference';
import { ToolFAQ } from '../../components/ToolFAQ';
import { getTool, pageHead } from '../../lib/site';

const tool = getTool('tracker');
export const Route = createFileRoute('/tools/decarb-tracker')({
  head: () => pageHead(tool),
  component: () => (
    <div className="tracker-route-shell">
      <ToolHeading title={tool.name} description={tool.summary}/>
      <DcxTrackerCalculator/>
      <ProgressTrackerGuide/>
      <ToolReference>
        <h2>How progress is inferred from weight</h2>
        <p>The model assumes one CO2 molecule per molecule of the selected starting acid. Apparent progress compares observed mass loss with the acid-specific theoretical CO2 mass loss. This is a conditional mass balance, not a direct measurement of chemical conversion.</p>
        <p>Tare means the empty vessel weight, including its lid and any hardware included in the readings. Starting scale weight is tare plus sample mass. Tare must remain unchanged across readings. Other volatile losses, including water, terpenes and residual solvent, are not accounted for and will inflate the apparent completion percentage if present.</p>
       </ToolReference>
       <ToolFAQ tool="tracker"/>

    </div>
  ),
});
