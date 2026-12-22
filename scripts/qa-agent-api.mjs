import {chromium,expect} from '@playwright/test';
const base=process.env.SMOKE_URL||'http://127.0.0.1:4397';
const browser=await chromium.launch({channel:'chrome'});
const callTool=(page,name,input={})=>page.evaluate(([n,i])=>window.DecarboxulatorAgent.call(n,i),[name,input]);
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/tools/thc-to-thca/',{waitUntil:'networkidle'});

 const probe=await page.evaluate(()=>{
   const agent=window.DecarboxulatorAgent;
   const d=Object.getOwnPropertyDescriptor(window,'DecarboxulatorAgent');
   return {exists:!!agent,frozen:!!agent&&Object.isFrozen(agent),enumerable:d?.enumerable,writable:d?.writable,configurable:d?.configurable,apiVersion:agent?.apiVersion,metaVersion:document.querySelector('meta[name="decarboxulator-agent-api"]')?.content??null};
 });
 expect(probe.exists).toBe(true);
 expect(probe.frozen).toBe(true);
 expect(probe).toMatchObject({enumerable:true,writable:false,configurable:false,apiVersion:'1.0.0',metaVersion:'1.0.0'});

 const calc=await callTool(page,'decarboxulator_calculate',{calculator:'conversion',inputs:{cannabinoid:'THCa',unit:'g',mass:2}});
 expect(calc.status).toBe('ok');
 expect(calc.data.provenance.model).toContain('convert()');

 const workspace=await callTool(page,'decarboxulator_get_current_workspace');
 expect(workspace.status).toBe('ok');
 expect(workspace.data.workspace).toMatchObject({available:true,source:'open-page'});

 const listed=await callTool(page,'decarboxulator_list_saved_records',{limit:5});
 expect(listed.status).toBe('ok');

 // Opt out through the Settings dialog; the agent must stop reading records and workspaces at once.
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const toggle=page.getByRole('switch',{name:'Browser agent access',exact:true});
 await expect(toggle).toBeChecked();
 await expect(page.getByRole('dialog')).toBeVisible();
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('Settings dialog overflows the page');
 await toggle.click();
 await expect(toggle).not.toBeChecked();
 expect((await callTool(page,'decarboxulator_list_saved_records')).error.code).toBe('access_disabled');
 expect((await callTool(page,'decarboxulator_get_saved_record',{kind:'calculation',id:'x'})).error.code).toBe('access_disabled');
 expect((await callTool(page,'decarboxulator_get_current_workspace')).error.code).toBe('access_disabled');
 expect((await callTool(page,'decarboxulator_calculate',{calculator:'conversion',inputs:{cannabinoid:'THCa',unit:'g',mass:2}})).status).toBe('ok');
 expect(await page.evaluate(()=>window.DecarboxulatorAgent.status().access)).toBe('disabled');
 await page.getByRole('button',{name:'Close settings',exact:true}).first().click();
 await expect(page.getByRole('dialog')).toHaveCount(0);

 // The opt-out is stored, so it survives a reload.
 await page.reload({waitUntil:'networkidle'});
 expect(await page.evaluate(()=>window.DecarboxulatorAgent.status().access)).toBe('disabled');
 expect((await callTool(page,'decarboxulator_list_saved_records')).error.code).toBe('access_disabled');

 // Turn it back on and confirm records are readable again.
 await page.getByRole('button',{name:'Settings',exact:true}).click();
 const toggleAgain=page.getByRole('switch',{name:'Browser agent access',exact:true});
 await expect(toggleAgain).not.toBeChecked();
 await toggleAgain.click();
 await expect(toggleAgain).toBeChecked();
 await page.getByRole('button',{name:'Close settings',exact:true}).first().click();
 expect(await page.evaluate(()=>window.DecarboxulatorAgent.status().access)).toBe('enabled');
 expect((await callTool(page,'decarboxulator_list_saved_records')).status).toBe('ok');

 if(errors.length)throw Error(errors.join(';'));
 console.log('Chromium agent API PASS');
}finally{await browser.close();}
