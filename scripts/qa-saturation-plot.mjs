import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
for(const engine of [chromium,webkit]){
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{for(const width of [320,390,768,1440,1920])for(const theme of ['light','dark']){
 const p=await b.newPage({viewport:{width,height:1000},colorScheme:theme,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const response=await p.goto('http://127.0.0.1:4317/tools/terpene-boiling-points/',{waitUntil:'networkidle'});
 assert.equal(response.status(),200);
 const chart=p.locator('.saturation-explorer').first();await chart.waitFor();
 const zoom=chart.locator('.saturation-zoom');
 await chart.getByRole('button',{name:'Zoom in',exact:true}).click();await expect(zoom).toHaveText('1.5×');
 await chart.getByRole('button',{name:'Reset chart',exact:true}).click();await expect(zoom).toHaveText('1×');
 await chart.getByRole('button',{name:/Curves/}).click();await chart.getByRole('button',{name:/β-Pinene/}).click();await expect(chart.locator('polyline[data-compound]')).toHaveCount(2);
 await chart.getByRole('button',{name:'Close curve picker'}).click();
 const v=chart.locator('.saturation-gesture-viewport');await v.click();await expect(chart.locator('.saturation-readout')).toContainText('β-Pinene');
 await v.focus();await p.keyboard.press('+');await expect(zoom).toHaveText('1.5×');
 await v.focus();await p.keyboard.press('Home');await expect(zoom).toHaveText('1×');
 await chart.getByRole('button',{name:'Remove β-Pinene'}).click();await expect(chart.locator('polyline[data-compound]')).toHaveCount(1);
 const geo=await chart.evaluate(e=>({w:e.clientWidth,overflow:e.scrollWidth-e.clientWidth,doc:document.documentElement.scrollWidth-innerWidth}));
 assert.ok(geo.overflow<=1&&geo.doc<=1,JSON.stringify(geo));assert.deepEqual(errors,[]);
 console.log('PASS',engine.name(),width,theme,JSON.stringify(geo));await p.close();
 }}finally{await b.close()}
}
