import { chromium, webkit } from '@playwright/test';
for (const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]) {
 const browser=await engine.launch(name==='Chromium'?{channel:'chrome'}:{});
 try{
 const page=await browser.newPage({viewport:{width:1728,height:900},serviceWorkers:'block'});
 await page.goto('http://127.0.0.1:4397/tools/decarb-tracker/',{waitUntil:'networkidle'});
 await page.locator('.studio-rail').getByRole('button',{name:'Saved library'}).click();
 await page.locator('.saved-library-header').waitFor();
 const geometry=await page.evaluate(()=>Object.fromEntries(['.studio-pane-heading','.workspace-toolbar','.saved-library-header'].map(s=>{const b=document.querySelector(s).getBoundingClientRect();return [s,[b.top,b.bottom,b.height]]})));
 console.log(name,JSON.stringify(geometry));
 if(new Set(Object.values(geometry).map(v=>JSON.stringify(v))).size!==1)throw Error('Header mismatch');
 await page.setViewportSize({width:390,height:820});
 const height=await page.locator('.saved-library-header').evaluate(e=>e.getBoundingClientRect().height);
 if(height!==48)throw Error('Mobile header mismatch');
 }finally{await browser.close();}
}