import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4397';
async function dbOperation(page,op,args={}){
 return page.evaluate(async({op,args})=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('decarboxulator-v4-tracker');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(['sessions','meta'],op==='read'?'readonly':'readwrite');
   const store=tx.objectStore('sessions'),get=store.getAll(),active=tx.objectStore('meta').get('activeId');
   if(op!=='read')get.onsuccess=()=>{
    const row=get.result.find(s=>s.id===args.id)||get.result[0];
    if(op==='legacy'){
     delete row.fields.measurementNote;delete row.fields.measurementTempC;delete row.fields.startWeight;delete row.fields.cannabinoid;
     row.readings=[{timestamp:row.createdAt+5,weightG:11}];
    }else{row.notes=args.notes;row.updatedAt+=1;}
    store.put(row);
   };
   tx.oncomplete=()=>{db.close();resolve({sessions:get.result,activeId:active.result?.value});};
   tx.onerror=()=>{db.close();reject(tx.error);};
  });
 },{op,args});
}
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch(name==='Chromium'?{channel:'chrome'}:{});
 try{
  const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  // Suppress cross-tab delivery in the editing tab to model a stale editor.
  await context.addInitScript(()=>{Object.defineProperty(window,'BroadcastChannel',{configurable:true,value:undefined});});
  const page=await context.newPage(),other=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
  const state=page.locator('.tracker-save-label');
  await expect(state).toHaveAttribute('data-state','saved');
  await dbOperation(page,'legacy');
  await page.reload({waitUntil:'networkidle'});
  await expect(state).toHaveAttribute('data-state','saved');
  await page.locator('.tracker-dashboard-session-details > summary').click();
  const notes=page.getByRole('textbox',{name:'Session notes'});
  await notes.fill('legacy edit persisted');
  await expect.poll(async()=>(await dbOperation(page,'read')).sessions[0].notes).toBe('legacy edit persisted');
  await expect(state).toHaveAttribute('data-state','saved');
  const original=(await dbOperation(page,'read')).sessions[0];
  await other.goto(base+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
  await expect(other.locator('.tracker-save-label')).toHaveAttribute('data-state','saved');
  await other.locator('.tracker-dashboard-session-details > summary').click();
  await other.getByRole('textbox',{name:'Session notes'}).fill('remote edit');
  await expect.poll(async()=>(await dbOperation(other,'read')).sessions[0].notes).toBe('remote edit');
  await notes.fill('local unsaved edit');
  await expect(state).toHaveAttribute('data-state','error');
  await expect(page.locator('.tracker-save-recovery')).toContainText('Saved run changed elsewhere');
  await expect(page.getByRole('button',{name:'Recover local edits'})).toBeVisible();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup',exact:true}).click();assert.equal((await download).suggestedFilename(),'decarboxulator-recovery.json');
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect(state).toHaveAttribute('data-state','error');
  page.on('dialog',dialog=>dialog.accept());
  await page.reload({waitUntil:'networkidle'});
  await expect(state).toHaveAttribute('data-state','error');
  await page.getByRole('button',{name:'Recover local edits'}).click();
  await expect(state).toHaveAttribute('data-state','saved');
  const recovered=await dbOperation(page,'read');
  assert.equal(recovered.sessions.length,2);
  assert.equal(recovered.sessions.find(s=>s.id===original.id).notes,'remote edit');
  assert.equal(recovered.sessions.find(s=>s.id===recovered.activeId).notes,'local unsaved edit');
  assert.deepEqual(recovered.sessions.find(s=>s.id===recovered.activeId).readings,original.readings);
  await page.reload({waitUntil:'networkidle'});
  await expect(state).toHaveAttribute('data-state','saved');
  await expect(page.locator('.tracker-run-copy')).toContainText('Recovered:');
  assert.deepEqual(errors,[]);
  console.log(name+' PASS: legacy normalization, real cross-tab conflict, export, retry, recovery and reload');
  await context.close();
 }finally{await browser.close();}
}
