import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const url=process.env.QA_URL??'http://127.0.0.1:4317/tools/terpene-boiling-points/';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
  const mobile=viewport.width<500||viewport.height<500;
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(mobile)await page.addInitScript(()=>Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false,configurable:true}));
   await page.goto(url,{waitUntil:'networkidle'});
   const chart=page.locator('.saturation-explorer').first(),zoom=chart.locator('.saturation-zoom'),range=chart.locator('.saturation-range');
   await chart.getByRole('button',{name:/Curves/}).click();
   await page.getByRole('dialog',{name:'Visible curves'}).getByRole('button',{name:/β-Pinene/}).click();
   await page.getByRole('button',{name:'Done',exact:true}).click();
   await chart.getByRole('button',{name:'Zoom in'}).click();await expect(zoom).toHaveText('1.5×');
   const before=await range.textContent(),height=await chart.locator('.saturation-plot-frame').evaluate(e=>e.clientHeight);
   await chart.getByRole('button',{name:'Fullscreen chart',exact:true}).click();
   await expect(chart).toHaveAttribute('data-expanded','true');
   await expect(chart.getByRole('button',{name:'Exit fullscreen'})).toBeVisible();
   await expect(zoom).toHaveText('1.5×');await expect(range).toHaveText(before);
   await expect(chart.locator('polyline[data-compound]')).toHaveCount(2);
   await expect.poll(async()=>chart.evaluate(e=>Math.abs(e.getBoundingClientRect().width-innerWidth))).toBeLessThan(3);
   const expandedHeight=await chart.locator('.saturation-plot-frame').evaluate(e=>e.clientHeight);
   if(viewport.height>600)assert.ok(expandedHeight>height,JSON.stringify({height,expandedHeight}));
   assert.equal(await page.evaluate(()=>document.documentElement.style.overflow),'hidden');
   await chart.getByRole('button',{name:/Curves/}).click();
   const picker=chart.getByRole('dialog',{name:'Visible curves'});await expect(picker).toBeVisible();
   await picker.getByRole('button',{name:'Done',exact:true}).click();await expect(picker).toHaveCount(0);
   await chart.getByRole('button',{name:'Zoom in'}).click();await expect(zoom).toHaveText('2.25×');
   const after=await range.textContent();
   if(mobile)await page.keyboard.press('Escape');else await chart.getByRole('button',{name:'Exit fullscreen'}).click();
   await expect(chart).toHaveAttribute('data-expanded','false');await expect(zoom).toHaveText('2.25×');await expect(range).toHaveText(after);
   assert.notEqual(await page.evaluate(()=>document.documentElement.style.overflow),'hidden');
   assert.deepEqual(errors,[]);
   console.log('PASS',engine.name(),viewport.width,viewport.height,mobile?'overlay':'native',height,expandedHeight);
  }finally{await page.close()}
 }
 }finally{await browser.close()}
}
