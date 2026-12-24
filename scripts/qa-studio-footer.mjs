import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
const routes=['/','/faq','/learn/decarboxylation-math','/learn/decarb-progress-by-weight','/learn/decarb-vessel-pressure','/learn/thca-mass-loss','/learn/total-thc-formula','/learn/scale-resolution',...['thca-to-thc','thc-to-thca','batch-yield','thca-percentage','edible-dosage','max-pressure','decarb-tracker','pressure-tracker','scale-resolution','gauge-resolution','cartridge-formulation','extract-formulation','terpene-boiling-points'].map(x=>'/tools/'+x)];
let passed=0;
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{
  for(const width of [320,390,768,1440,1920])for(const theme of ['dark','light']){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme:theme,hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    for(const route of (width===1440?routes:['/faq'])){
     const errors=[];const listener=e=>errors.push(e.message);page.on('pageerror',listener);
     const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
     assert.equal(response.status(),200,route);
     const footer=page.locator('.studio-closing-footer');
     await footer.waitFor();
     await page.waitForFunction(theme=>document.documentElement.classList.contains('dark')===(theme==='dark'),theme);
     await page.waitForLoadState('networkidle');
     assert.equal(await footer.count(),1);
     assert.equal(await footer.locator('nav a').count(),16);
     const geo=await footer.evaluate(e=>({height:e.offsetHeight,width:e.clientWidth,overflow:e.scrollWidth-e.clientWidth,order:e.previousElementSibling?.classList.contains('research-footer'),nav:getComputedStyle(e.querySelector('nav')).gridTemplateColumns,mask:getComputedStyle(e.querySelector('.studio-closing-art')).maskImage!=='none',icons:e.querySelectorAll('nav a svg').length,edgePixels:e.querySelector('.studio-closing-art canvas').width*e.querySelector('.studio-closing-art canvas').height,edgeSquare:(()=>{const c=e.querySelector('.studio-closing-art canvas');const b=c.getBoundingClientRect();return Math.abs(b.width/c.width-6)<.01&&Math.abs(b.height/c.height-6)<.01})()}));
     assert.ok(geo.overflow<=1&&geo.order&&geo.mask&&geo.icons===16&&geo.edgePixels<=748&&geo.edgeSquare,JSON.stringify(geo));
     assert.deepEqual(errors,[]);
     page.off('pageerror',listener);passed++;
     if(route==='/faq'){
      await footer.scrollIntoViewIfNeeded();
      console.log(engine.name(),width,theme,JSON.stringify(geo));
      if(engine===chromium&&theme==='dark'&&(width===390||width===1920))console.log('IMAGE:'+(await footer.screenshot({type:'jpeg',quality:75})).toString('base64'));
     }
    }
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS',passed,'footer cases');
