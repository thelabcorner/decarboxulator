import {describe,it,expect} from 'vitest';
import {phaseState,TERPENES,saturationPressure} from '../src/lib/terpeneEquilibrium';
import {molecularEffusion,GAS_R} from '../src/lib/molecularEffusion';
describe('pure-component phase marker',()=>{
 for(const m of TERPENES)it(m.name+' compares total pressure to saturation in the correct direction',()=>{
  const t=(m.minK+m.maxK)/2,p=saturationPressure(m,t).value!;
  expect(phaseState(m,t,p).state).toBe('at-boundary');
  expect(phaseState(m,t,p*2)).toEqual({state:'not-boiling',ratio:.5});
  expect(phaseState(m,t,p/2)).toEqual({state:'boiling-favored',ratio:2});
  expect(phaseState(m,m.minK-1,p).state).toBe('unavailable');
  expect(phaseState(m,t,0).state).toBe('unavailable');
 });
});
describe('ideal molecular aperture model',()=>{
 const base={partialPa:1,temperatureK:300,molarMassKg:.028,volumeM3:.001,diameterM:1e-6,meanFreePathM:1e-3};
 it('satisfies gas inventory, mass flow and exponential depletion identities',()=>{
  const r=molecularEffusion(base);
  expect(r.status).toBe('ok');if(r.status!=='ok')throw Error();
  expect(r.inventoryKg).toBeCloseTo(base.partialPa*base.volumeM3*base.molarMassKg/(GAS_R*base.temperatureK),15);
  expect(r.initialKgPerS*r.timeConstantS/r.inventoryKg).toBeCloseTo(1,12);
  expect(Math.exp(-r.halfLifeS/r.timeConstantS)).toBeCloseTo(.5,12);
 });
 it('volume scales inventory and depletion time, not initial flow',()=>{
  const a=molecularEffusion(base),b=molecularEffusion({...base,volumeM3:base.volumeM3*2});
  if(a.status!=='ok'||b.status!=='ok')throw Error();
  expect(b.initialKgPerS).toBe(a.initialKgPerS);
  expect(b.inventoryKg/a.inventoryKg).toBeCloseTo(2,12);
  expect(b.halfLifeS/a.halfLifeS).toBeCloseTo(2,12);
 });
 it('rejects transitional flow and invalid inputs',()=>{
  expect(molecularEffusion({...base,meanFreePathM:base.diameterM}).status).toBe('regime');
  for(const p of [0,-1,NaN,Infinity])expect(molecularEffusion({...base,partialPa:p}).status).toBe('invalid');
 });
});
