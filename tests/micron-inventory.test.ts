import {describe,it,expect} from 'vitest';
import {groupRecordedFractions,rangeKey,nominalStack,parseApertures,unionRanges,intersectRanges,parseRecordedFractions,summarizeFractions,type RecordedFraction} from '../src/lib/micron';
import {validWorkspaceValue} from '../src/lib/workspacePayload';
import {buildShareUrl,readSharedState} from '../src/lib/share';
const row=(id:string,lower:number,upper:number|null,massG:number|null,included=true):RecordedFraction=>({id,lower,upper,massG,included});
describe('nominal size interval inventory',()=>{
 it('partitions nominal aperture labels, including continuous boundaries and both tails',()=>{
  const x=nominalStack([10,20.5,10])!;
  expect(x.ranges).toEqual([{lower:20.5,upper:null},{lower:10,upper:20.5}]);
  expect(x.passThrough).toEqual({lower:0,upper:10});
  expect(parseApertures('10, 20.5, 10')).toEqual([20.5,10]);
  expect(parseApertures('0')).toBeNull();
  expect(nominalStack([NaN])).toBeNull();
 });
 it('merges adjacent and overlapping intervals without filling gaps',()=>{
  expect(unionRanges([{lower:20,upper:30},{lower:10,upper:20},{lower:25,upper:40},{lower:60,upper:null}])).toEqual([{lower:60,upper:null},{lower:10,upper:40}]);
  expect(intersectRanges({lower:10,upper:20},{lower:20,upper:30})).toBeNull();
  expect(intersectRanges({lower:10,upper:null},{lower:15,upper:30})).toEqual({lower:15,upper:30});
 });
 it('retains each recorded independent mass and distinguishes unknown and zero',()=>{
  const rows=[row('a',10,20,2),row('b',15,30,3),row('c',40,50,null),row('d',60,null,0),row('e',80,90,5,false)];
  const x=summarizeFractions(rows);
  expect(x.total).toBe(10);expect(x.selectedMass).toBe(5);
  expect(x.unweighed).toBe(1);expect(x.selectedUnweighed).toBe(1);
  expect(x.shares.map(r=>r.share)).toEqual([.2,.3,null,0,.5]);
  expect(x.intervals).toEqual([{lower:40,upper:50},{lower:10,upper:30}]);
  expect(x.overlaps).toEqual([{a:'a',b:'b',range:{lower:15,upper:20}}]);
  nominalStack([5,12,22,40]);
  expect(summarizeFractions(rows)).toEqual(x);
 });
 it('does not infer shares if known total is zero',()=>{
  const x=summarizeFractions([row('a',0,5,0),row('b',5,10,null)]);
  expect(x.shares.map(r=>r.share)).toEqual([null,null]);
  expect(x.intervals).toEqual([{lower:5,upper:10}]);
 });
 it('validates saved rows and round-trips exact snapshot fields',()=>{
  const rows=[row('one',5,10,2.3),row('two',10,null,null,false)];
  const raw=JSON.stringify(rows);
  expect(parseRecordedFractions(raw)).toEqual(rows);
  expect(parseRecordedFractions(JSON.stringify([rows[0],rows[0]]))).toBeNull();
  expect(parseRecordedFractions(JSON.stringify([row('a',10,5,2)]))).toBeNull();
  expect(parseRecordedFractions(JSON.stringify([row('a',0,5,-1)]))).toBeNull();
  expect(validWorkspaceValue('micronFractions',raw,'[]')).toBe(true);
  const fields={unit:'g',micronBags:'20,10',micronFractions:raw};
  expect(readSharedState(new URL(buildShareUrl('https://example.org/tools/micron-calculator',fields,fields)).search,fields)).toEqual(fields);
 });
});
describe('integrated aperture record identity',()=>{
 it('matches only exact intervals, preserves original data and reattaches on restoration',()=>{
  const original=nominalStack([10,20.5])!;
  const rows=[row('top',20.5,null,3),row('mid',10,20.5,2),row('tail',0,10,0),row('external',15,30,5)];
  const before=JSON.stringify(rows);
  const first=groupRecordedFractions([...original.ranges,original.passThrough],rows);
  expect(first.groups.get(rangeKey(original.ranges[1]))).toEqual([rows[1]]);
  expect(first.detached).toEqual([rows[3]]);
  const changed=nominalStack([10])!;
  const next=groupRecordedFractions([...changed.ranges,changed.passThrough],rows);
  expect(next.groups.get(rangeKey(changed.ranges[0]))).toEqual([]);
  expect(next.detached).toEqual([rows[0],rows[1],rows[3]]);
  expect(next.groups.get(rangeKey(changed.passThrough))).toEqual([rows[2]]);
  expect(groupRecordedFractions([...original.ranges,original.passThrough],rows)).toEqual(first);
  expect(JSON.stringify(rows)).toBe(before);
 });
 it('keeps separate records for identical intervals and does not duplicate inventory',()=>{
  const rows=[row('a',10,20,2),row('b',10,20,3)];
  const grouped=groupRecordedFractions([{lower:10,upper:20}],rows);
  expect(grouped.groups.get('10:20')).toEqual(rows);
  expect(grouped.detached).toEqual([]);
  expect(summarizeFractions(rows).total).toBe(5);
 });
});
