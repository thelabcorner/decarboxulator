import { chromium, webkit } from '@playwright/test';
import { startQASnapshot } from './qa-snapshot-server.mjs';
import assert from 'node:assert/strict';

const expected = [
 ['THCa → THC','thca-to-thc'], ['THC → THCa','thc-to-thca'], ['Batch yield','batch-yield'],
 ['THCa analyzer','thca-percentage'], ['Edible formulation','edible-dosage'], ['Vessel pressure','max-pressure'],
 ['Progress tracker','decarb-tracker'], ['Pressure tracker','pressure-tracker'], ['Scale resolution','scale-resolution'],
 ['Gauge resolution','gauge-resolution'], ['Cartridge formulation','cartridge-formulation'], ['Extract formulation','extract-formulation']
];
const snapshot = await startQASnapshot({snapshotName:'qa-integrated-studio-'+process.pid});
const failures=[]; let passes=0;
try {
 for(const engine of process.env.QA_ENGINE==='webkit'?[webkit]:[chromium]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
 try{
 for(const width of [320,390,768,1024,1121,1280,1440,1600,1920]){
  for(const theme of ['dark','light']){
   const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme,serviceWorkers:'block'});
   const page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   for(const [label,slug] of expected){
    try{
     errors.length=0;
     const response=await page.goto(snapshot.base+'/tools/'+slug+'/',{waitUntil:'domcontentloaded'});
     assert.equal(response?.status(),200);
     await page.locator('.workspace-stage').waitFor();
     await page.waitForFunction(theme=>document.documentElement.style.colorScheme===theme,theme,{timeout:5000});
     const nav=page.locator('.studio-tool-list');
     assert.equal(await nav.locator('a').count(),12);
     assert.equal(await nav.locator('a').filter({hasText:'v4'}).count(),12);
     assert.deepEqual(await nav.locator('.studio-nav-title').allTextContents(),expected.map(x=>x[0]));
     assert.equal(await nav.locator('[data-active="true"] .studio-nav-title').textContent(),label);
     const info=await page.evaluate(()=>{
      const viewport=document.querySelector('.content-main > .scroll-view__viewport');
      const box=viewport.getBoundingClientRect();
      const elements=[...viewport.querySelectorAll('.calculator-studio,.pressure-tracker-workbench,.pressure-tracker-header,.pressure-tracker-overview,.pressure-tracker-columns,.studio-panel,.workbench-tool-directory')];
      return {overflow:viewport.scrollWidth-viewport.clientWidth,root:document.documentElement.scrollWidth-innerWidth,bad:elements.filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>box.right+2||r.left<box.left-2||e.scrollWidth>e.clientWidth+3)}).map(e=>({class:e.className,delta:e.scrollWidth-e.clientWidth,width:Math.round(e.getBoundingClientRect().width)}))};
     });
     assert.ok(info.root<=1&&info.overflow<=2&&info.bad.length===0,JSON.stringify(info));
     if(slug==='pressure-tracker') {
      const layout=await page.locator('.pressure-tracker-workbench').evaluate(e=>({width:e.clientWidth,columns:getComputedStyle(e.querySelector('.pressure-tracker-columns')).gridTemplateColumns.split(' ').length}));
      assert.equal(layout.columns,layout.width<=760?1:2,JSON.stringify(layout));
     }
     const studio=page.locator('.calculator-studio');
     if(await studio.count()){
      assert.ok(await studio.evaluate(e=>{
       const input=e.querySelector('.calculator-app-input');
       const overview=e.querySelector('.calculator-app-overview');
       return input && overview && Boolean(input.compareDocumentPosition(overview)&Node.DOCUMENT_POSITION_FOLLOWING);
      }),'Input precedes result actions in keyboard and reading order');
      await studio.locator('.calculator-app-breakdown').click();
      assert.equal(await studio.getByRole('tab',{name:'Breakdown'}).evaluate(e=>e===document.activeElement),true);
      await studio.locator('.calculator-app-return').click();
      assert.equal(await studio.getByRole('tab',{name:'Calculator'}).evaluate(e=>e===document.activeElement),true);
     }
     assert.equal(errors.length,0,errors.join(';'));
     passes++;
    }catch(e){failures.push({width,theme,slug,error:String(e)});}
   }
   await context.close();
  }
 }
 }finally{await browser.close();}
 }
}finally{await snapshot.close();}
console.log(JSON.stringify({passes,failures},null,2));
if(failures.length)process.exitCode=1;
