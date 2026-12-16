import { chromium, expect } from '@playwright/test';
import { startQASnapshot } from './qa-snapshot-server.mjs';

// The V4 library is IndexedDB, not localStorage. Test its actual persisted
// records and the one-bookmark-only UX without creating a second star concept.
const snapshot=process.env.SMOKE_URL?null:await startQASnapshot({
  snapshotName:'qa-autosave-bookmark-'+process.pid,
});
const base=process.env.SMOKE_URL||snapshot.base;
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:900}});
const failures=[];
const check=(ok,label)=>{
  if(!ok)failures.push(label);
  else console.log('PASS '+label);
};
async function records(){
  return page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('decarboxulator-v4-tracker',2);
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('calculations','readonly');
        const request=tx.objectStore('calculations').getAll();
        tx.oncomplete=()=>resolve(request.result);
        tx.onerror=()=>reject(tx.error);
      });
    }finally{db.close();}
  });
}
try{
  await page.goto(base+'/tools/thca-to-thc/',{waitUntil:'networkidle'});
  await expect(page.getByRole('button',{name:'Bookmark calculation'})).toBeVisible();
  await page.locator('#convert-amount').fill('25');
  await expect.poll(async()=>(await records()).filter(x=>x.automatic).length,{timeout:12000}).toBe(1);
  let all=await records();
  const tool=all.find(x=>x.automatic)?.tool;
  const first=all.find(x=>x.automatic&&x.tool===tool);
  check(first?.url.includes('25'),'latest working result autosaves edited inputs');
  await page.locator('#convert-amount').fill('26');
  await expect.poll(async()=>((await records()).find(x=>x.automatic&&x.tool===tool)?.url||''),{timeout:12000}).toContain('26');
  all=await records();
  const second=all.find(x=>x.automatic&&x.tool===tool);
  check(second?.id===first?.id,'autosave replaces the same working record');
  await page.getByRole('button',{name:'Bookmark calculation'}).click();
  await expect.poll(async()=>(await records()).filter(x=>x.tool===tool&&!x.automatic).length,{timeout:12000}).toBe(1);
  all=await records();
  const bookmark=all.find(x=>x.tool===tool&&!x.automatic);
  check(bookmark?.url.includes('26'),'bookmark promotes exact working calculation');
  await page.locator('#convert-amount').fill('35');
  await expect.poll(async()=>((await records()).find(x=>x.tool===tool&&x.automatic)?.url||''),{timeout:12000}).toContain('35');
  all=await records();
  check(all.some(x=>x.id===bookmark.id&&x.url.includes('26')),
    'subsequent edits do not mutate bookmarked snapshot');
  check(all.filter(x=>x.tool===tool).length===2,
    'one permanent bookmark and one replaceable automatic snapshot');
  check(await page.getByRole('button',{name:'Add calculation to favorites'}).count()===0,
    'no duplicate favorites mechanism');
  await page.reload({waitUntil:'networkidle'});
  await page.waitForFunction(()=>{
    const e=document.querySelector('#convert-amount');
    return e?.value==='35';
  },null,{timeout:10000});
  check(await page.locator('#convert-amount').inputValue()==='35',
    'latest live inputs survive refresh');
  // The desktop shelf is expanded by default; test both the default-open
  // and previously user-collapsed states without assuming either setting.
  const showShelf=page.getByRole('button',{name:'Show saved workspace'});
  if(await showShelf.isVisible().catch(()=>false))await showShelf.click();
  check(await page.locator('.workspace-shelf').isVisible(),
    'saved workspace shelf is available on desktop');
  console.log(JSON.stringify({pass:failures.length===0,failures,recordCount:all.length},null,2));
}catch(error){failures.push(String(error));console.error(error);}
finally{await browser.close();await snapshot?.close();}
if(failures.length)process.exitCode=1;
