import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
import { startQASnapshot } from './qa-snapshot-server.mjs';
import { mkdirSync } from 'node:fs';
const snapshot=process.env.SMOKE_URL?null:await startQASnapshot({snapshotName:'qa-resolution-slider-'+process.pid});
const base=process.env.SMOKE_URL||snapshot.base;
mkdirSync('artifacts',{recursive:true});
let passed=0;
try{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
  try{
   for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
    const context=await browser.newContext({viewport:{width,height:850},colorScheme:theme,hasTouch:width<500,serviceWorkers:'block'});
    try{
     const page=await context.newPage(),errors=[];
     page.on('pageerror',error=>errors.push(error.message));
     for(const [route,unit,count,stops] of [['scale-resolution','g',4,[.0001,.001,.01,.1]],['gauge-resolution','PSI',6,[.001,.01,.1,1]]]){
      await page.goto(base+'/tools/'+route+'/',{waitUntil:'networkidle'});
      const toggle=page.getByRole('button',{name:'Sliders',exact:true}), increment=page.locator('#resolution-readability'), range=page.locator('#resolution-readability-slider');
      const input=page.locator('.instrument-input-stack'), display=input.locator('.instrument-display-section');
      await expect(toggle).toHaveAttribute('aria-pressed','false');
      await expect(input.locator('input[type=range]')).toHaveCount(1);
      await expect(range).toBeVisible();
      await expect(display.locator('.resolution-slider-dots i')).toHaveCount(stops.length);
      await expect(display.locator('.resolution-slider-stops button')).toHaveCount(stops.length);
      await expect(page.locator('#resolution-sample')).toBeVisible();
      const geometry=await input.evaluate(e=>{
       const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
       const sample=[...e.querySelectorAll('.instrument-sample-grid .number-input')].map(rect);
       const gas=[...e.querySelectorAll('.instrument-gas-section .number-input')].map(rect);
       const display=e.querySelector('.instrument-display-section');
       return {width:e.clientWidth,sample,gas,border:getComputedStyle(display).borderTopWidth,background:getComputedStyle(display).backgroundColor};
      });
      assert.equal(geometry.border,'0px');
      assert.equal(geometry.background,'rgba(0, 0, 0, 0)');
      const close=(a,b)=>Math.abs(a-b)<=1;
      if(geometry.width>=410){
       assert.ok(geometry.sample.every(r=>close(r.w,geometry.sample[0].w)&&close(r.y,geometry.sample[0].y)),JSON.stringify(geometry));
       if(route==='gauge-resolution')assert.ok(geometry.gas.every((r,i)=>close(r.x,geometry.sample[i].x)&&close(r.w,geometry.sample[i].w)&&close(r.y,geometry.gas[0].y)),JSON.stringify(geometry));
      }else if(geometry.width>=190){
       assert.ok(close(geometry.sample[0].y,geometry.sample[1].y),JSON.stringify(geometry));
       if(route==='gauge-resolution')assert.ok(close(geometry.gas[1].y,geometry.gas[2].y),JSON.stringify(geometry));
      }
      const initial=await page.locator('.calculator-app-kpi-value').innerText();
      const sample=await page.locator('#resolution-sample').inputValue();
      const initialIncrement=await increment.inputValue();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed','true');
      await expect(input.locator('input[type=range]')).toHaveCount(count);
      assert.equal(await page.locator('#resolution-sample').inputValue(),sample);
      assert.equal(await increment.inputValue(),initialIncrement);
      assert.equal(await page.locator('.calculator-app-kpi-value').innerText(),initial);
      await toggle.click();
      await expect(input.locator('input[type=range]')).toHaveCount(1);
      for(const stop of stops){
       const button=display.getByRole('button',{name:stop+' '+unit+' display increment',exact:true});
       await button.click();
       await expect(increment).toHaveValue(String(stop));
       await expect(button).toHaveAttribute('aria-pressed','true');
       await expect(display.locator('.resolution-slider-dots i[data-selected=true]')).toHaveCount(1);
      }
      await range.focus();
      await page.keyboard.press('ArrowLeft');
      await expect(increment).toHaveValue(String(stops.at(-2)));
      await increment.fill('0.0025');
      await expect(increment).toHaveValue('0.0025');
      await expect(display.locator('.resolution-slider-dots i[data-selected=true]')).toHaveCount(0);
      await expect(display.locator('.resolution-slider-rail')).toHaveAttribute('data-custom','true');
      await toggle.click();await toggle.click();
      await expect(increment).toHaveValue('0.0025');
      const summary=page.locator('.instrument-live-status');
      await expect(summary).toBeVisible();
      await expect(summary.locator('details')).not.toHaveAttribute('open','');
      await summary.locator('summary').click();
      await expect(summary.locator('.instrument-mini-comparison')).toBeVisible();
      await summary.locator('summary').click();
      const dims=await page.evaluate(()=>{const e=document.querySelector('.instrument-input-stack'),d=document.querySelector('.instrument-display-section'),r=document.querySelector('.resolution-slider-stops');return {page:document.documentElement.scrollWidth-innerWidth,input:e.scrollWidth-e.clientWidth,display:d.scrollWidth-d.clientWidth,stops:r.scrollWidth-r.clientWidth};});
      assert.ok(Object.values(dims).every(v=>v<=2),JSON.stringify(dims));
      if(width===1440||width===390)await page.screenshot({path:'artifacts/instrument-'+route+'-'+engine.name()+'-'+width+'-'+theme+'.png'});
      await page.getByRole('tab',{name:'Breakdown',exact:true}).click();
      await expect(page.locator('.breakdown-card')).toHaveCount(2);
      await page.getByRole('button',{name:'Edit inputs',exact:true}).click();
      await expect(increment).toHaveValue('0.0025');
      assert.deepEqual(errors,[]);
      passed++;console.log('PASS',engine.name(),width,theme,route);
     }
    }finally{await context.close();}
   }
  }finally{await browser.close();}
 }
 console.log('PASS '+passed+' instrument UI cases');
}finally{await snapshot?.close();}
