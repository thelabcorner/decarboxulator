import satori from 'satori';
import { getOgPages } from './og-registry.mjs';
import { createElement as h } from 'react';
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateBrandIcons } from './generate-brand-icons.mjs';

const root = new URL('../', import.meta.url);
const pages = getOgPages();
const assets = JSON.parse(readFileSync(new URL('docs/readme/assets.json', root), 'utf8'));
const hero = readFileSync(new URL('docs/readme/' + assets['hero-still'], root), 'utf8');
// Reuse the exact SIEVE frame and vignette from the published README artwork.
// Static PNGs are deliberate: social crawlers generally don't play SVG animation.
const defs = hero.match(/<defs>[\s\S]*?<\/defs>/)?.[0];
const field = hero.match(/<g clip-path="url\(#frame\)">[\s\S]*?(?=<g transform="translate\(44 37\)" font-family=)/)?.[0];
if (!defs || !field) throw new Error('README still artwork structure changed; update the OG field extraction');
const backgroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">${defs}<rect width="1200" height="630" fill="#161618"/><g transform="scale(1 1.472)">${field}</g></svg>`;
const background = 'data:image/png;base64,' + Buffer.from(new Resvg(backgroundSvg).render().asPng()).toString('base64');
const logo = 'data:image/svg+xml;base64,' + readFileSync(new URL('public/brand/SVG/dcxr-dark.svg', root)).toString('base64');
const fonts = [
  { name: 'Inter', data: readFileSync(new URL('scripts/fonts/Inter-Regular.ttf', root)), weight: 400, style: 'normal' },
  { name: 'Inter', data: readFileSync(new URL('scripts/fonts/Inter-Bold.ttf', root)), weight: 700, style: 'normal' },
];
const div = (style, ...children) => h('div', { style: { display: 'flex', ...style } }, ...children);
const text = (value, style = {}) => div({ fontFamily: 'Inter', ...style }, value);
const badge = (label, accent = false) => div({
  padding: '8px 14px', borderRadius: 6, alignItems: 'center',
  backgroundColor: accent ? '#263619' : '#202023',
  border: '1px solid ' + (accent ? '#526b2c' : '#3b3b3f'),
}, text(label, { fontSize: 16, fontWeight: 700, color: accent ? '#c1ec73' : '#c4c4c9' }));

function card(page) {
  const home = page.path === '/';
  const heading = home ? 'Decarboxulator' : page.title.join(' ');
  const size = heading.length > 39 ? 43 : heading.length > 28 ? 50 : heading.length > 20 ? 57 : 67;
  const category = home ? 'Toolkit' : page.path.startsWith('/tools/') ? 'Calculator' : 'Reference';
  return div({
    width: 1200, height: 630, position: 'relative', backgroundColor: '#161618',
    color: '#f7f7f4', fontFamily: 'Inter', overflow: 'hidden',
  },
    h('img', { src: background, width: 1200, height: 630, style: { position: 'absolute', left: 0, top: 0 } }),
    div({ position: 'absolute', left: 66, top: 68, width: 700, height: 492, flexDirection: 'column' },
      div({ alignItems: 'center', gap: 20 },
        h('img', { src: logo, width: 76, height: 76, style: { width: 76, height: 76 } }),
        div({ flexDirection: 'column', gap: 8 },
          text('Decarboxulator', { fontSize: 23, fontWeight: 700, letterSpacing: '-.5px' }),
          text('Cannabis decarboxylation', { fontSize: 15, color: '#a1a1aa' }),
        ),
      ),
      div({ flex: 1 }),
      text(heading, { fontSize: size, fontWeight: 700, lineHeight: 1.12, letterSpacing: '-2px', maxWidth: 675 }),
      div({ width: 72, height: 4, backgroundColor: '#aaff00', marginTop: 24, marginBottom: 25 }),
      ...(home ? [text('Chemistry, made calculable.', { fontSize: 25, color: '#d4d4d8' })] : []),
      div({ height: home ? 26 : 0 }),
      div({ gap: 10 }, badge(category, true), badge(home ? 'DCXR V4' : 'DCXR')),
      div({ height: 24 }),
    ),
  );
}

mkdirSync(new URL('public/og/', root), { recursive: true });
for (const page of pages) {
  const svg = await satori(card(page), { width: 1200, height: 630, embedFont: true, fonts });
  const path = page.path === '/' ? 'og-image.png' : 'og/' + page.path.split('/').filter(Boolean).join('-') + '.png';
  writeFileSync(new URL('public/' + path, root), new Resvg(svg).render().asPng());
  console.log('OG', path);
}
generateBrandIcons();
console.log('Generated ' + pages.length + ' route-specific social cards.');
