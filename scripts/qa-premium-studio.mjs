import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4317';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const diagnostics = [];
let failures = 0;
for (const width of [1920, 1600, 1440, 1120, 1024, 768, 760, 390]) {
  const page = await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base, {waitUntil:'domcontentloaded'});
  await page.locator('.workspace-stage').waitFor();
  await page.waitForTimeout(350);
  for (const theme of ['light','dark']) {
    await page.evaluate(mode => {
      document.documentElement.classList.toggle('dark', mode === 'dark');
      document.documentElement.style.colorScheme = mode;
    }, theme);
    const snapshot = await page.evaluate(() => {
      const metrics = {};
      for(const selector of ['.studio-sidebar','.workspace-stage','.workspace-shelf-slot','.workspace-shelf','.content-main','.studio-home','.calculator-studio','.calculator-app-body','.calculator-app-input','.calculator-app-overview']) {
        const e=document.querySelector(selector);
        if(e){const b=e.getBoundingClientRect();metrics[selector]={x:Math.round(b.x),y:Math.round(b.y),width:Math.round(b.width),height:Math.round(b.height)}}
      }
      const html=document.documentElement;
      return {theme:html.classList.contains('dark')?'dark':'light',scrollWidth:document.documentElement.scrollWidth,innerWidth,metrics};
    });
    const input = snapshot.metrics['.calculator-app-input'];
    const overview = snapshot.metrics['.calculator-app-overview'];
    const shelf = snapshot.metrics['.workspace-shelf'];
    const overflowing = snapshot.scrollWidth > width;
    const ordered = width <= 760 ? input.y <= overview.y : true;
    const shouldHaveShelf = width >= 1500;
    const shelfCorrect = Boolean(shelf && shelf.width > 100) === shouldHaveShelf;
    const pass = !overflowing && ordered && shelfCorrect && pageErrors.length === 0;
    if (!pass) failures++;
    diagnostics.push({width,theme,pass,overflowing,ordered,shelfCorrect,stage: snapshot.metrics['.workspace-stage']?.width,input:input.width,overview:overview.width,shelf:shelf?.width||0,errors:pageErrors});
    if ((width === 1920 || width === 1440 || width === 390) && theme === 'dark') await page.screenshot({path:'artifacts/studio-desktop-'+width+'.png',fullPage:false});
  }
  if (width === 1920) {
    const hide=page.getByRole('button',{name:'Hide saved workspace'}).first();
    await hide.click();
    if (await page.locator('.workspace-shelf').count()) {failures++;diagnostics.push({event:'shelf-close',pass:false})}
    await page.getByRole('button',{name:'Show saved workspace'}).click();
    if (!await page.locator('.workspace-shelf').count()) {failures++;diagnostics.push({event:'shelf-reopen',pass:false})}
  }
  await page.close();
}
await browser.close();
console.log(JSON.stringify({failures,diagnostics},null,2));
if(failures)process.exitCode=1;
