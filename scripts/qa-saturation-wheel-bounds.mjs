import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const url='http://127.0.0.1:4317/tools/terpene-boiling-points/';
for(const engine of [chromium,webkit]){
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{for(const width of [768,1440,1920]){
 const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
 assert.equal((await p.goto(url,{waitUntil:'networkidle'})).status(),200);
 const chart=p.locator('.saturation-explorer').first(),v=chart.locator('.saturation-gesture-viewport'),z=chart.locator('.saturation-zoom');
 await v.scrollIntoViewIfNeeded();
 const position=()=>v.evaluate(e=>{const out=[window.scrollX,window.scrollY];for(let n=e.parentElement;n;n=n.parentElement)out.push(n.scrollLeft,n.scrollTop);return out});
 const wheel=async delta=>{const box=await v.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.wheel(0,delta);await p.waitForTimeout(100)};
 await expect(z).toHaveText('1×');let before=await position();
 for(let i=0;i<3;i++)await wheel(320);
 assert.deepEqual(await position(),before,'page moved at minimum zoom');await expect(z).toHaveText('1×');
 for(let i=0;i<8;i++)await wheel(-320);
 await expect(z).toHaveText('40×');before=await position();
 for(let i=0;i<3;i++)await wheel(-320);
 assert.deepEqual(await position(),before,'page moved at maximum zoom');await expect(z).toHaveText('40×');
 for(let i=0;i<8;i++)await wheel(320);
 await expect(z).toHaveText('1×');
 assert.deepEqual(await position(),before,'page moved during reverse zoom');
 console.log('PASS',engine.name(),width,'both bounds capture wheel; reverse zoom works');
 await p.close();
 }}finally{await b.close()}
}
