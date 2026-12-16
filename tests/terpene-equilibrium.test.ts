import {describe,it,expect} from 'vitest';
import {TERPENES,PRESSURE_UNITS,pressurePa,toKelvin,fromKelvin,boilingTemperature,saturationPressure,pressureRange,sampleSaturation} from '../src/lib/terpeneEquilibrium';
import {validWorkspaceValue} from '../src/lib/workspacePayload';

describe('pure-liquid equilibrium correlations',()=>{
 for(const m of TERPENES){
  it(m.name+' is monotone, positive, invertible and range bounded',()=>{
   const pts=sampleSaturation(m,257);
   for(let i=0;i<pts.length;i++){
    const {t,p}=pts[i];expect(p).toBeGreaterThan(0);
    if(i)expect(p).toBeGreaterThan(pts[i-1].p);
    const inv=boilingTemperature(m,p);expect(inv.status).toBe('in-range');
    expect(inv.value).toBeCloseTo(t,7);
   }
   const [lo,hi]=pressureRange(m);
   expect(boilingTemperature(m,lo*.99).status).toBe('below-range');
   expect(boilingTemperature(m,hi*1.01).status).toBe('above-range');
   expect(saturationPressure(m,m.minK-1).value).toBeNull();
   expect(saturationPressure(m,m.maxK+1).value).toBeNull();
   for(const x of [0,-1,NaN,Infinity])expect(boilingTemperature(m,x).value).toBeNull();
   expect(m.sourceUrl).toMatch(/^https:\/\//);
  });
 }
 it('agrees with independent published R-(+)-limonene points (Vilas-Boas 2024 Table S2)',()=>{
  const m=TERPENES.find(m=>m.id==='limonene')!;
  for(const [t,pKpa] of [[358.1,5],[375.1,9.9],[386.1,14.9],[394.3,19.9],[406.4,29.8],[415.6,39.8],[423.3,49.6],[429.5,59.7],[434.8,69.7],[439.5,79.8],[443.9,89.7],[445.5,94.3]]){
   expect(Math.abs(saturationPressure(m,t).value!/(1000*pKpa)-1)).toBeLessThan(.09);
  }
 });
 it('agrees with independent linalool measured points (Beuning 2023 Table 2)',()=>{
  const m=TERPENES.find(m=>m.id==='linalool')!;
  for(const [t,p] of [[314.13,87.7],[324.14,181.8],[334.14,365],[344.1,680],[354.11,1230]]){
   expect(Math.abs(saturationPressure(m,t).value!/p-1)).toBeLessThan(.08);
  }
 });
 it('preserves absolute-pressure and temperature units exactly within floating precision',()=>{
  expect(pressurePa(760,'Torr')).toBeCloseTo(101325,8);
  expect(pressurePa(760000,'mTorr')).toBeCloseTo(101325,8);
  expect(pressurePa(1,'atm')).toBe(101325);
  for(const u of Object.keys(PRESSURE_UNITS) as (keyof typeof PRESSURE_UNITS)[])expect(pressurePa(101325/PRESSURE_UNITS[u],u)).toBeCloseTo(101325,8);
  expect(toKelvin(-40,'F')).toBeCloseTo(233.15,10);
  expect(fromKelvin(273.15,'F')).toBe(32);
  expect(pressurePa(0,'Pa')).toBeNull();
 });
 it('restores safe typed snapshots, including negative temperatures',()=>{
  expect(validWorkspaceValue('terpeneTemperature','-10','100')).toBe(true);
  expect(validWorkspaceValue('terpenePressure','1e-2','10')).toBe(true);
  expect(validWorkspaceValue('terpenePressure','0','10')).toBe(false);
  expect(validWorkspaceValue('terpenePressureUnit','psig','kPa')).toBe(false);
  expect(validWorkspaceValue('terpeneId','linalool','alpha-pinene')).toBe(true);
  expect(validWorkspaceValue('terpeneId','unknown','alpha-pinene')).toBe(false);
 });
});
