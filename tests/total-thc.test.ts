import {describe,it,expect} from 'vitest';
import {analyzeTotalThc,parseAssayValue} from '../src/lib/totalThc';
import {CONVERSION_RATIO} from '../src/lib/decarb';
import {validWorkspaceValue} from '../src/lib/workspacePayload';
describe('total THC assay reporting',()=>{
 it('matches the existing molecular-mass convention and published rounded reporting factor',()=>{
  const exact=analyzeTotalThc(1,20,'percent','dry','molecular',null)!;
  const rounded=analyzeTotalThc(1,20,'percent','dry','reporting',null)!;
  expect(exact.total).toBeCloseTo(1+20*CONVERSION_RATIO,12);
  expect(rounded.total).toBeCloseTo(18.54,12);
  expect(exact.neutral+exact.equivalent).toBeCloseTo(exact.total,12);
  expect(exact.rawSum-exact.correction).toBeCloseTo(exact.total,12);
  expect(exact.neutralShare!+exact.acidShare!).toBeCloseTo(1,12);
 });
 it('is invariant to concentration units',()=>{
  expect(analyzeTotalThc(10,200,'mg-g','as-received','molecular',10)).toEqual(analyzeTotalThc(1,20,'percent','as-received','molecular',10));
 });
 it('normalizes only as-received concentrations with measured moisture',()=>{
  const wet=analyzeTotalThc(1,20,'percent','as-received','reporting',10)!;
  expect(wet.dryTotal).toBeCloseTo(18.54/.9,12);
  expect(analyzeTotalThc(1,20,'percent','dry','reporting',10)!.dryTotal).toBeCloseTo(18.54,12);
  expect(analyzeTotalThc(1,20,'percent','as-received','reporting',null)!.dryTotal).toBeNull();
  expect(analyzeTotalThc(1,20,'percent','as-received','reporting',100)!.dryTotal).toBeNull();
  expect(analyzeTotalThc(40,50,'percent','as-received','reporting',20)!.dryInconsistent).toBe(true);
 });
 it('rejects nonphysical input and distinguishes explicit zero from missing',()=>{
  for(const [n,a] of [[-1,0],[NaN,1],[Infinity,1],[60,50]])expect(analyzeTotalThc(n,a,'percent','dry','molecular',null)).toBeNull();
  expect(analyzeTotalThc(0,0,'percent','dry','molecular',null)).toMatchObject({total:0,neutralShare:null,acidShare:null});
  expect(parseAssayValue('','percent').value).toBeNull();
  expect(parseAssayValue('0','percent').value).toBe(0);
  expect(parseAssayValue('1001','mg-g').value).toBeNull();
 });
 it('validates snapshot enums and numbers',()=>{
  expect(validWorkspaceValue('assayUnit','mg-g','percent')).toBe(true);
  expect(validWorkspaceValue('assayBasis','invalid','dry')).toBe(false);
  expect(validWorkspaceValue('assayMoisture','100','')).toBe(false);
  expect(validWorkspaceValue('assayThca','','')).toBe(true);
 });
});
