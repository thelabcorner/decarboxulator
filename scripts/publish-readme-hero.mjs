import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const dir=join(root,'docs/readme');
const manifestPath=join(dir,'assets.json');
const names=['hero','hero-mobile','hero-still','hero-mobile-still'];
const previous=existsSync(manifestPath)?JSON.parse(readFileSync(manifestPath,'utf8')):{};
const manifest={};
const readmePath=join(root,'README.md');
let readme=readFileSync(readmePath,'utf8');
for(const name of names){
 const original=name+'.svg',old=previous[name]||original;
 if(old!==original&&(!old.startsWith(name+'-')||!/[a-f0-9]{16}\.svg$/.test(old)||old.length!==name.length+21))throw Error('Invalid manifest entry '+name);
 const input=existsSync(join(dir,original))?original:old;
 const bytes=readFileSync(join(dir,input));
 const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16);
 const filename=name+'-'+hash+'.svg';
 if(input!==filename){
  if(existsSync(join(dir,filename))){
   if(!readFileSync(join(dir,filename)).equals(bytes))throw Error('Hash collision: '+filename);
   unlinkSync(join(dir,input));
  }else renameSync(join(dir,input),join(dir,filename));
 }
 const prior='docs/readme/'+old,next='docs/readme/'+filename;
 if(!readme.includes(prior)&&!readme.includes(next))throw Error('Missing README reference '+prior);
 readme=readme.replaceAll(prior,next);
 manifest[name]=filename;
}
writeFileSync(readmePath,readme);
writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
for(const name of names){
 const old=previous[name];
 if(old&&old!==manifest[name]&&existsSync(join(dir,old)))unlinkSync(join(dir,old));
}
console.log(manifest);
