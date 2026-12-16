export type PlotWindow={start:number;end:number};
export const FULL_PLOT:PlotWindow={start:0,end:1};
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export function plotWindow(start:number,end:number):PlotWindow{
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return FULL_PLOT;
 const span=clamp(end-start,0.025,1),center=(start+end)/2;
 const left=clamp(center-span/2,0,1-span);
 return {start:left,end:left+span};
}
export function zoomPlot(view:PlotWindow,factor:number,anchor=.5):PlotWindow{
 if(!Number.isFinite(factor)||factor<=0)return view;
 const span=view.end-view.start,position=clamp(anchor,0,1),next=clamp(span/factor,.025,1);
 const left=clamp(view.start+(span-next)*position,0,1-next);
 return {start:left,end:left+next};
}
export function panPlot(view:PlotWindow,fraction:number):PlotWindow{
 if(!Number.isFinite(fraction))return view;
 const span=view.end-view.start,left=clamp(view.start+fraction*span,0,1-span);
 return {start:left,end:left+span};
}
