import {describe,it,expect} from 'vitest';
import {TOOLS,TOOL_GROUPS,TOOL_NAV_GROUPS,NAV_ITEMS,APP_MAJOR_VERSION,FAQ_PATH,GUIDE_PATH} from '../src/lib/site';

describe('sidebar tool taxonomy',()=>{
 it('partitions every calculator exactly once',()=>{
  const ids=TOOL_GROUPS.flatMap(group=>[...group.tools]);
  expect(ids).toHaveLength(TOOLS.length);
  expect(new Set(ids).size).toBe(TOOLS.length);
  expect([...ids].sort()).toEqual(TOOLS.map(t=>t.id).sort());
 });
 it('keeps pressure tracking experimental without moving the gravimetric tracker or vessel pressure calculator',()=>{
  const experimental=TOOL_GROUPS.find(group=>group.id==='experimental');
  expect(experimental?.tools).toEqual(['pressure-tracker','multi-cannabinoid-tracker']);
  expect(TOOL_GROUPS.find(group=>group.id==='conversion')?.tools).toContain('tracker');
  expect(TOOL_GROUPS.find(group=>group.id==='measurement')?.tools).toEqual(['scale-resolution','gauge-resolution','micron-calculator']);
  expect(TOOL_GROUPS.find(group=>group.id==='properties')?.tools).toContain('pressure');
 });
 it('exposes a single FAQ reference in navigation',()=>{
   expect(FAQ_PATH).toBe(GUIDE_PATH);
   expect(NAV_ITEMS.filter(item=>item.path===FAQ_PATH||item.path==='/faq')).toEqual([{path:GUIDE_PATH,name:'FAQ',icon:NAV_ITEMS.find(item=>item.path===GUIDE_PATH)?.icon,version:null}]);
 });
 it('uses the same grouped navigation model for all calculator entries',()=>{
  const entries=TOOL_NAV_GROUPS.flatMap(group=>group.items);
  expect(NAV_ITEMS.filter(item=>item.version===APP_MAJOR_VERSION)).toEqual(entries);
  expect(new Set(TOOL_NAV_GROUPS.map(group=>group.id)).size).toBe(TOOL_NAV_GROUPS.length);
  for(const group of TOOL_NAV_GROUPS)expect(group.items.length).toBeGreaterThan(0);
 });
});
