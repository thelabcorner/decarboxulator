import { chromium, expect } from '@playwright/test';

const origin = process.env.V4_URL || 'http://127.0.0.1:4317';
const path = '/learn/decarb-progress-by-weight';
const browser = await chromium.launch({channel: 'chrome', headless: true});
const widths = process.env.V4_QA_WIDTH ? [Number(process.env.V4_QA_WIDTH)] : [390, 768, 1024, 1440, 1920];
const results = [];
let failures = 0;
function check(condition, name, detail = '') {
  results.push({pass:Boolean(condition), name, detail});
  if (!condition) failures++;
}
async function textEquals(locator, value) {
  try { await expect(locator).toHaveText(value, {timeout:2500}); return true; }
  catch { return false; }
}
async function visible(locator) {
  try { await expect(locator).toBeVisible({timeout:2500}); return true; }
  catch { return false; }
}
async function hasCount(locator, value) {
  try { await expect(locator).toHaveCount(value, {timeout:2500}); return true; }
  catch { return false; }
}
for (const width of widths) {
  for (const theme of (process.env.V4_QA_THEME ? [process.env.V4_QA_THEME] : ['light','dark'])) {
    const page = await browser.newPage({viewport:{width,height:900}, deviceScaleFactor:1});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(value => localStorage.setItem('decarboxulator-theme', value),theme);
    const response = await page.goto(origin + path, {waitUntil:'domcontentloaded', timeout:20000});
    try {
      await page.getByRole('heading', {name:'Track THCa Decarb Progress by Weight'}).waitFor({timeout:10000});
      // SSR can render controls before React handlers are attached. The app's
      // theme effect is a reliable hydration-ready signal at every viewport.
      await page.waitForFunction(() => document.documentElement.style.colorScheme ===
        (localStorage.getItem('decarboxulator-theme') || 'light'), null, {timeout:10000});
      const acid = page.getByRole('textbox',{name:/Starting THCa mass/});
      const loss = page.getByRole('textbox',{name:/Observed mass lost/});
      const output = page.locator('.progress-example-value output');
      const bar = page.getByRole('progressbar',{name:/Apparent conversion based on CO2 loss/});
      check(response?.status() === 200, width+' '+theme+' route HTTP', String(response?.status()));
      check(await acid.inputValue() === '10' && await loss.inputValue() === '0.614',
        width+' '+theme+' defaults');
      check((await output.textContent())?.trim() === '50.0%', width+' '+theme+' 10g/0.614g example', (await output.textContent())||'');
      check(Math.abs(Number(await bar.getAttribute('aria-valuenow'))-50)<0.02,width+' '+theme+' progress accessible');
      const overflowing=await page.evaluate(()=>{
        const e=document.querySelector('.content-main .scroll-view__viewport');
        return !e || e.scrollWidth>e.clientWidth+2 || document.documentElement.scrollWidth>innerWidth+2;
      });
      check(!overflowing,width+' '+theme+' no horizontal overflow');
      await page.getByRole('button',{name:'Simulate 100% apparent conversion'}).click();
      check(await textEquals(output,'100.0%'),width+' '+theme+' full conversion preset', 'loss='+await loss.inputValue()+'; output='+await output.textContent()+'; errors='+JSON.stringify(await page.getByRole('alert').allTextContents()));
      await page.getByRole('button',{name:'Simulate 0% apparent conversion'}).click();
      check(await textEquals(output,'0.0%'),width+' '+theme+' zero conversion preset');
      await page.getByRole('button',{name:'Simulate 50% apparent conversion'}).click();
      check(await textEquals(output,'50.0%'),width+' '+theme+' half conversion preset');
      await loss.fill('2');
      check(await textEquals(output,'—'),width+' '+theme+' invalid over-loss no invented progress');
      check(await visible(page.getByRole('alert')),width+' '+theme+' invalid over-loss explained');
      check(await hasCount(page.getByRole('progressbar'),0),width+' '+theme+' invalid progress hidden');
      await acid.fill('0');
      check(await visible(page.getByRole('alert')),width+' '+theme+' zero starting THCa explained');
      await page.getByRole('button',{name:/Restore the 10 g example|Reset/}).click();
      check(await textEquals(output,'50.0%'),width+' '+theme+' reset');
      check(errors.length===0,width+' '+theme+' no script errors',errors.join('; '));
      if ([390,1440,1920].includes(width) && theme==='dark') {
        await page.screenshot({path:'artifacts/decarb-progress-'+width+'.png',fullPage:false});
      }
    } catch(error) {
      failures++;
      results.push({pass:false,name:width+' '+theme+' runtime',detail:String(error)});
    }
    await page.close();
  }
}
const home = await browser.newPage({viewport:{width:1440,height:900}});
await home.goto(origin+'/',{waitUntil:'domcontentloaded'});
check(await home.getByText('04 articles').isVisible(),'overview dynamically shows four articles');
const articleLink=home.getByRole('link',{name:/Track THCa Decarb Progress by Weight/}).first();
check(await articleLink.count() > 0,'overview fourth article link exists');
if (await articleLink.count()>0) {
 await articleLink.click();
 check(new URL(home.url()).pathname===path,'overview fourth article navigates');
}
await home.close();
await browser.close();
console.log(JSON.stringify({passed:results.length-failures,failed:failures,results},null,2));
if(failures) process.exitCode=1;
