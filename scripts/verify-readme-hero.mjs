import { chromium, webkit } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dir=resolve(root,'docs/readme'), artifacts=resolve(root,'artifacts/readme-hero');
mkdirSync(artifacts,{recursive:true});
const names=['hero','hero-mobile','hero-still','hero-mobile-still'];
const manifest=JSON.parse(readFileSync(resolve(dir,'assets.json'),'utf8'));
const readme=readFileSync(resolve(root,'README.md'),'utf8');
const svg=Object.fromEntries(names.map(n=>[n,readFileSync(resolve(dir,manifest[n]),'utf8')]));
const url=n=>'data:image/svg+xml;base64,'+Buffer.from(svg[n]).toString('base64');
const hash=b=>createHash('sha256').update(b).digest('hex');
for(const n of names){assert.equal(manifest[n],n+'-'+hash(svg[n]).slice(0,16)+'.svg');assert.ok(readme.includes('docs/readme/'+manifest[n]),n+' README reference');}
const all=[];
for (const [engine,driver] of [['chromium',chromium],['webkit',webkit]]) {
const browser=await driver.launch(engine==='chromium'?{channel:'chrome',headless:true}:{headless:true});
const page=await browser.newPage({viewport:{width:1200,height:800},deviceScaleFactor:1});
try {
 for(const n of names){
   const details=await page.evaluate(markup=>{
     const doc=new DOMParser().parseFromString(markup,'image/svg+xml');
     const ids=[...doc.querySelectorAll('[id]')].map(e=>e.id);
     return {errors:doc.querySelectorAll('parsererror').length,duplicateIds:ids.length-new Set(ids).size,animation:doc.querySelectorAll('animate,animateTransform,animateMotion').length,external:[...doc.querySelectorAll('[href],[src]')].filter(e=>!((e.getAttribute('href')||e.getAttribute('src')||'').startsWith('#'))).length,unsafe:doc.querySelectorAll('script,foreignObject').length,viewBox:doc.documentElement.getAttribute('viewBox')};
   },svg[n]);
   assert.equal(details.errors,0,n);assert.equal(details.duplicateIds,0,n);
   assert.equal(details.external,0,n);assert.equal(details.unsafe,0,n);
   assert.equal(details.animation>0,!n.endsWith('still'),n);
   assert.equal(details.viewBox,n.includes('mobile')?'0 0 640 760':'0 0 1200 428');
   assert.ok(Buffer.byteLength(svg[n])<=600000,n+' byte budget');
   assert.ok(!/font-family[^>]*(?:monospace|SFMono|Consolas)/i.test(svg[n]),n+' sans-only typography');
   assert.ok(!/CAUSTIC FIELD \/ DCXR|ILLUSTRATIVE MOTION/.test(svg[n]),n+' no editorial overlay');
   assert.ok(svg[n].includes('id="veil"')&&svg[n].includes('mask="url(#art-mask)"'),n+' preserved vignette');
   assert.equal((svg[n].match(/class="split-metadata-badge"/g)||[]).length,2,n+' segmented metadata badges');
   assert.ok(svg[n].includes('>Cannabis Decarboxylation</text>')&&svg[n].includes('>Toolkit</text>'),n+' toolkit badge labels');
   assert.ok(!svg[n].includes('Scientific software</text>'),n+' no stale metadata label');
   assert.ok(svg[n].includes('class="wordmark-trademark"')&&!svg[n].includes('baseline-shift="super"'),n+' explicit trademark alignment');


   console.log(n,JSON.stringify(details));
 }
 const outcomes=[];
 for(const [width,height,reduced,expected] of [[1200,800,'no-preference','hero'],[390,844,'no-preference','hero-mobile'],[1200,800,'reduce','hero-still'],[390,844,'reduce','hero-mobile-still']]){
   await page.setViewportSize({width,height});
   await page.emulateMedia({reducedMotion:reduced});
   await page.setContent('<body style="margin:0;background:#0d1117"><picture><source media="(max-width: 600px) and (prefers-reduced-motion: reduce)" srcset="'+url('hero-mobile-still')+'"><source media="(prefers-reduced-motion: reduce)" srcset="'+url('hero-still')+'"><source media="(max-width: 600px)" srcset="'+url('hero-mobile')+'"><img style="width:100%;display:block" src="'+url('hero')+'"></picture></body>');
   const image=page.locator('img');await image.evaluate(e=>e.decode());
   const geometry=await image.evaluate(e=>({src:e.currentSrc,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}));
   assert.equal(geometry.src,url(expected));assert.equal(geometry.width,width);
   const first=await image.screenshot({path:resolve(artifacts,engine+'-'+expected+'-a.png')});
   const clip=width<=600?{x:0,y:Math.floor(geometry.height*.65),width,height:Math.floor(geometry.height*.30)}:{x:Math.floor(width*.66),y:15,width:Math.floor(width*.30),height:Math.floor(geometry.height*.70)};
   const artA=await page.screenshot({clip});
   await page.waitForTimeout(900);
   const artB=await page.screenshot({clip});
   assert.equal(hash(artA)!==hash(artB),reduced==='no-preference',expected+' SIEVE field playback');
   const second=await image.screenshot({path:resolve(artifacts,engine+'-'+expected+'-b.png')});
   const changes=hash(first)!==hash(second);
   assert.equal(changes,reduced==='no-preference',expected+' image-mode playback');
   outcomes.push({engine,expected,width,height:geometry.height,reduced,changes,fieldChanges:hash(artA)!==hash(artB)});
 }
 console.log(JSON.stringify(outcomes));
 all.push(...outcomes);
}finally{await browser.close();}
}
writeFileSync(resolve(artifacts,'verification.json'),JSON.stringify(all,null,2)+'\n');
