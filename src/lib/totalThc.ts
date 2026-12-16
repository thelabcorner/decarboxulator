import { CONVERSION_RATIO, potentialTotalThcPercent, parseAmount } from './decarb';

export type AssayUnit='percent'|'mg-g';
export type AssayBasis='as-received'|'dry';
export type AssayFactor='molecular'|'reporting';
export const REPORTING_FACTOR=0.877;
export function parseAssayValue(raw:string,unit:AssayUnit){
 return parseAmount(raw,{max:unit==='percent'?100:1000});
}
export function analyzeTotalThc(thc:number,thca:number,unit:AssayUnit,basis:AssayBasis,factor:AssayFactor,moisture:number|null){
 if(!['percent','mg-g'].includes(unit)||!['as-received','dry'].includes(basis)||!['molecular','reporting'].includes(factor))return null;
 const scale=unit==='mg-g'?10:1,neutral=thc/scale,acid=thca/scale;
 const exact=potentialTotalThcPercent(neutral,acid);
 if(exact===null)return null;
 const ratio=factor==='reporting'?REPORTING_FACTOR:CONVERSION_RATIO;
 const equivalent=acid*ratio,total=factor==='molecular'?exact:neutral+equivalent;
 const dryFraction=basis==='dry'?1:moisture===null?null:1-moisture/100;
 const dryValid=dryFraction!==null&&Number.isFinite(dryFraction)&&dryFraction>0&&dryFraction<=1;
 const dryConsistent=dryValid&&(neutral+acid<=100*dryFraction!+1e-10);
 return {ratio,neutral,acid,equivalent,total,rawSum:neutral+acid,correction:acid*(1-ratio),
  neutralShare:total>0?neutral/total:null,acidShare:total>0?equivalent/total:null,
  dryTotal:dryConsistent?total/dryFraction!:null,
  dryInconsistent:dryValid&&!dryConsistent,
  moistureInvalid:moisture!==null&&!dryValid};
}
