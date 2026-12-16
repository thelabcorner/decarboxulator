import { describe, expect, it } from 'vitest';
import { Calculator } from 'lucide-react';
import { TOOLS,getTool } from '../src/lib/site';
import { libraryToolIcon,resolveLibraryTool } from '../src/lib/libraryToolIdentity';
describe('library calculator identity',()=>{
 it('reuses every canonical navigation icon',()=>{
  for(const tool of TOOLS)expect(libraryToolIcon({tool:'unrecognized label',url:tool.path+'/?x=1'})).toBe(tool.icon);
 });
 it('handles both historical deployment prefixes',()=>{
  for(const prefix of ['/decarboxulator','/decarboxulator-v4-pr3-preview'])expect(resolveLibraryTool({tool:'unknown',url:prefix+'/tools/max-pressure/?x=1'})?.id).toBe('pressure');
 });
 it('prefers the route when labels disagree',()=>expect(resolveLibraryTool({tool:'Batch yield',url:'/tools/gauge-resolution'})?.id).toBe('gauge-resolution'));
 it('recognizes historical conversion labels',()=>{
  expect(libraryToolIcon({tool:'THCa theoretical yield',url:'/'})).toBe(getTool('conversion').icon);
  expect(libraryToolIcon({tool:'Starting THCa required for target THC',url:'/'})).toBe(getTool('reverse-conversion').icon);
 });
 it('handles unsupported imports without throwing',()=>expect(libraryToolIcon({tool:'Unknown',url:'/tools/unknown'})).toBe(Calculator));
});
