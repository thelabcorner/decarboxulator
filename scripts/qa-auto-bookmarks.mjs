import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({viewport:{width:1920,height:900}});
const url = 'http://127.0.0.1:4317/';
const failures = [];
const assert = (ok, msg) => { if (!ok) failures.push(msg); };
const history = async () => page.evaluate(() => JSON.parse(localStorage.getItem('decarboxulator-v4:saved-calculations') || '{"entries":[]}').entries);
try {
  await page.goto(url);
  await page.getByRole('button',{name:'Bookmark calculation'}).waitFor();
  await page.waitForFunction(() => document.querySelector('.workspace-actions button[aria-label="Share"]')?.disabled === false);
  const input = page.locator('input[type=number]').first();
  await input.fill('25');
  await page.waitForTimeout(1150);
  let records = await history();
  const tool = records[0]?.tool;
  let automatic = records.filter(item => item.automatic && item.tool === tool);
  assert(automatic.length === 1, 'one recovery record exists after typing');
  assert(automatic[0]?.url.includes('25'), 'recovery URL captures edited value');
  const workingID = automatic[0]?.id;
  await input.fill('26');
  await page.waitForTimeout(1150);
  records = await history();
  automatic = records.filter(item => item.automatic && item.tool === tool);
  assert(automatic.length === 1 && automatic[0].id === workingID, 'typing replaces working record, not adds duplicates');
  assert(automatic[0]?.url.includes('26'), 'working record updates with new input');
  await page.getByRole('button',{name:'Bookmark calculation'}).click();
  records = await history();
  const bookmark = records.find(item => item.tool === tool && !item.automatic && item.url.includes('26'));
  assert(Boolean(bookmark), 'bookmark promotes recovery snapshot to permanent');
  await input.fill('35');
  await page.waitForTimeout(1150);
  records = await history();
  assert(records.some(item => item.id === bookmark?.id && item.url.includes('26')), 'subsequent edits preserve bookmark');
  assert(records.some(item => item.automatic && item.url.includes('35')), 'subsequent edits create a new replaceable recovery record');
  assert(records.filter(item => item.tool === tool).length === 2, 'one permanent and one automatic record');
  await page.getByRole('button',{name:'Add calculation to favorites'}).click();
  records = await history();
  assert(records.some(item => item.favorite && item.url.includes('35') && !item.automatic), 'starring promotes current automatic record');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('input[type=number]')?.value === '35', { timeout: 3000 }).catch(() => {});
  const restored = await page.locator('input[type=number]').first().inputValue();
  assert(restored === '35', 'latest inputs restore after reload');
  assert(await page.locator('.workspace-shelf').count() === 1, 'desktop saved shelf renders');
  console.log(JSON.stringify({pass:failures.length===0,failures,records:records.map(({id,automatic,favorite,url})=>({id,automatic,favorite,url})),restored},null,2));
} catch(error) { console.error(error); failures.push(String(error)); }
finally { await browser.close(); }
if (failures.length) process.exitCode=1;
