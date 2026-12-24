import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.SMOKE_URL || 'http://127.0.0.1:5174';
const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0, checks = 0;
const assert = (condition, name, details) => {
  checks++;
  if (condition) return;
  failures++;
  console.error('FAIL', name, details ? JSON.stringify(details) : '');
};
const frameOf = (page, selector) => page.evaluate((sel) => {
  const canvas = document.querySelector(sel);
  if (!canvas) return null;
  canvas.dataset.rendered = canvas.dataset.rendered || '';
  return { data: canvas.toDataURL(), rendered: canvas.dataset.rendered };
}, selector);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  // --- FAQ: reaction layout, ordering of Scientific sources ---
  await page.goto(base + '/learn/decarboxylation-math', { waitUntil: 'networkidle' });
  const reaction = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.science-molecule')];
    const dot = (kind) => {
      const el = document.querySelector(`.science-molecule[data-kind="${kind}"] > i`);
      return el ? getComputedStyle(el).backgroundColor : null;
    };
    const top = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      return el.getBoundingClientRect().top + window.scrollY;
    };
    return {
      labels: els.map(e => e.textContent.replace(/\s+/g, ' ').trim()),
      aria: document.querySelector('.science-reaction')?.getAttribute('aria-label'),
      heatDot: dot('heat'), gasDot: dot('gas'),
      barLast: (() => { const s = document.querySelectorAll('.science-mass-bar > span'); return s.length ? getComputedStyle(s[s.length - 1]).backgroundColor : null; })(),
      sourcesTop: top('#science-sources'),
      faqTop: top('#science-questions'),
      calcTop: top('#science-calculators'),
      sourceLinks: document.querySelectorAll('#science-sources .science-sources a').length,
      libraryText: document.querySelector('#science-library')?.textContent || '',
      perAnimButtons: document.querySelectorAll('.science-art-control, .research-footer-motion, button[aria-label*="caustic" i], button[aria-label*="research artwork" i]').length,
    };
  });
  assert(JSON.stringify(reaction.labels) === JSON.stringify(['THCaStarting acid', 'HeatReaction condition', 'THCNeutral product', 'CO2Released gas']), 'reaction order THCa + Heat -> THC + CO2', reaction);
  assert(/heat, a reaction condition/i.test(reaction.aria || ''), 'reaction aria keeps heat as condition', reaction.aria);
  assert(reaction.heatDot === 'rgb(211, 163, 104)', 'Heat dot uses existing orange/tan', reaction.heatDot);
  assert(reaction.gasDot === 'rgb(87, 155, 204)', 'CO2 dot uses existing THC blue #579bcc', reaction.gasDot);
  assert(reaction.barLast === 'rgb(87, 155, 204)', 'CO2 mass-bar segment matches CO2 blue', reaction.barLast);
  assert(reaction.sourcesTop > reaction.faqTop && reaction.sourcesTop < reaction.calcTop, 'Scientific sources below FAQ, above Calculators', reaction);
  assert(reaction.sourceLinks === 6, 'all six scientific source links preserved', reaction.sourceLinks);
  assert(!/Scientific sources/.test(reaction.libraryText), 'Scientific sources removed from Research library block', reaction.libraryText.slice(0, 120));
  assert(reaction.perAnimButtons === 0, 'no per-animation play/pause buttons on FAQ', reaction.perAnimButtons);

  const balance = page.locator('.science-balance-visual');
  await balance.scrollIntoViewIfNeeded();
  await wait(400);
  mkdirSync('artifacts', { recursive: true });
  await balance.screenshot({ path: 'artifacts/v4-polish-mass-balance-desktop.png' });

  // --- Hero caustics: continuously animating (no 4.6s stop applies to hero; still changes after pause-free wait) ---
  const hero1 = await frameOf(page, '.science-caustics canvas');
  await wait(1500);
  const hero2 = await frameOf(page, '.science-caustics canvas');
  assert(hero1?.data && hero1.data !== hero2.data, 'hero caustics keep animating', { rendered: hero2?.rendered });

  // --- Settings: Pause motion default off, toggling pauses + persists, resuming works ---
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  const pauseToggle = page.getByRole('switch', { name: 'Pause motion', exact: true });
  assert(await pauseToggle.isVisible(), 'Pause motion switch present in Settings');
  assert(!(await pauseToggle.isChecked()), 'Pause motion default OFF');
  await dialog.screenshot({ path: 'artifacts/v4-polish-settings-desktop.png' });
  const agentHint = await page.locator('#agent-access-hint').textContent();
  assert(/read-only/i.test(agentHint) && /cannot create, edit, save, import, or export/i.test(agentHint), 'agent caption states read-only accurately', agentHint);
  await pauseToggle.click();
  assert(await pauseToggle.isChecked(), 'Pause motion can be turned on');
  assert(await page.evaluate(() => localStorage.getItem('decarboxulator-v4:pause-motion') === 'paused'), 'pause choice persisted to localStorage');
  assert(await page.evaluate(() => document.documentElement.dataset.pauseMotion === 'true'), 'html data-pause-motion=true');
  await page.getByRole('button', { name: 'Close settings', exact: true }).first().click();
  await wait(300);
  const paused1 = await frameOf(page, '.science-caustics canvas');
  await wait(1500);
  const paused2 = await frameOf(page, '.science-caustics canvas');
  assert(paused1?.data && paused1.data === paused2.data, 'hero caustics hold still frame while Pause motion on');

  // Persistence across reload + route change (header caustics on a calculator page)
  await page.reload({ waitUntil: 'networkidle' });
  assert(await page.evaluate(() => localStorage.getItem('decarboxulator-v4:pause-motion') === 'paused'), 'pause persists across reload');
  await page.goto(base + '/tools/thca-to-thc', { waitUntil: 'networkidle' });
  const header1 = await frameOf(page, '.calculator-heading-art canvas');
  await wait(1200);
  const header2 = await frameOf(page, '.calculator-heading-art canvas');
  assert(header1?.data && header1.data === header2.data, 'header caustics paused on calculator route after navigation');

  // Resume: turn Pause motion off in Settings, header animation must move again, including past the old 4.6s stop.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('switch', { name: 'Pause motion', exact: true }).click();
  assert(await page.evaluate(() => localStorage.getItem('decarboxulator-v4:pause-motion') === null), 'resume clears persisted pause');
  await page.getByRole('button', { name: 'Close settings', exact: true }).first().click();
  await wait(6500); // beyond the former 4.6s decorative stop
  const resumed1 = await frameOf(page, '.calculator-heading-art canvas');
  await wait(1500);
  const resumed2 = await frameOf(page, '.calculator-heading-art canvas');
  assert(resumed1?.data && resumed1.data !== resumed2.data, 'header caustics still animating after 6.5s (continuous, no finish stop)');
  assert(await page.evaluate(() => document.querySelectorAll('button[aria-label*="caustic" i]').length) === 0, 'no per-animation buttons on calculator page');

  // Footer edge caustics also continuously animate
  await page.evaluate(() => document.querySelector('.studio-closing-footer')?.scrollIntoView());
  await wait(500);
  const edgeCount = await page.evaluate(() => document.querySelectorAll('.studio-closing-art canvas').length);
  assert(edgeCount === 1, 'footer edge caustics present', edgeCount);

  // --- Homepage eyebrow badges removed ---
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const explainer = page.locator('.workbench-explainer');
  const explainerText = await explainer.textContent();
  assert(!/Scientific basis/.test(explainerText) && !/THCa conversion</.test(explainerText.replace('THCa conversion to', 'X')), 'homepage eyebrow badges absent', explainerText.slice(0, 160));
  assert(/How the THCa to THC calculator works/.test(explainerText), 'homepage heading intact');
  await explainer.scrollIntoViewIfNeeded();
  await wait(400);
  await explainer.screenshot({ path: 'artifacts/v4-polish-home-explainer-desktop.png' });

  assert(errors.length === 0, 'no page errors (main context)', errors);
  await context.close();

  // --- Reduced motion: still frame even with Pause motion OFF ---
  const reducedContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const reducedPage = await reducedContext.newPage();
  await reducedPage.goto(base + '/learn/decarboxylation-math', { waitUntil: 'networkidle' });
  const r1 = await frameOf(reducedPage, '.science-caustics canvas');
  await wait(1500);
  const r2 = await frameOf(reducedPage, '.science-caustics canvas');
  assert(r1?.data && r1.data === r2.data, 'prefers-reduced-motion holds still frame with Pause motion default off');
  await reducedContext.close();

  // --- Mobile FAQ ---
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const mobile = await mobileContext.newPage();
  await mobile.goto(base + '/learn/decarboxylation-math', { waitUntil: 'networkidle' });
  const mobileBalance = mobile.locator('.science-balance-visual');
  await mobileBalance.scrollIntoViewIfNeeded();
  await wait(400);
  await mobileBalance.screenshot({ path: 'artifacts/v4-polish-mass-balance-mobile.png' });
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(overflow <= 1, 'mobile FAQ no horizontal overflow', overflow);
  const orderWidths = await mobile.evaluate(() => [...document.querySelectorAll('.science-molecule')].map(e => Math.round(e.getBoundingClientRect().width)));
  assert(orderWidths.every(w => w > 40), 'mobile molecule columns readable width', orderWidths);
  await mobileContext.close();
} finally {
  await browser.close();
}
console.log('V4 polish QA: ' + (checks - failures) + '/' + checks + ' checks passed.');
if (failures) process.exit(1);
