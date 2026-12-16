/** Ideal, isothermal, free-molecular escape from a finite gas reservoir into vacuum.
 * No liquid replenishment, pump/pipe conductance, evaporation or mixture kinetics.
 * A conservative Knudsen number gate rejects continuum/transitional flow.
 */
export const GAS_R=8.31446261815324;
export type EffusionInput={partialPa:number;temperatureK:number;molarMassKg:number;volumeM3:number;diameterM:number;meanFreePathM:number};
export function molecularEffusion(s:EffusionInput){
 const {partialPa:p,temperatureK:t,molarMassKg:m,volumeM3:v,diameterM:d,meanFreePathM:l}=s;
 if(![p,t,m,v,d,l].every(x=>Number.isFinite(x)&&x>0))return {status:'invalid' as const};
 const kn=l/d;
 if(!Number.isFinite(kn)||kn<10)return {status:'regime' as const,kn};
 const area=Math.PI*d*d/4;
 const conductance=area*Math.sqrt(GAS_R*t/(2*Math.PI*m));
 const inventoryKg=p*v*m/(GAS_R*t);
 const initialKgPerS=p*area*Math.sqrt(m/(2*Math.PI*GAS_R*t));
 const timeConstantS=v/conductance;
 if(![area,conductance,inventoryKg,initialKgPerS,timeConstantS].every(x=>Number.isFinite(x)&&x>0))return {status:'invalid' as const};
 return {status:'ok' as const,kn,inventoryKg,initialKgPerS,timeConstantS,halfLifeS:Math.LN2*timeConstantS,concentrationKgM3:inventoryKg/v};
}
