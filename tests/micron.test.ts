import {describe,it,expect} from 'vitest';
import {analyzeMicronMeasurements,convertMicronValues,empiricalQuantile,parseMicronValues,MAX_MICRON_BOUNDARIES,MAX_MICRON_OBSERVATIONS,micronInterval} from '../src/lib/micron';
describe('continuous particle diameter analysis',()=>{
 it('sorts and deduplicates boundaries, preserving fractional observations and both tails',()=>{
  const m=analyzeMicronMeasurements([20,10,20],[0,9.999,10,19.999,20,22])!;
  expect(m.boundaries).toEqual([10,20]);
  expect(m.duplicates).toBe(1);
  expect(m.classes.map(r=>[r.lower,r.upper,r.count])).toEqual([[20,null,2],[10,20,2],[0,10,2]]);
  expect(m.classes.map(r=>r.cumulativeBelow)).toEqual([1,4/6,2/6]);
  expect(m.classes.reduce((a,r)=>a+r.fraction!,0)).toBeCloseTo(1,14);
 });
 it('keeps an open, unbounded class if no boundaries are supplied',()=>{
  const m=analyzeMicronMeasurements([],[])!;
  expect(m.classes).toEqual([{lower:0,upper:null,count:0,fraction:null,cumulativeBelow:null}]);
  expect(m.d50).toBeNull();
  expect(micronInterval(m.classes[0],String)).toBe('All sizes');
 });
 it('calculates linearly interpolated empirical quantiles and stable sample variance',()=>{
  const m=analyzeMicronMeasurements([5],[1,2,3,4,5])!;
  expect(m.d10).toBeCloseTo(1.4);expect(m.d50).toBe(3);expect(m.d90).toBeCloseTo(4.6);
  expect(m.mean).toBe(3);expect(m.sd).toBeCloseTo(Math.sqrt(2.5));
  expect(empiricalQuantile([1],.5)).toBe(1);
  expect(empiricalQuantile([],0)).toBeNull();
 });
 it('validates bounded decimal input and rejects invalid dimensions',()=>{
  expect(parseMicronValues('10, 20.5\n30; 4e1',24,false)).toEqual([10,20.5,30,40]);
  for(const value of ['NaN','Infinity','-5','0','1e999','1e-12','10abc','10/2'])expect(parseMicronValues(value,24,false)).toBeNull();
  expect(parseMicronValues('0',200,true)).toEqual([0]);
  expect(parseMicronValues(Array(MAX_MICRON_BOUNDARIES+1).fill(1).join(','),MAX_MICRON_BOUNDARIES,false)).toBeNull();
  expect(analyzeMicronMeasurements([1],Array(MAX_MICRON_OBSERVATIONS+1).fill(1))).toBeNull();
 });
 it('conserves observation count and assigns every exact threshold once',()=>{
  let seed=1729;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  for(let iteration=0;iteration<500;iteration++){
   const cuts=Array.from({length:1+Math.floor(random()*24)},()=>Math.floor(random()*1000)+1);
   const observations=Array.from({length:100},()=>Math.floor(random()*1200)/10).concat(cuts);
   const m=analyzeMicronMeasurements(cuts,observations)!;
   expect(m.classes.reduce((sum,r)=>sum+r.count,0)).toBe(observations.length);
   for(const row of m.classes)expect(row.count).toBe(observations.filter(x=>x>=row.lower&&(row.upper===null||x<row.upper)).length);
  }
 });
 it('rescales both decimal and scientific inputs without changing physical dimensions',()=>{
  const mm=convertMicronValues('12.5, 250, 1000','um','mm',24,false)!;
  expect(parseMicronValues(mm,24,false)).toEqual([.0125,.25,1]);
  expect(convertMicronValues(mm,'mm','um',24,false)).toBe('12.5, 250, 1000');
 });
});
