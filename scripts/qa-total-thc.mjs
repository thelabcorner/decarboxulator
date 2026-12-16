import {chromium,webkit,expect} from '@playwright/test';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4397';
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch(name==='Chromium'?{channel:'chrome'}:{});
 try{
 for(const width of [1440,390]){
 const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/tools/total-thc/',{waitUntil:'networkidle'});
 await expect(page.getByRole('heading',{name:'Total THC calculator',exact:true})).toBeVisible();
 const neutral=page.getByLabel('Δ9-THC',{exact:true}),acid=page.getByLabel('THCa',{exact:true});
 await neutral.fill('1');await acid.fill('20');
 await page.getByRole('button',{name:'0.877 reporting',exact:true}).click();
 await expect(page.locator('.total-thc-sum')).toContainText('18.54%');
 await page.getByLabel('Measured moisture (optional)').fill('10');
 await expect(page.locator('.total-thc-basis-card')).toContainText('20.6');
 await page.getByRole('button',{name:'mg/g',exact:true}).click();
 await expect(neutral).toHaveValue('10');await expect(acid).toHaveValue('200');
 await expect(page.locator('.total-thc-sum')).toContainText('18.54%');
 await page.getByRole('button',{name:'Dry weight',exact:true}).click();
 await expect(page.locator('.total-thc-basis-card')).toContainText('18.54%');
 await page.getByRole('tab',{name:'Breakdown',exact:true}).click();
 await expect(page.getByRole('heading',{name:'THC-equivalent composition'})).toBeVisible();
 await page.getByRole('tab',{name:'Calculator',exact:true}).click();
 await page.getByRole('button',{name:'Bookmark calculation',exact:true}).click();
 await expect(page.getByRole('button',{name:'Update bookmarked calculation',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Open this saved calculation',exact:true}).click();
 await expect(page.getByRole('region',{name:'Total THC recalculated details'})).toBeVisible();
 await expect(page.locator('.saved-model-preview .total-thc-sum')).toContainText('18.54%');
 await page.getByRole('button',{name:'Close saved library'}).click();
 await page.reload({waitUntil:'networkidle'});
 await expect(acid).toHaveValue('200');
 await acid.fill('1000');
 await expect(page.getByText('THC and THCa cannot exceed', {exact:false})).toBeVisible();
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Page overflow');
 if(errors.length)throw Error(errors.join(';'));
 console.log(name,width,'PASS');
 await page.close();
 }
 }finally{await browser.close();}
}