import { chromium, webkit } from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4397';
let checks=0;
function ok(v,label){assert.ok(v,label);checks++;}
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch(name==='Chromium'?{channel:'chrome'}:{});
 try{
  for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width:1728,height:900},serviceWorkers:'block'});
   const page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(t=>{localStorage.setItem('decarboxulator-theme',t);localStorage.setItem('decarboxulator-shelf','collapsed');},theme);
   await page.goto(base+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
   const stage=page.locator('.workspace-stage');
   const before=(await stage.boundingBox()).width;
   const rail=page.locator('.studio-rail').getByRole('button',{name:'Saved library'});
   await rail.click();
   const dock=page.locator('#saved-library-dock');
   const dialog=page.getByRole('dialog',{name:'Saved library'});
   await dialog.waitFor();
   await page.waitForTimeout(250);
   const initial=(await dock.boundingBox()).width;
   ok(initial>=320&&initial<=1040,'bounded initial width');
   ok((await stage.boundingBox()).width<before-300,'workspace physically shrinks');
   ok(await page.locator('.saved-library-backdrop').count()===0,'no dimming layer');
   ok(await dialog.getAttribute('aria-modal')==='false','nonmodal semantics');
   ok(await page.evaluate(()=>document.body.style.overflow)==='','no body scroll lock');
   const splitter=page.getByRole('separator',{name:'Resize saved library'});
   const b=await splitter.boundingBox();
   await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
   await page.mouse.down();await page.mouse.move(b.x-120,b.y+b.height/2,{steps:12});await page.mouse.up();
   await page.waitForTimeout(120);
   const wide=(await dock.boundingBox()).width;
   ok(wide>initial+90,'edge drag expands dock');
   ok((await stage.boundingBox()).width<before-wide+4,'workspace follows dock width');
   await splitter.focus();await page.keyboard.press('ArrowRight');
   await page.waitForTimeout(100);
   ok(Math.abs((await dock.boundingBox()).width-(wide-16))<2,'keyboard resize');
   const saved=(await dock.boundingBox()).width;
   await dialog.getByRole('button',{name:'Close saved library'}).click();
   await rail.click();await dialog.waitFor();await page.waitForTimeout(120);
   ok(Math.abs((await dock.boundingBox()).width-saved)<2,'width persists across close');
   await splitter.focus();await page.keyboard.press('Home');await page.waitForTimeout(100);
   ok(Math.abs((await dock.boundingBox()).width-320)<2,'minimum width');
   ok(await dialog.locator('.saved-library-no-selection').isHidden(),'compact list mode');
   await splitter.focus();await page.keyboard.press('End');await page.waitForTimeout(100);
   ok((await stage.boundingBox()).width>=399,'workspace minimum preserved');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow');
   await splitter.focus();await page.keyboard.press('Enter');await page.waitForTimeout(100);
   const footer=dialog.locator('.saved-library-overview-footer');
   const status=dialog.locator('.saved-library-footer');
   const fb=await footer.boundingBox(),sb=await status.boundingBox();
   ok(!!fb&&!!sb&&Math.abs(fb.y+fb.height-sb.y)<2,'overview footer anchored to bottom');
   await page.screenshot({path:'artifacts/library-dock-'+name+'-'+theme+'.png'});
   await page.setViewportSize({width:390,height:820});
   await page.waitForTimeout(150);
   ok(await stage.isHidden(),'phone uses full-width library');
   ok(await splitter.isHidden(),'phone does not expose desktop splitter');
   ok(await dialog.isVisible(),'phone library visible');
   ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'phone no horizontal overflow');
   await dialog.getByRole('button',{name:'Close saved library'}).click();
   ok(await stage.isVisible(),'phone workspace restored');
   ok(errors.length===0,'no runtime errors: '+errors.join(','));
   await context.close();
   console.log(name,theme,'passed');
  }
 }finally{await browser.close();}
}
console.log('Dock regression:',checks,'checks passed');
