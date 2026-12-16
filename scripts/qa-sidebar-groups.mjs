import assert from 'node:assert/strict';
import { chromium, webkit, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
const groups=[['Conversion & yield',5],['Tracking & instruments',2],['Physical chemistry',2],['Formulation',3],['Experimental',2]];
mkdirSync('artifacts',{recursive:true});
let passed=0;
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome',headless:true}:{headless:true});
 try{
  for(const [width,height] of [[320,640],[390,844],[1024,768],[1280,720],[1440,900],[1920,1080]])for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme:theme,hasTouch:width<500,serviceWorkers:'block'});
   try{
    const page=await context.newPage();
    await page.goto(origin+'/tools/extract-formulation/',{waitUntil:'networkidle'});
    const pane=page.locator('#studio-tool-pane'),browse=page.getByRole('button',{name:'Browse calculators'});
    if(width<=1120)await browse.click();
    await expect(pane).toBeVisible();
    const nav=pane.locator('.studio-tool-list');
    await expect(nav.getByRole('group')).toHaveCount(groups.length);
    for(const [label,count] of groups)await expect(nav.getByRole('group',{name:label,exact:true}).getByRole('link')).toHaveCount(count);
    await expect(nav.getByRole('link')).toHaveCount(14);
    await expect(nav.locator('.calculator-version-badge')).toHaveCount(14);
    await expect(pane.locator('a[aria-current=page]')).toHaveCount(1);
    await expect(nav.getByRole('link',{name:'Extract formulation'})).toHaveAttribute('data-active','true');
    const g=await pane.evaluate(e=>{
      const viewport=e.querySelector('.studio-pane-body .scroll-view__viewport'),a=e.querySelector('a[data-active=true]');
      const r=a.getBoundingClientRect(),v=viewport.getBoundingClientRect();
      return {activeVisible:r.top>=v.top-2&&r.bottom<=v.bottom+2,clipped:[...e.querySelectorAll('.studio-nav-title')].filter(t=>t.scrollWidth>t.clientWidth+1).map(t=>t.textContent),overflow:viewport.scrollWidth-viewport.clientWidth};
    });
    assert.ok(g.activeVisible&&g.clipped.length===0&&g.overflow<=1,JSON.stringify(g));
    if(width===1440&&theme==='dark')await pane.screenshot({path:'artifacts/sidebar-grouped-'+engine.name()+'.png'});
    await nav.getByRole('link',{name:'Progress tracker'}).click();
    await expect(page).toHaveURL(/decarb-tracker/);
    if(width<=1120){await expect(pane).toHaveAttribute('inert','');await browse.click();}
    await expect(pane.getByRole('link',{name:'Progress tracker'})).toHaveAttribute('aria-current','page');
    if(width>1120){await page.getByRole('button',{name:'Collapse navigation pane'}).click();await expect(pane).toHaveAttribute('inert','');await page.getByRole('button',{name:'Expand navigation pane'}).click();await expect(pane).not.toHaveAttribute('inert','');}
    passed++;
    console.log('PASS',engine.name(),width,height,theme);
   }finally{await context.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS '+passed+' grouped navigation cases');
