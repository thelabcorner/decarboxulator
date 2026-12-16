import {chromium,webkit} from '@playwright/test';
import assert from 'node:assert/strict';
import {startQASnapshot} from './qa-snapshot-server.mjs';

const snapshot=await startQASnapshot({snapshotName:'qa-compound-ledger-'+process.pid});
let passed=0;
try {
 for(const [engine,options] of [[chromium,{channel:'chrome',headless:true}],[webkit,{headless:true}]]){
  const browser=await engine.launch(options);
  try {
   for(const width of [320,390,1024,1440,1920]){
    for(const theme of ['light','dark']){
     const ctx=await browser.newContext({viewport:{width,height:800},colorScheme:theme,hasTouch:width<500,serviceWorkers:'block'});
     const page=await ctx.newPage();
     const errors=[];page.on('pageerror',e=>errors.push(e.message));
     for(const route of ['cartridge-formulation','extract-formulation']){
      await page.goto(snapshot.base+'/tools/'+route+'/',{waitUntil:'networkidle'});
      const cards=page.locator('.compound-card');
      assert.ok(await cards.count()>0);
      const first=cards.first(), trigger=first.locator('.studio-compact-trigger');
      const geometry=await first.evaluate(e=>{
       const r=e.getBoundingClientRect(), button=e.querySelector('.compound-card-remove').getBoundingClientRect();
       return {height:r.height,overflow:e.scrollWidth-e.clientWidth,buttonRight:button.right,right:r.right,color:e.style.getPropertyValue('--compound-color')};
      });
      assert.ok(geometry.height<115&&geometry.overflow<=1&&geometry.buttonRight<=geometry.right+1&&geometry.color,JSON.stringify(geometry));
      await trigger.click();
      const popup=page.locator('.studio-compact-menu');
      await popup.waitFor({state:'visible'});
      const viewport=popup.locator('.scroll-view__viewport');
      assert.equal(await viewport.count(),1);
      assert.equal(await viewport.getAttribute('tabindex'),'-1');
      assert.ok(await popup.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}));
      await page.keyboard.press('End');
      assert.ok(await popup.getByRole('menuitemradio').last().evaluate(e=>{
       const b=e.getBoundingClientRect(),v=e.closest('.scroll-view__viewport').getBoundingClientRect();
       return document.activeElement===e&&b.bottom<=v.bottom+2&&b.top>=v.top-2;
      }),'End must scroll the focused choice into view');
      await page.keyboard.press('Home');
      assert.ok(await popup.getByRole('menuitemradio').first().evaluate(e=>{
       const b=e.getBoundingClientRect(),v=e.closest('.scroll-view__viewport').getBoundingClientRect();
       return document.activeElement===e&&b.top>=v.top-2&&b.bottom<=v.bottom+2;
      }),'Home must scroll to the first option');
      await page.keyboard.press('Escape');
      assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
      assert.equal(await popup.count(),0);
      await trigger.click();
      await page.keyboard.press('Tab');
      assert.equal(await page.locator('#cart-parts-0').evaluate(e=>e===document.activeElement),true);
      assert.equal(await popup.count(),0);
      await trigger.click();
      const overflow=await viewport.evaluate(e=>e.scrollHeight-e.clientHeight);
      if(overflow>1){
       await viewport.evaluate(e=>e.scrollTop=e.scrollHeight);
       await page.waitForTimeout(100);
       assert.ok(await popup.isVisible(),'internal menu scroll must not dismiss');
       assert.ok(await viewport.evaluate(e=>e.scrollTop>0));
       assert.equal(await popup.locator('.scroll-view__thumb').count(),1);
      }
      await page.keyboard.press('Escape');
      assert.deepEqual(errors,[]);
      passed++;
     }
     await ctx.close();
    }
   }
  }finally{await browser.close();}
 }
}finally{await snapshot.close();}
console.log('PASS '+passed+' formulation ledger viewport/theme/browser cases');
