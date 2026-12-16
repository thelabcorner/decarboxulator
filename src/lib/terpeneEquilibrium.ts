/**
 * Pure-liquid saturation correlations. All public calculations use kelvin
 * and pascal; source-specific coefficient conventions remain explicit.
 * No extrapolation, mixture equilibrium, or mass-loss prediction.
 */
type Antoine = {kind:'antoine'; a:number; b:number; c:number; pressureScalePa:number};
type Wagner = {kind:'wagner'; a:number; b:number; c:number; d:number; criticalK:number; criticalPa:number};
export type SaturationModel = {
  id:string; name:string; cas:string; formula:string; color:string;
  minK:number; maxK:number; source:string; sourceUrl:string;
  correlation:Antoine|Wagner;
  family?:'nitrogen heterocycle'|'oxygenated terpene';
  meltingK?:number;
};
const nist=(cas:string)=>'https://webbook.nist.gov/cgi/cbook.cgi?ID=C'+cas.replace(/-/g,'')+'&Mask=4';
const antoine=(a:number,b:number,c:number,pressureScalePa=100000):Antoine=>({kind:'antoine',a,b,c,pressureScalePa});
export const TERPENES:readonly SaturationModel[]=[
 {id:'alpha-pinene',name:'α-Pinene',cas:'80-56-8',formula:'C10H16',color:'#8cbf70',minK:292.59,maxK:428.91,source:'NIST SRD 69 · Hawkins & Armstrong (1954)',sourceUrl:nist('80-56-8'),correlation:antoine(3.92161,1411.869,-68.817)},
 {id:'beta-pinene',name:'β-Pinene',cas:'127-91-3',formula:'C10H16',color:'#79a5cf',minK:291.86,maxK:439.06,source:'NIST SRD 69 · Hawkins & Armstrong (1954)',sourceUrl:nist('127-91-3'),correlation:antoine(3.94631,1465.029,-67.626)},
 {id:'myrcene',name:'β-Myrcene',cas:'123-35-3',formula:'C10H16',color:'#d8ae69',minK:287.7,maxK:444.7,source:'NIST SRD 69 · Stull (1947)',sourceUrl:nist('123-35-3'),correlation:antoine(4.56112,1849.102,-38.899)},
 {id:'limonene',name:'R-(+)-Limonene',cas:'5989-27-5',formula:'C10H16',color:'#e6a36a',minK:358.1,maxK:445.5,source:'Vilas-Boas et al. (2024) · Tables S2–S3',sourceUrl:'https://path.web.ua.pt/publications/1-s2.0-S1876107024000269-main_SI.pdf',correlation:antoine(9.774,2001.397,-28.741,1)},
 {id:'terpinolene',name:'Terpinolene',cas:'586-62-9',formula:'C10H16',color:'#b9a0db',minK:313.7,maxK:452.1,source:'NIST SRD 69 · Pickett & Peterson (1929)',sourceUrl:nist('586-62-9'),correlation:antoine(2.95742,934.936,-146.641)},
 {id:'linalool',name:'Linalool',cas:'78-70-6',formula:'C10H18O',color:'#d78eac',minK:270,maxK:425,source:'Beuning et al. (2023) · Table 4, equation 7',sourceUrl:'https://doi.org/10.1021/acs.jced.3c00360',correlation:{kind:'wagner',a:-14.395,b:17.472,c:-20.137,d:2.5165,criticalK:668,criticalPa:2907000}},
 {id:'alpha-terpineol',name:'α-Terpineol',cas:'98-55-5',formula:'C10H18O',color:'#68b6af',minK:357,maxK:490.1,source:'NIST SRD 69 · Pickett & Peterson (1929)',sourceUrl:nist('98-55-5'),correlation:antoine(4.42892,1844.962,-74.617)},
 {id:'carvacrol',name:'Carvacrol',cas:'499-75-2',formula:'C10H14O',color:'#d69b83',minK:343,maxK:510,source:'NIST SRD 69 · Stull (1947)',sourceUrl:nist('499-75-2'),correlation:antoine(5.34179,2549.857,-32.705)},
 {id:'camphene',name:'Camphene',cas:'79-92-5',formula:'C10H16',color:'#8fa5e0',minK:330,maxK:433.7,source:'NIST SRD 69 · Stull (1947); lower limit restricted above nominal melting interval',sourceUrl:nist('79-92-5'),correlation:antoine(4.73866,1893.487,-33.855)},
 {id:'p-cymene',name:'p-Cymene',cas:'99-87-6',formula:'C10H14',color:'#b9bf78',minK:380.19,maxK:451.57,source:'NIST SRD 69 · McDonald, Shrader & Stull (1959)',sourceUrl:nist('99-87-6'),correlation:antoine(4.16214,1599.29,-65.491)},
 {id:'fenchone',name:'(+)-Fenchone',cas:'4695-62-9',formula:'C10H16O',color:'#77b9d2',minK:301,maxK:464,family:'oxygenated terpene',source:'NIST SRD 69 · Stull (1947)',sourceUrl:nist('4695-62-9'),correlation:antoine(4.76003,2055.813,-31.729)},
 {id:'geranyl-acetate',name:'Geranyl acetate',cas:'105-87-3',formula:'C12H20O2',color:'#c8a0a0',minK:346.7,maxK:516.5,family:'oxygenated terpene',source:'NIST SRD 69 · Stull (1947)',sourceUrl:nist('105-87-3'),correlation:antoine(5.44879,2673.055,-25.54)},
 {id:'skatole',name:'Skatole (3-methylindole)',cas:'83-34-1',formula:'C9H9N',color:'#b5a4cb',minK:369,maxK:539.4,meltingK:368.25,family:'nitrogen heterocycle',source:'NIST SRD 69 · Stull (1947); lower endpoint restricted above reported melting point (Cowley & Partington, 1936)',sourceUrl:nist('83-34-1'),correlation:antoine(5.43191,2685.55,-44.739)},
];
export const PRESSURE_UNITS={Pa:1,kPa:1000,bar:100000,atm:101325,Torr:101325/760,mTorr:101325/760000,psia:6894.757293168} as const;
export type EquilibriumPressureUnit=keyof typeof PRESSURE_UNITS;
export type EquilibriumTemperatureUnit='C'|'F'|'K';
export const toKelvin=(x:number,u:EquilibriumTemperatureUnit)=>u==='K'?x:u==='C'?x+273.15:(x-32)*5/9+273.15;
export const fromKelvin=(x:number,u:EquilibriumTemperatureUnit)=>u==='K'?x:u==='C'?x-273.15:(x-273.15)*9/5+32;
export function pressurePa(value:number,unit:EquilibriumPressureUnit):number|null {
 const p=value*PRESSURE_UNITS[unit];
 return Number.isFinite(p)&&p>0?p:null;
}
function validModel(m:SaturationModel):boolean {
 const c=m.correlation;
 return Number.isFinite(m.minK)&&Number.isFinite(m.maxK)&&m.minK>0&&m.maxK>m.minK&&
 (c.kind==='antoine'?Number.isFinite(c.a)&&Number.isFinite(c.b)&&c.b>0&&Number.isFinite(c.c)&&m.minK+c.c>0&&Number.isFinite(c.pressureScalePa)&&c.pressureScalePa>0:
 [c.a,c.b,c.c,c.d,c.criticalK,c.criticalPa].every(Number.isFinite)&&c.criticalK>m.maxK&&c.criticalPa>0);
}
function lnPressure(m:SaturationModel,t:number):number {
 const c=m.correlation;
 if(c.kind==='antoine')return Math.log(c.pressureScalePa)+Math.LN10*(c.a-c.b/(t+c.c));
 const tau=1-t/c.criticalK;
 return Math.log(c.criticalPa)+c.criticalK/t*(c.a*tau+c.b*tau**1.5+c.c*tau**2.5+c.d*tau**5);
}
export type EquilibriumResult={status:'in-range';value:number}|{status:'below-range'|'above-range'|'invalid';value:null};
const unavailable=(status:'below-range'|'above-range'|'invalid'):EquilibriumResult=>({status,value:null});
export function saturationPressure(m:SaturationModel,t:number):EquilibriumResult {
 if(!validModel(m)||!Number.isFinite(t)||t<=0)return unavailable('invalid');
 if(t<m.minK-1e-9)return unavailable('below-range');
 if(t>m.maxK+1e-9)return unavailable('above-range');
 const p=Math.exp(lnPressure(m,Math.max(m.minK,Math.min(t,m.maxK))));
 return p>0&&Number.isFinite(p)?{status:'in-range',value:p}:unavailable('invalid');
}
export function pressureRange(m:SaturationModel):readonly [number,number] {
 const lo=saturationPressure(m,m.minK),hi=saturationPressure(m,m.maxK);
 return [lo.value??NaN,hi.value??NaN];
}
export function boilingTemperature(m:SaturationModel,p:number):EquilibriumResult {
 if(!validModel(m)||!Number.isFinite(p)||p<=0)return unavailable('invalid');
 const lp=Math.log(p),low=lnPressure(m,m.minK),high=lnPressure(m,m.maxK);
 if(!Number.isFinite(low)||!Number.isFinite(high)||high<=low)return unavailable('invalid');
 if(lp<low-1e-12)return unavailable('below-range');
 if(lp>high+1e-12)return unavailable('above-range');
 if(Math.abs(lp-low)<=1e-12)return {status:'in-range',value:m.minK};
 if(Math.abs(lp-high)<=1e-12)return {status:'in-range',value:m.maxK};
 const c=m.correlation;
 if(c.kind==='antoine'){
   const divisor=c.a-(lp-Math.log(c.pressureScalePa))/Math.LN10;
   if(!(divisor>0))return unavailable('invalid');
   const t=c.b/divisor-c.c;
   return Number.isFinite(t)&&t>=m.minK-1e-8&&t<=m.maxK+1e-8?{status:'in-range',value:Math.max(m.minK,Math.min(t,m.maxK))}:unavailable('invalid');
 }
 // Certified bounded solve on the monotonic liquid-vapor fit, in log-pressure.
 let a=m.minK,b=m.maxK;
 for(let i=0;i<64&&b-a>1e-10;i++){
   const t=(a+b)/2;
   if(lnPressure(m,t)<lp)a=t;else b=t;
 }
 return {status:'in-range',value:(a+b)/2};
}
/** Compare a measured operating point with a pure-liquid saturation boundary.
 * Equality tolerance is numerical only, not experimental uncertainty. */
export type PhaseState='boiling-favored'|'not-boiling'|'at-boundary'|'unavailable';
export function phaseState(m:SaturationModel,t:number,p:number):{state:PhaseState;ratio:number|null}{
 const sat=saturationPressure(m,t).value;
 if(sat===null||!Number.isFinite(p)||p<=0)return {state:'unavailable',ratio:null};
 const difference=Math.log(sat)-Math.log(p);
 const ratio=sat/p;
 return {state:Math.abs(difference)<=1e-9?'at-boundary':difference>0?'boiling-favored':'not-boiling',ratio:Number.isFinite(ratio)?ratio:null};
}
export function sampleSaturation(m:SaturationModel,count=80){
 const n=Math.max(2,Math.min(512,Math.floor(count)||80));
 return Array.from({length:n},(_,i)=>{
  const t=m.minK+(m.maxK-m.minK)*i/(n-1);
  return {t,p:saturationPressure(m,t).value!};
 });
}
