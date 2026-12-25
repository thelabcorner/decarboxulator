import { chromium, expect } from '@playwright/test';

const origin = process.env.V4_URL || 'http://127.0.0.1:4317';
const browser = await chromium.launch({channel: 'chrome', headless: true});
const widths = process.env.V4_QA_WIDTH ? [Number(process.env.V4_QA_WIDTH)] : [390, 1440];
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
async function gotoRetry(page, url) {
  try { await page.goto(url, {waitUntil:'domcontentloaded', timeout:20000}); }
  catch { await page.goto(url, {waitUntil:'domcontentloaded', timeout:20000}); }
}
async function visible(locator) {
  try { await expect(locator).toBeVisible({timeout:2500}); return true; }
  catch { return false; }
}
for (const width of widths) {
  for (const theme of (process.env.V4_QA_THEME ? [process.env.V4_QA_THEME] : ['light','dark'])) {
    let page = await browser.newPage({viewport:{width,height:900}, deviceScaleFactor:1});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(value => localStorage.setItem('decarboxulator-theme', value),theme);
    try {
      // Total THC formula article: refreshed live panel, preserved semantics.
      await gotoRetry(page, origin + '/learn/total-thc-formula');
      await page.waitForFunction(() => document.querySelector('#article-thca') !== null, null, {timeout:10000});
      await page.waitForFunction(() => document.documentElement.style.colorScheme ===
        (localStorage.getItem('decarboxulator-theme') || 'light'), null, {timeout:10000});
      const thca = page.locator('#article-thca');
      const thc = page.locator('#article-thc');
      const thcOut = page.locator('.total-thc-example-value output');
      check(await thca.inputValue() === '20' && await thc.inputValue() === '1',
        width+' '+theme+' total THC defaults preserved');
      check(await textEquals(thcOut,'18.545%'), width+' '+theme+' total THC 20/1 example', (await thcOut.textContent())||'');
      await thca.fill('10');
      check(await textEquals(thcOut,'9.772%'), width+' '+theme+' total THC recomputes', (await thcOut.textContent())||'');
      await thca.fill('80'); await thc.fill('30');
      check(await visible(page.locator('.total-thc-example-error')), width+' '+theme+' total THC over-100 alert');
      await page.locator('.total-thc-example-reset').click();
      check(await textEquals(thcOut,'18.545%'), width+' '+theme+' total THC reset');
      // Keyboard: focus reaches the THCa field and typing updates the model.
      await thca.focus();
      check(await page.evaluate(() => document.activeElement?.id) === 'article-thca', width+' '+theme+' total THC keyboard focus');
      const thcOverflow = await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 2);
      check(thcOverflow, width+' '+theme+' total THC no horizontal overflow');

      // Scale resolution article: rounding-bound interpreter.
      await gotoRetry(page, origin + '/learn/scale-resolution');
      await page.getByRole('heading', {name:'Scale Resolution and Gravimetric Progress'}).waitFor({timeout:10000});
      await page.waitForFunction(() => document.documentElement.style.colorScheme ===
        (localStorage.getItem('decarboxulator-theme') || 'light'), null, {timeout:10000});
      const sample = page.locator('#scale-resolution-sample');
      const increment = page.locator('#scale-resolution-increment');
      const loss = page.locator('#scale-resolution-loss');
      const scaleOut = page.locator('.scale-resolution-example-value output');
      check(await sample.inputValue() === '10' && await increment.inputValue() === '0.01',
        width+' '+theme+' scale defaults');
      check(await textEquals(scaleOut,'50.0%'), width+' '+theme+' scale apparent progress', (await scaleOut.textContent())||'');
      const captionText = (await page.locator('.scale-resolution-example-value p').textContent()) || '';
      check(captionText.includes('1.02'), width+' '+theme+' scale rounding bound caption', captionText);
      await page.getByRole('button',{name:'Use a display increment of 0.001 grams'}).click();
      const fineCaption = (await page.locator('.scale-resolution-example-value p').textContent()) || '';
      check(fineCaption.includes('0.1'), width+' '+theme+' scale finer increment shrinks bound', fineCaption);
      await loss.fill('2');
      check(await textEquals(scaleOut,'–'), width+' '+theme+' scale over-maximum loss rejected');
      check(await visible(page.locator('.scale-resolution-example-error')), width+' '+theme+' scale over-maximum explained');
      await page.locator('.scale-resolution-example-reset').click();
      check(await textEquals(scaleOut,'50.0%'), width+' '+theme+' scale reset');
      const scaleOverflow = await page.evaluate(() =>
        document.documentElement.scrollWidth <= innerWidth + 2);
      check(scaleOverflow, width+' '+theme+' scale no horizontal overflow');

      // Contextual link from the progress article reaches the new article.
      // Fresh page: repeated full navigations trip the preview service worker.
      await page.close();
      page = await browser.newPage({viewport:{width,height:900}, deviceScaleFactor:1});
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(value => localStorage.setItem('decarboxulator-theme', value),theme);
      await gotoRetry(page, origin + '/learn/decarb-progress-by-weight');
      const scaleLink = page.getByRole('link', {name:'scale resolution and gravimetric progress'}).first();
      check(await scaleLink.count() > 0, width+' '+theme+' progress article links to scale article');
      if (await scaleLink.count() > 0) {
        await scaleLink.click();
        await page.waitForURL('**/learn/scale-resolution', {timeout:10000});
        check(new URL(page.url()).pathname === '/learn/scale-resolution', width+' '+theme+' link navigates');
      }
      check(errors.length===0,width+' '+theme+' no script errors',errors.join('; '));
    } catch(error) {
      failures++;
      results.push({pass:false,name:width+' '+theme+' runtime',detail:String(error)});
    }
    await page.close();
  }
}
await browser.close();
console.log(JSON.stringify({passed:results.length-failures,failed:failures,results},null,2));
if(failures) process.exitCode=1;
