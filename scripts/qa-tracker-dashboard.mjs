import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium,expect} from '@playwright/test';

const origin=process.env.SMOKE_URL||'http://127.0.0.1:4317';
const widths=process.env.QA_WIDTH?[Number(process.env.QA_WIDTH)]:[320,390,768,1024,1440,1920];
const themes=process.env.QA_THEME?[process.env.QA_THEME]:['light','dark'];
const browser=await chromium.launch({channel:'chrome',headless:true});
mkdirSync('artifacts',{recursive:true});
const results=[];
async function check(label,fn) {
  try {await fn();results.push({label,pass:true});}
  catch(error){results.push({label,pass:false,message:String(error).slice(0,700)});}
}
async function getSession(page){
 return await page.evaluate(async()=>{
   const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('decarboxulator-v4-tracker');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   return await new Promise((resolve,reject)=>{
     const tx=db.transaction(['sessions','meta'],'readonly');const sessions=tx.objectStore('sessions').getAll();const active=tx.objectStore('meta').get('activeId');
     tx.oncomplete=()=>{db.close();resolve(sessions.result.find(s=>s.id===active.result?.value))};tx.onerror=()=>reject(tx.error);
   });
 });
}
for(const width of widths) {
 for(const theme of themes){
   const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1,acceptDownloads:true});
   const page=await context.newPage();
   const exceptions=[];page.on('pageerror',e=>exceptions.push(e.message));
   await page.addInitScript(v=>localStorage.setItem('decarboxulator-theme',v),theme);
   const response=await page.goto(origin+'/tools/decarb-tracker',{waitUntil:'networkidle'});
   await page.locator('.tracker-save-label[data-state="saved"]').waitFor({timeout:12000});
   const label=width+'px '+theme;
   const start=page.getByRole('button',{name:'Start tracking'});
   await check(label+' first-use dashboard, no fabricated progress',async()=>{
     assert.equal(response?.status(),200);
     await expect(page.getByRole('tab',{name:'Dashboard'})).toHaveAttribute('aria-selected','true');
     await expect(page.getByRole('tab')).toHaveCount(3);
     await expect(page.locator('#tracker-thca')).toHaveValue('');
     await expect(page.locator('#tracker-start-weight')).toHaveValue('');
     await expect(start).toBeDisabled();
     await expect(page.locator('.tracker-dashboard-figure-value')).toHaveAttribute('data-empty','true');
     await expect(page.getByRole('progressbar',{name:'Apparent weight-loss progress'})).toHaveCount(0);
     await expect(page.locator('.tracker-dashboard')).toContainText('Session setup');
     await expect(page.locator('.tracker-dashboard-model-title')).toContainText('THCa → THC model');
     await expect(page.locator('.tracker-dashboard-fields .field-error')).toHaveCount(0);
   });
   await page.locator('#tracker-thca').fill('10');
   await page.locator('#tracker-start-weight').fill('5');
   await check(label+' invalid starting scale weight blocks recording',async()=>{
     await expect(start).toBeDisabled();
     await expect(page.getByText(/Starting scale weight cannot be less than THCa mass/)).toBeVisible();
   });
   await page.locator('#tracker-start-weight').fill('15');
   await check(label+' live theoretical model responds to real inputs',async()=>{
     await expect(start).toBeEnabled();
     await expect(page.locator('.tracker-dashboard-model-metrics')).toContainText('1.2277');
     await expect(page.locator('.tracker-dashboard-model-metrics')).toContainText('14.3861');
   });
   await start.click();
   await check(label+' tracking entry replaces setup without navigation',async()=>{
     await expect(page.getByRole('tab',{name:'Dashboard'})).toHaveAttribute('aria-selected','true');
     await expect(page.locator('#tracker-measurement')).toBeVisible();
     await expect(page.getByRole('button',{name:'Save weight'})).toBeDisabled();
     await expect(page.locator('.tracker-dashboard-state')).toContainText('Recording');
   });
   await page.locator('#tracker-measurement').fill('14.386');
   await check(label+' unsaved measurement gives reversible preview',async()=>{
     await expect(page.locator('.tracker-dashboard-model-state')).toHaveText('Preview');
     await expect(page.locator('.tracker-dashboard-figure-value output')).toHaveText(/50\.0/);
     await expect(page.getByRole('button',{name:'Save weight'})).toBeEnabled();
   });
   await page.getByRole('button',{name:'Save weight'}).click();
   await page.locator('.tracker-save-label[data-state="saved"]').waitFor({timeout:15000});
   await check(label+' record is persisted and displayed as measured',async()=>{
     await expect(page.locator('.tracker-dashboard-model-state')).toHaveText('Calculated');
     await expect(page.locator('.tracker-dashboard-figure-value output')).toHaveText(/50\.0/);
     const progress=page.getByRole('progressbar',{name:'Apparent weight-loss progress'});
     await expect(progress).toHaveAttribute('aria-valuenow',/50\.0/);
     const active=await getSession(page);
     assert.equal(active.readings.length,1);
     assert.equal(active.readings[0].weightG,14.386);
   });
   await page.getByRole('tab',{name:/Readings/}).click();
   await check(label+' reading log remains accessible',async()=>{
     await expect(page.locator('.readings-table tbody tr')).toHaveCount(1);
     await expect(page.locator('.readings-table tbody tr')).toContainText('14.386');
   });
   await page.getByRole('tab',{name:'Analysis'}).click();
   await check(label+' detailed analysis is available separately',async()=>{
     await expect(page.locator('.tracker-analysis-view')).toBeVisible();
     await expect(page.getByRole('button',{name:'Composition'})).toBeDisabled();
   });
   await page.getByRole('tab',{name:'Dashboard'}).click();
   await page.locator('#tracker-measurement').fill('13');
   await check(label+' invalid raw mass remains recordable but not interpreted',async()=>{
     await expect(page.getByRole('alert')).toContainText(/outside the CO2-only model/i);
     await expect(page.getByRole('button',{name:'Save weight'})).toBeEnabled();
   });
   await page.getByRole('button',{name:'Save weight'}).click();
   await page.locator('.tracker-save-label[data-state="saved"]').waitFor({timeout:15000});
   await check(label+' impossible latest mass cannot reuse an old progress estimate',async()=>{
     await expect(page.locator('.tracker-dashboard-model-state')).toHaveText('Out of range');
     await expect(page.locator('.tracker-dashboard-figure-value output')).toHaveText('–');
     await expect(page.getByRole('progressbar',{name:'Apparent weight-loss progress'})).toHaveCount(0);
     assert.equal((await getSession(page)).readings.length,2);
   });
   await page.reload({waitUntil:'networkidle'});
   await page.locator('.tracker-save-label[data-state="saved"]').waitFor({timeout:15000});
   await check(label+' persists both measurements and exact baseline over reload',async()=>{
     await expect(page.getByRole('tab',{name:'Dashboard'})).toHaveAttribute('aria-selected','true');
     await expect(page.locator('.tracker-dashboard-model-state')).toHaveText('Out of range');
     await expect(page.locator('.tracker-dashboard-baseline-summary')).toContainText('10.00');
     const current=await getSession(page);
     assert.equal(current.readings.length,2);
     assert.equal(current.fields.startWeight,'15');
     assert.equal(current.fields.thca,'10');
   });
   await check(label+' no overflow, hidden content or JS runtime exceptions',async()=>{
     const m=await page.evaluate(()=>({
       body:document.documentElement.scrollWidth,width:innerWidth,
       view:document.querySelector('.content-main .scroll-view__viewport')?.scrollWidth,
       client:document.querySelector('.content-main .scroll-view__viewport')?.clientWidth,
       dashboard:document.querySelector('.tracker-dashboard-board')?.getBoundingClientRect().width,
     }));
     assert.ok(m.body<=m.width+1,JSON.stringify(m));
     assert.ok((m.view||0)<=(m.client||0)+2,JSON.stringify(m));
     assert.ok((m.dashboard||0)>0,JSON.stringify(m));
     assert.deepEqual(exceptions,[]);
   });
   if([390,1440,1920].includes(width) && theme==='dark'){
     await page.screenshot({path:'artifacts/tracker-dashboard-live-'+width+'.png',animations:'disabled'});
   }
   await context.close();
 }
}
// Verify that the more advanced composition setup remains available to new
// users, without requiring it for the quick THCa + scale-weight flow.
const detailContext=await browser.newContext({viewport:{width:1440,height:900}});
const detail=await detailContext.newPage();
await detail.goto(origin+'/tools/decarb-tracker',{waitUntil:'networkidle'});
await detail.locator('.tracker-save-label[data-state="saved"]').waitFor();
await detail.getByRole('button',{name:'Detailed'}).click();
await check('Detailed laboratory setup remains available',async()=>{
  await expect(detail.locator('#tracker-tare')).toBeVisible();
  await expect(detail.locator('#tracker-other')).toBeVisible();
  await detail.locator('#tracker-tare').fill('5');
  await detail.locator('#tracker-thca').fill('10');
  await detail.locator('#tracker-other').fill('0');
  await expect(detail.getByRole('button',{name:'Start tracking'})).toBeEnabled();
});
await detailContext.close();
await browser.close();
const failures=results.filter(x=>!x.pass);
console.log(JSON.stringify({passed:results.length-failures.length,failed:failures.length,failures},null,2));
if(failures.length)process.exitCode=1;
