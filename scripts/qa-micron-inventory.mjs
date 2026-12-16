import {chromium,webkit,expect} from '@playwright/test';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4397';
let cases=0;
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 const browser=await engine.launch(name==='Chromium'?{channel:'chrome'}:{});
 try{
 for(const width of [1728,390]){
 const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/tools/micron-calculator/',{waitUntil:'networkidle'});
 await expect(page.getByRole('heading',{name:'Micron calculator',exact:true})).toBeVisible();
 const geometry=await page.locator('.calculator-app-body').evaluate(el=>{
 const a=el.querySelector('.calculator-app-input').getBoundingClientRect(),b=el.querySelector('.calculator-app-overview').getBoundingClientRect();return {ax:a.x,ay:a.y,bx:b.x,by:b.y};});
 if(width>950?!(geometry.ax<geometry.bx&&Math.abs(geometry.ay-geometry.by)<2):!(geometry.ay<geometry.by))throw Error('Micron input-first placement failed '+JSON.stringify(geometry));
 const ledger=page.getByRole('region',{name:'Aperture order and fraction ledger'});
 const custom=page.getByLabel('Custom micron aperture');
 async function add(n){await page.getByRole('button',{name:'Custom aperture',exact:true}).click();await custom.fill(n);await page.locator('.micron-custom').getByRole('button',{name:'Add',exact:true}).click();}
 const trigger=page.getByRole('button',{name:'Custom aperture',exact:true});
 const tile=page.locator('.micron-aperture-card').first();
 const box=await tile.boundingBox(),customBox=await trigger.boundingBox();
 if(box.height<62||box.width<99||Math.abs(box.height-customBox.height)>1)throw Error('Aperture tile sizing mismatch');
 await expect(custom).toHaveCount(0);
 await trigger.click();await expect(custom).toBeFocused();
 await expect(page.locator('.micron-custom-add')).toBeDisabled();
 await custom.fill('invalid');await custom.press('Enter');
 await expect(custom).toHaveAttribute('aria-invalid','true');
 await custom.press('Escape');await expect(custom).toHaveCount(0);await expect(trigger).toBeFocused();
 await add('10');await expect(page.getByRole('button',{name:'Remove custom 10 micron bag'})).toHaveClass(/micron-user-aperture/);await expect(custom).toHaveCount(0);await add('20.5');await expect(custom).toHaveCount(0);
 const stack=ledger.locator('.micron-integrated-row');
 await expect(stack).toHaveCount(3);
 await expect(ledger.locator('.micron-fraction-form')).toHaveCount(0);
 const mid=stack.nth(1),top=stack.nth(0);
 const mass=mid.locator('input');
 await mass.fill('-1');await expect(mass).toHaveAttribute('aria-invalid','true');
 await mass.press('Escape');await expect(mass).toHaveValue('');
 await mass.fill('2');await mass.press('Enter');
 await expect(mid.locator('input')).toHaveValue('2');
 await top.locator('input').fill('3');
 await top.getByRole('button',{name:/Include .* in blend summary/}).click();
 await expect(top.getByRole('button',{name:/Include .* in blend summary/})).toHaveAttribute('aria-pressed','true');
 await mid.getByRole('button',{name:/Include .* in blend summary/}).click();
 await expect(page.locator('.micron-union-ranges')).toContainText('≥ 10');
 await expect(mid.locator('.micron-inline-share')).toHaveText('40%');
 await expect(top.locator('.micron-inline-share')).toHaveText('60%');
 async function external(lo,hi,m){
 await ledger.getByRole('button',{name:'External fraction'}).click();
 await ledger.getByLabel('Lower (µm)',{exact:true}).fill(lo);
 await ledger.getByLabel('Upper (µm)',{exact:true}).fill(hi);
 await ledger.getByLabel('Mass (g)',{exact:true}).fill(m);
 await ledger.getByRole('button',{name:'Add fraction',exact:true}).click();
 }
 await external('1','5','');
 const detached=ledger.locator('.micron-detached-row');
 await expect(detached).toHaveCount(1);
 await detached.first().getByRole('button',{name:/Include .* in blend summary/}).click();
 await expect(page.locator('.micron-union-ranges')).toContainText('1 – < 5');
 await external('15','30','5');
 await expect(detached).toHaveCount(2);
 await detached.nth(1).getByRole('button',{name:/Include .* in blend summary/}).click();
 await expect(page.locator('.micron-overlap')).toContainText('2 overlapping pairs');
 await expect(mid.locator('.micron-inline-share')).toHaveText('20%');
 await ledger.getByRole('button',{name:'Remove 20.5 micron bag',exact:true}).click();
 await expect(stack).toHaveCount(2);
 await expect(detached).toHaveCount(4);
 await expect(stack.first().locator('input')).toHaveValue('');
 await add('20.5');
 await expect(detached).toHaveCount(2);
 await expect(stack.nth(0).locator('input')).toHaveValue('3');
 await expect(stack.nth(1).locator('input')).toHaveValue('2');
 await page.reload({waitUntil:'networkidle'});
 await expect(stack).toHaveCount(3);
 await expect(stack.nth(1).locator('input')).toHaveValue('2');
 await expect(detached).toHaveCount(2);
 await page.getByRole('tab',{name:'Breakdown',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Fraction accounting',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Combined nominal ranges',exact:true})).toBeVisible();
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Horizontal page overflow');
 if(errors.length)throw Error(errors.join(';'));
 if(width>950){
 await page.goto(base+'/tools/thca-to-thc/',{waitUntil:'networkidle'});
 const order=await page.locator('.calculator-app-body').evaluate(el=>{const a=el.querySelector('.calculator-app-input').getBoundingClientRect(),b=el.querySelector('.calculator-app-overview').getBoundingClientRect();return a.x>b.x;});
 if(!order)throw Error('Other calculator card placement changed');
 }
 console.log(name,width,'PASS');cases++;
 await page.close();
 }
 }finally{await browser.close();}
}
console.log(cases+' browser configurations passed');
