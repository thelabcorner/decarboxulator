import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
let passed=0;
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
 try{
  for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
   const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:theme,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    for(const route of ['/faq','/learn/decarboxylation-math']){
     await page.goto(origin+route,{waitUntil:'networkidle'});
      await expect(page).toHaveURL(/\/learn\/decarboxylation-math\/?$/);
      await expect(page.getByRole('heading',{level:1})).toHaveText('Decarboxylation FAQ');
      await expect(page.locator('#mass-balance')).toHaveCount(1);
      assert.deepEqual(await page.locator('.science-studio-main > [id]').evaluateAll(elements=>elements.map(e=>e.id)),['mass-balance','thca-to-thc-conversion-formula','science-library','science-questions','science-calculators']);
      await expect(page.locator('.science-primary-link')).toHaveAttribute('href','#mass-balance');

     const section=page.locator('#science-questions'),input=section.getByRole('searchbox'),questions=section.locator('.science-question');
     const total=await questions.count();
     assert.ok(total>0);
     await expect(questions.locator('p:visible')).toHaveCount(0);
     await questions.first().locator('summary').click();
     await expect(questions.first().locator('p')).toBeVisible();
     await input.fill('activation energy');
     await expect(questions.first().locator('.science-question-title')).toContainText('activation energy');
     await expect(questions.first().locator('summary mark')).toHaveCount(2);
     await expect(questions.first().locator('p')).toBeVisible();
     await expect(section.locator('.science-question:not([open])')).toHaveCount(0);
     await expect(input).toBeFocused();
     await section.getByRole('button',{name:'Collapse all'}).click();
     await expect(section.locator('.science-question[open]')).toHaveCount(0);
     await section.getByRole('button',{name:'Expand all'}).click();
     await expect(section.locator('.science-question:not([open])')).toHaveCount(0);
     await questions.first().locator('summary').focus();
     await page.keyboard.press('Enter');
     await expect(questions.first()).not.toHaveAttribute('open','');
     await input.fill('CO₂');
     assert.ok(await questions.count()>0&&await questions.count()<total);
     await expect(section.locator('.science-question:not([open])')).toHaveCount(0);
     assert.ok(await section.locator('p mark').count()>0);
     await input.press('Escape');
     await expect(input).toHaveValue('');
     await expect(input).toBeFocused();
     await expect(questions).toHaveCount(total);
     await expect(section.locator('.science-question[open]')).toHaveCount(1);
     await expect(questions.first()).toHaveAttribute('open','');
     await expect(section.locator('mark')).toHaveCount(0);
     await input.fill('zzzznomatch');
     await expect(questions).toHaveCount(0);
     await section.getByRole('button',{name:'Clear filters'}).click();
     await expect(questions).toHaveCount(total);
     await section.getByRole('button',{name:/^Safety/}).click();
     assert.ok(await questions.count()<total);
     await input.fill('pressure');
     assert.ok(await questions.count()>0);
     await expect(section.locator('.science-question:not([open])')).toHaveCount(0);
     await section.getByRole('button',{name:'Clear question search'}).click();
     await expect(input).toHaveValue('');
     await expect(section.getByRole('button',{name:/^Safety/})).toHaveAttribute('aria-pressed','true');
     assert.ok(await section.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'FAQ section overflow');
     await section.getByRole('button',{name:/^All questions/}).click();
     await input.fill('mass');
     if(engine===chromium&&theme==='dark'&&(width===390||width===1440)){
      await page.locator('.science-faq-controls').scrollIntoViewIfNeeded();
      await page.screenshot({path:'artifacts/faq-search-'+(route==='/faq'?'faq':'science')+'-'+width+'.png'});
     }
     assert.deepEqual(errors,[]);
     passed++;console.log('PASS',engine.name(),width,theme,route);
    }
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS '+passed+' live search cases');
