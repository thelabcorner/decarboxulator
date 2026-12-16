import assert from 'node:assert/strict';
import {chromium,webkit} from '@playwright/test';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4317';
const routes=['/',...['thca-to-thc','thc-to-thca','batch-yield','thca-percentage','edible-dosage','max-pressure','decarb-tracker','pressure-tracker','scale-resolution','gauge-resolution','cartridge-formulation','extract-formulation','terpene-boiling-points'].map(x=>'/tools/'+x)];
let passed=0;
await Promise.all([chromium,webkit].map(async engine=>{
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{
 for(const width of [320,390,768,1440])for(const theme of ['dark','light']){
 const p=await b.newPage({viewport:{width,height:900},colorScheme:theme,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
 try{
 for(const route of routes){
 const errors=[];const onerror=e=>errors.push(e.message);p.on('pageerror',onerror);
 const response=await p.goto(base+route,{waitUntil:'domcontentloaded'});
 assert.equal(response.status(),200,route);
 const header=p.locator('.calculator-page-heading');
 await header.waitFor();
 await p.waitForFunction(theme=>document.documentElement.classList.contains('dark')===(theme==='dark'),theme);
 await p.waitForFunction(()=>document.querySelector('.calculator-heading-art canvas')?.dataset.rendered==='true'&&document.querySelector('.studio-closing-art canvas')?.dataset.rendered==='true');
 const geo=await header.evaluate(e=>({title:e.querySelector('h1')?.textContent,subtitle:e.querySelector('p')?.textContent,buttons:e.querySelectorAll('button,a,input,[tabindex]').length,overflow:e.scrollWidth-e.clientWidth,art:e.querySelector('canvas').width*e.querySelector('canvas').height,h1s:document.querySelectorAll('h1').length,icons:document.querySelectorAll('.studio-closing-nav a svg').length,edge:document.querySelector('.studio-closing-art canvas')?.width,edgeSquare:(()=>{const c=document.querySelector('.studio-closing-art canvas');const b=c.getBoundingClientRect();return Math.abs(b.width/c.width-6)<.01&&Math.abs(b.height/c.height-6)<.01})()}));
 assert.ok(geo.title&&geo.subtitle&&geo.buttons===0&&geo.overflow<=1&&geo.art<=5760&&geo.h1s===1&&geo.icons===16&&geo.edge<=187&&geo.edgeSquare,JSON.stringify({route,width,geo}));
 assert.deepEqual(errors,[]);p.off('pageerror',onerror);passed++;
 }
 console.log('PASS',engine.name(),width,theme,routes.length);
 }finally{await p.close();}
 }
 const p=await b.newPage({viewport:{width:1440,height:900},colorScheme:'dark',serviceWorkers:'block'});
 await p.goto(base+'/tools/batch-yield',{waitUntil:'networkidle'});
 const canvas=p.locator('.calculator-heading-art canvas');const image=()=>canvas.evaluate(c=>c.toDataURL());
 const a=await image();await p.waitForTimeout(450);assert.notEqual(await image(),a,'header animates');
 await p.locator('.studio-closing-footer').scrollIntoViewIfNeeded();
 const edge=p.locator('.studio-closing-art canvas');const hash=()=>edge.evaluate(c=>c.toDataURL());
 const x=await hash();await p.waitForTimeout(450);assert.notEqual(await hash(),x,'footer edge animates');
 await p.emulateMedia({reducedMotion:'reduce'});await p.waitForTimeout(200);const y=await hash();await p.waitForTimeout(350);assert.equal(await hash(),y,'reduced motion settles');
 await p.close();console.log('PASS',engine.name(),'animation and reduced motion');
 }finally{await b.close();}
}));
console.log('PASS',passed,'header cases');
