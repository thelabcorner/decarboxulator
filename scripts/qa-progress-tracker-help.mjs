import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';

const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
let passed=0;
for(const [engine,options] of [[chromium,{channel:'chrome',headless:true}],[webkit,{headless:true}]]){
 const browser=await engine.launch(options);
 try{
  for(const width of [390,1440,1920])for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:theme,hasTouch:width<500});
   try{
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(v=>localStorage.setItem('decarboxulator-theme',v),theme);
    await page.goto(origin+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
    await page.locator('.tracker-save-label[data-state="saved"]').waitFor({timeout:15000});
    const guide=page.locator('#progress-tracker-guide');
    await expect(guide).toHaveAttribute('class',/tracker-tutorial-launch/);
    await expect(guide.locator('dialog')).not.toBeVisible();
    for(const id of ['tool-reference','tool-questions']) assert.equal(await page.locator('#'+id).evaluate(e=>e.open),false);
    const directory=page.locator('.calculator-directory').last();
    const bounds=await Promise.all([guide,page.locator('#tool-reference'),page.locator('#tool-questions'),directory].map(e=>e.boundingBox()));
    for(const b of bounds.slice(0,3)){
     assert.ok(Math.abs(b.x-bounds[3].x)<=2&&Math.abs(b.width-bounds[3].width)<=2,JSON.stringify(bounds));
    }
    const help=page.getByRole('button',{name:'Help: THCa mass',exact:true});
    if(width>=500)await help.hover();else await help.tap();
    const tooltip=page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('selected acidic compound');
    assert.ok(await tooltip.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}));
    await page.keyboard.press('Escape');
    await expect(tooltip).toHaveCount(0);
    await page.getByRole('button',{name:'Detailed',exact:true}).click();
    await expect(page.getByRole('button',{name:'Help: Empty container + lid',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Quick',exact:true}).click();
    await guide.getByRole('button',{name:'Start tutorial'}).click();
    await expect(guide.locator('dialog')).toBeVisible();
    await guide.getByRole('button',{name:'Close tutorial'}).click();
    await expect(guide.locator('dialog')).not.toBeVisible();
    await page.getByRole('tab',{name:'Analysis'}).click();
    await expect(page.getByRole('tabpanel',{name:'Analysis'})).toBeVisible();
    assert.deepEqual(errors,[]);
    passed++;
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS '+passed+' progress tracker documentation / help viewport-theme-engine cases');
