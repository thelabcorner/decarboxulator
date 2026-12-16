import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
const url='http://127.0.0.1:4317/tools/terpene-boiling-points/';
for(const engine of [chromium,webkit]){
 const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{for(const width of [320,390,768,1440,1920]){
 const mobile=width<500;
 const p=await b.newPage({viewport:{width,height:900},hasTouch:mobile,colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 assert.equal((await p.goto(url,{waitUntil:'networkidle'})).status(),200);
 const chart=p.locator('.saturation-explorer').first(),v=chart.locator('.saturation-gesture-viewport'),z=chart.locator('.saturation-zoom');
 await expect(v).toHaveAttribute('data-pan','true');
 await v.scrollIntoViewIfNeeded();
 const box=await v.boundingBox();assert.ok(box);
 if(!mobile){
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await p.mouse.wheel(0,-180);
 await expect(z).not.toHaveText('1×');
 await chart.getByRole('button',{name:'Touch pan and pinch'}).click();
 await chart.getByRole('button',{name:'Reset chart'}).click();
 await v.scrollIntoViewIfNeeded();const r=await v.boundingBox();
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.wheel(0,-180);
 await expect(z).not.toHaveText('1×');
 }else{
  if(engine===chromium){
   const cdp=await p.context().newCDPSession(p);
   const r=await v.boundingBox(),cx=r.x+r.width/2,cy=r.y+r.height/2;
   const pair=d=>[{x:cx-d,y:cy,id:1},{x:cx+d,y:cy,id:2}];
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pair(15)});
   for(const d of [22,30,40,48]){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pair(d)});await p.waitForTimeout(35)}
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await expect(z).not.toHaveText('1×');
   const before=await chart.locator('.saturation-range').innerText();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:1}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+32,y:cy,id:1}]});
   await p.waitForTimeout(80);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await expect(chart.locator('.saturation-range')).not.toHaveText(before);
   await cdp.detach();
  }else{
   await chart.getByRole('button',{name:'Zoom in'}).tap();
   await expect(z).toHaveText('1.5×');
  }
  await chart.getByRole('button',{name:'Touch pan and pinch'}).tap();
  await expect(v).toHaveAttribute('data-pan','false');
  assert.equal(await v.evaluate(e=>getComputedStyle(e).touchAction),'pan-y');
  await v.tap();await expect(chart.locator('.saturation-readout')).toContainText('α-Pinene');
 }
 await chart.getByRole('button',{name:/Curves/}).click();
 const picker=p.getByRole('dialog',{name:'Visible curves'});
 await expect(picker).toBeVisible();
 const sv=picker.locator('.scroll-view__viewport');await expect(sv).toBeVisible();
 const bounds=await picker.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=901,JSON.stringify(bounds));
 await picker.getByRole('button',{name:/β-Pinene/}).click();
 await expect(chart.locator('polyline[data-compound]')).toHaveCount(2);
 await picker.getByRole('button',{name:'Done',exact:true}).click();
 await expect(picker).toHaveCount(0);
 const geo=await chart.evaluate(e=>({overflow:e.scrollWidth-e.clientWidth,doc:document.documentElement.scrollWidth-innerWidth}));assert.ok(geo.overflow<=1&&geo.doc<=1,JSON.stringify(geo));assert.deepEqual(errors,[]);
 console.log('PASS',engine.name(),width,mobile?(engine===chromium?'native pinch + drag + tap':'tap + touch mode'):'unmodified wheel in both modes',JSON.stringify(geo));
 await p.close();
 }}finally{await b.close()}
}
