import { chromium,webkit } from '@playwright/test';
import assert from 'node:assert/strict';
import { startQASnapshot } from './qa-snapshot-server.mjs';
const snapshot=process.env.SMOKE_URL?null:await startQASnapshot({snapshotName:'qa-library-views-'+process.pid});
const base=process.env.SMOKE_URL||snapshot.base;
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};
const records=[['Batch yield','batch-yield'],['Vessel pressure','max-pressure'],['Scale resolution','scale-resolution'],['Cartridge formulation','cartridge-formulation'],['Edible formulation','edible-dosage'],['Extract formulation','extract-formulation'],['Gauge resolution','gauge-resolution'],['THCa theoretical yield','thca-to-thc'],['Starting THCa required for target THC','thc-to-thca'],['THCa mass-loss analysis','thca-percentage'],['Terpene boiling points','terpene-boiling-points']];
try{
 for(const [engineName,engine] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await engine.launch(engineName==='Chromium'?{channel:'chrome'}:{});
  try{
   for(const width of [390,1728]){
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
    const page=await context.newPage();
    try{
     await page.addInitScript(records=>{
      if(!localStorage.getItem('qa-library-seeded')){
       const now=Date.now();
       localStorage.setItem('decarboxulator-v4:saved-calculations',JSON.stringify({format:'decarboxulator-calculations',version:2,entries:records.map(([tool,path],i)=>({id:'qa-'+i,tool,name:'Record '+i,result:'Result '+i,url:'/tools/'+path+'?qa='+i,savedAt:now-i*1000,updatedAt:now-i*1000,note:'',tags:[],favorite:false}))}));
       localStorage.setItem('qa-library-seeded','yes');
       localStorage.setItem('decarboxulator-theme','dark');
      }
     },records);
     await page.goto(base+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
     await page.locator('.studio-rail').getByRole('button',{name:'Saved library'}).click();
     const dialog=page.getByRole('dialog',{name:'Saved library'});
     await dialog.getByRole('button',{name:'Inspect Record 0',exact:true}).waitFor();
     const list=dialog.locator('.saved-library-list');
     const listView=dialog.getByRole('radio',{name:'List view'});
     const gridView=dialog.getByRole('radio',{name:'Grid view'});
     ok(await listView.getAttribute('aria-checked')==='true','default list view');
     const icons=await Promise.all(records.map((_,i)=>dialog.getByRole('button',{name:'Inspect Record '+i,exact:true}).locator('.saved-library-row-icon svg').getAttribute('class')));
     ok(new Set(icons).size>=10,'calculator identities are distinct');
     const filter=dialog.getByRole('button',{name:'Filter by calculator'});
     await filter.click();
     const menu=page.getByRole('menu',{name:'Filter by calculator'});
     const options=menu.getByRole('menuitemradio');
     ok(await options.count()>=records.length+1,'all calculator options visible');
     ok(await menu.locator('.studio-compact-option-icon').count()===await options.count(),'all options have icons');
     await menu.getByRole('menuitemradio',{name:'Scale resolution',exact:true}).click();
     ok(await filter.locator('.studio-compact-option-icon').getAttribute('class')===null||await filter.locator('.studio-compact-option-icon').count()===1,'selected trigger icon');
     ok(await dialog.getByRole('button',{name:'Inspect Record 2',exact:true}).count()===1,'filter works');
     await filter.click();await menu.getByRole('menuitemradio',{name:'All calculators',exact:true}).click();
     await gridView.click();
     ok(await list.getAttribute('data-view')==='grid','grid selected');
     ok(await gridView.getAttribute('aria-checked')==='true','radio checked');
     const cards=await list.locator('.saved-library-row').evaluateAll(rows=>rows.slice(0,2).map(x=>({x:x.offsetLeft,y:x.offsetTop,w:x.offsetWidth,h:x.offsetHeight})));
     ok(cards.length===2&&cards[0].y===cards[1].y&&cards[0].x!==cards[1].x,'two real card columns');
     ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow');
     await dialog.getByRole('button',{name:'Inspect Record 0',exact:true}).click();
     ok(await dialog.getByRole('link',{name:/Load in calculator/}).isVisible(),'grid opens same inspector');
     await dialog.getByRole('button',{name:'Library',exact:true}).click();
     await gridView.focus();await page.keyboard.press('ArrowLeft');
     ok(await listView.getAttribute('aria-checked')==='true','keyboard changes radio');
     await gridView.click();
     await dialog.getByRole('button',{name:'Close saved library'}).click();
     await page.locator('.studio-rail').getByRole('button',{name:'Saved library'}).click();
     await dialog.waitFor();
     await gridView.waitFor();
     ok(await gridView.getAttribute('aria-checked')==='true','view persisted on reopening');
     await page.screenshot({path:'artifacts/library-grid-'+engineName+'-'+width+'.png'});
     console.log(engineName,width,'passed');
    }finally{await context.close();}
   }
  }finally{await browser.close();}
 }
}finally{await snapshot?.close();}
console.log('Library view regression:',checks,'checks passed');
