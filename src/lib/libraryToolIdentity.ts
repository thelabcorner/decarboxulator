import { Calculator } from 'lucide-react';
import { TOOLS, getTool } from './site';
import type { SavedCalculation } from './history';

const byPath = new Map<string, (typeof TOOLS)[number]>(TOOLS.map(tool=>[tool.path,tool]));
const byName = new Map<string, (typeof TOOLS)[number]>();
const normalize = (value:string)=>value.trim().toLowerCase();
for(const tool of TOOLS) for(const name of [tool.name,tool.heading,tool.short]) byName.set(normalize(name),tool);
const aliases = {
  'THCa theoretical yield':'conversion',
  'THCa → THC conversion':'conversion',
  'Starting THCa required for target THC':'reverse-conversion',
  'THCa mass-loss analysis':'analysis',
  'Terpene boiling points':'terpene-equilibrium',
} as const;
for(const [name,id] of Object.entries(aliases)) byName.set(normalize(name),getTool(id));

/** The saved route is authoritative; old display labels are only a fallback.
 * Never use user-editable record names to select a calculator identity.
 */
export function resolveLibraryTool(record:Pick<SavedCalculation,'tool'|'url'>) {
  const path=record.url.split('?')[0].replace(/\/+$/,'').replace(/^\/(?:decarboxulator|decarboxulator-v4-pr3-preview)(?=\/|$)/i,'');
  return byPath.get(path)||byName.get(normalize(record.tool));
}
export function libraryToolIcon(record:Pick<SavedCalculation,'tool'|'url'>) {
  return resolveLibraryTool(record)?.icon??Calculator;
}
