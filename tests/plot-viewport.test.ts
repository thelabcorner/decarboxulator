import {describe,it,expect} from 'vitest';
import {FULL_PLOT,zoomPlot,panPlot,plotWindow} from '../src/lib/plotViewport';
describe('chart viewport',()=>{
 it('zooms around the specified anchor',()=>{expect(zoomPlot(FULL_PLOT,2,0)).toEqual({start:0,end:.5});expect(zoomPlot(FULL_PLOT,2,1)).toEqual({start:.5,end:1})});
 it('bounds panning and zoom',()=>{expect(panPlot({start:.2,end:.6},-100).start).toBe(0);expect(panPlot({start:.2,end:.6},100).end).toBe(1);expect(zoomPlot(FULL_PLOT,1000).end-zoomPlot(FULL_PLOT,1000).start).toBeCloseTo(.025);expect(zoomPlot({start:.2,end:.6},.01)).toEqual(FULL_PLOT)});
 it('rejects invalid windows',()=>{expect(plotWindow(NaN,1)).toEqual(FULL_PLOT);expect(zoomPlot(FULL_PLOT,NaN)).toEqual(FULL_PLOT)});
});
