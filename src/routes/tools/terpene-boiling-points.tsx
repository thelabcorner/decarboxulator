import { createFileRoute } from '@tanstack/react-router';
import { TerpeneEquilibriumWorkbench } from '../../components/TerpeneEquilibriumWorkbench';
import { ToolHeading } from '../../components/ui';
import { ToolFAQ } from '../../components/ToolFAQ';
import { ToolReference } from '../../components/ToolReference';
import { getTool,pageHead } from '../../lib/site';
const tool=getTool('terpene-equilibrium');
export const Route=createFileRoute('/tools/terpene-boiling-points')({
 head:()=>pageHead(tool),
 component:()=> <div className="calculator-route-shell">
  <ToolHeading title={tool.heading} description={tool.summary}/>
  <TerpeneEquilibriumWorkbench/>
  <ToolReference>
   <h2>Liquid-vapor equilibrium</h2>
   <p>A pure liquid has a saturation temperature at a given absolute pressure when its equilibrium vapor pressure equals that pressure. The Antoine equation is an empirical vapor-pressure correlation; the Wagner equation is used for linalool because published experimental data support that form. The calculation does not extrapolate beyond the source interval or assume that a solid or mixture behaves like a pure liquid.</p>
   <p>Boiling and evaporation are different phenomena. Evaporation can occur below the saturation temperature. Mixture behavior depends on composition, activities, vapor fugacity and phase equilibria, while evaporation rates also depend on transport and time. This is a thermodynamic property reference, not a process prediction or safety specification.</p>
  </ToolReference>
  <ToolFAQ tool="terpene-equilibrium"/>
 </div>,
});
