import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
let passed=0;
for(const [engine,options] of [[chromium,{channel:'chrome',headless:true}],[webkit,{headless:true}]]){
 const browser=await engine.launch(options);
 try{
  for(const width of [320,768,1440])for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width,height:800},colorScheme:theme,hasTouch:width<500});
   try{
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(v=>localStorage.setItem('decarboxulator-theme',v),theme);
    for(const [route,id] of [['decarb-tracker','progress-tracker-guide'],['pressure-tracker','pressure-tracker-guide']]){
     await page.goto(origin+'/tools/'+route+'/',{waitUntil:'networkidle'});
     const guide=page.locator('#'+id), dialog=guide.locator('dialog');
     const open=guide.getByRole('button',{name:'Start tutorial'});
     await expect(open).toBeVisible();
     await expect(dialog).not.toBeVisible();
     const before=await page.locator('input:not([type=hidden]),textarea').evaluateAll(e=>e.map(n=>[n.id,n.value,n.checked]));
     const bounds=await Promise.all([guide,page.locator('.calculator-directory').last()].map(e=>e.boundingBox()));
     assert.ok(Math.abs(bounds[0].x-bounds[1].x)<=2&&Math.abs(bounds[0].width-bounds[1].width)<=2,JSON.stringify(bounds));
     await open.click();
     await expect(dialog).toBeVisible();
     await expect(dialog.getByRole('button',{name:'Back',exact:true})).toBeDisabled();
     const nav=dialog.getByRole('navigation',{name:'Tutorial lessons'});
     await expect(nav.getByRole('button')).toHaveCount(8);
     for(let i=0;i<8;i++){
      await expect(nav.getByRole('button').nth(i)).toHaveAttribute('aria-current','step');
      await expect(dialog.locator('.tutorial-preview')).toBeVisible();
      await expect(dialog.locator('.tutorial-topics dl')).not.toBeVisible();
      await expect(dialog.locator('.tutorial-instructions li')).toHaveCount(3);
      await dialog.locator('.tutorial-topics > summary').click();
      await expect(dialog.locator('.tutorial-topics dl')).toBeVisible();
      await dialog.locator('.tutorial-topics > summary').click();
      const geometry=await dialog.evaluate(e=>{
       const r=e.getBoundingClientRect(),body=e.querySelector('.tutorial-body .scroll-view__viewport'),nav=e.querySelector('.tutorial-nav .scroll-view__viewport');
       const buttons=[...nav.querySelectorAll('button')],illustrations=[...e.querySelectorAll('.tutorial-concept-split svg')];
       const rows=buttons.map(b=>{const r=b.getBoundingClientRect();return {width:r.width,height:r.height,display:getComputedStyle(b).display};});
       return {fit:r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,bodyOverflow:body.scrollWidth-body.clientWidth,navOverflow:nav.scrollWidth-nav.clientWidth,rows,navWidth:nav.clientWidth,illustrations:illustrations.map(s=>({height:s.getBoundingClientRect().height,width:s.getBoundingClientRect().width})),conceptColumns:e.querySelector('.tutorial-concept-split')?getComputedStyle(e.querySelector('.tutorial-concept-split')).gridTemplateColumns.split(' ').length:null};
      });
      assert.ok(geometry.fit&&geometry.bodyOverflow<=1&&geometry.navOverflow<=1,JSON.stringify(geometry));
      assert.ok(geometry.rows.every(r=>r.display==='flex'&&r.width>=geometry.navWidth-30&&r.height>=30),JSON.stringify(geometry));
      assert.ok(geometry.illustrations.every(s=>s.height<=100&&s.width<=180),JSON.stringify(geometry));
      if(geometry.conceptColumns!==null)assert.equal(geometry.conceptColumns,2);
      if(i===0||i===1)await page.screenshot({path:'artifacts/tutorial-'+route+'-'+engine.name()+'-'+width+'-'+theme+'-'+i+'.png'});
      const check=dialog.locator('.tutorial-check');
      if(await check.count()){
       await check.getByRole('button').last().click();
       await expect(check.getByRole('status')).toContainText('Correct.');
      }
      if(i<7)await dialog.getByRole('button',{name:'Next lesson'}).click();
     }
     await dialog.getByRole('button',{name:'Back',exact:true}).click();
     await expect(nav.getByRole('button').nth(6)).toHaveAttribute('aria-current','step');
     await nav.getByRole('button').last().click();
     await dialog.getByRole('button',{name:'Finish'}).click();
     await expect(dialog).not.toBeVisible();
     const resume=guide.getByRole('button',{name:'Continue tutorial'});
     await expect(resume).toBeFocused();
     await resume.click();
     await expect(nav.getByRole('button').last()).toHaveAttribute('aria-current','step');
     await page.keyboard.press('Escape');
     await expect(dialog).not.toBeVisible();
     await expect(resume).toBeFocused();
     const after=await page.locator('input:not([type=hidden]),textarea').evaluateAll(e=>e.map(n=>[n.id,n.value,n.checked]));
     assert.deepEqual(after,before,'tutorial must not modify active inputs');
     assert.deepEqual(errors,[]);
     passed++;
     console.log('PASS',engine.name(),width,theme,route);
    }
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS '+passed+' tutorial viewport/theme/engine cases');
