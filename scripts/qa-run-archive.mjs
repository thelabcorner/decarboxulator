import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4317';
const now=1700000000000;
const fields={unit:'g',tare:'',thca:'',other:'0',current:'',trackerMode:'baseline',totalContent:'',acidPercent:'',otherPercent:'100',autoBalance:'yes',scaleResolution:'0.01',measurementTempC:'',measurementNote:'',startWeight:'',cannabinoid:'THCa'};
const fixture=(id,title,extra)=>({id,schemaVersion:1,title,notes:'',status:'draft',createdAt:now,updatedAt:now+60000,startedAt:null,completedAt:null,fields:{...fields},readings:[],...extra});
const runs=[fixture('qa-draft','QA draft',{}),fixture('qa-archive','QA archive',{status:'completed',startedAt:now,completedAt:now+60000,fields:{...fields,trackerMode:'manual',tare:'10',thca:'2',other:'1'},notes:'Archived observation note',readings:[{timestamp:now+1000,weightG:13,note:'First observation'},{timestamp:now+60000,weightG:12.95,temperatureC:23,note:'Second observation'}]})];
for(const engine of [chromium,webkit]){
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{for(const width of [390,1440,1920])for(const theme of ['light','dark']){
 const p=await b.newPage({viewport:{width,height:900},colorScheme:theme,hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/tools/decarb-tracker/',{waitUntil:'networkidle'});
 await p.evaluate(async runs=>{await new Promise((resolve,reject)=>{const req=indexedDB.open('decarboxulator-v4-tracker',2);req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('sessions','readwrite');for(const run of runs)tx.objectStore('sessions').put(run);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)}})},runs);
 await p.reload({waitUntil:'networkidle'});
 await p.locator('.studio-rail').getByRole('button',{name:'Saved library',exact:true}).click();
 const d=p.locator('.saved-library-dialog');
 await d.getByRole('button',{name:'Inspect tracker run QA draft',exact:true}).click();
 let a=d.locator('.run-archive');
 await expect(a.getByText('Not recorded separately',{exact:true})).toBeVisible();
 await expect(a.getByText('No recorded weights',{exact:true})).toBeVisible();
 await expect(a.getByText('No measurements saved',{exact:true})).toBeVisible();
 assert.ok(await a.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 await d.getByRole('button',{name:'Library',exact:true}).click();
 await d.getByRole('button',{name:'Inspect tracker run QA archive',exact:true}).click();
 await expect(a.getByText('Detailed · known masses',{exact:true})).toBeVisible();
 await expect(a.getByText('10 g',{exact:true})).toBeVisible();
 assert.equal(await a.locator('.run-archive-chart svg circle').count(),2);
 assert.equal(await a.locator('tbody tr').count(),2);
 await expect(a.getByText('Second observation',{exact:true})).toBeVisible();
 await expect(a.getByText('Archived observation note',{exact:true})).toBeVisible();
 await a.getByText('Run timeline',{exact:true}).click();
 await expect(a.getByText('Completed',{exact:true})).toBeVisible();
 assert.ok(await a.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
 assert.deepEqual(errors,[]);
 console.log('PASS',engine.name(),width,theme);
 await p.close();
 }}finally{await b.close()}
}
