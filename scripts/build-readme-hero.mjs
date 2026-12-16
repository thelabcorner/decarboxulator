import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const phasorDir = resolve(process.env.PHASOR_DIR || resolve(root, '../Phasor'));
const sieveDir = resolve(process.env.SIEVE_DIR || resolve(root, '../SIEVE'));
const { compileSvgAnimation } = await import(pathToFileURL(resolve(phasorDir, 'dist/index.js')).href);
const { compile } = await import(pathToFileURL(resolve(sieveDir, 'dist/index.js')).href);
const out = resolve(root, 'docs/readme');
mkdirSync(out, { recursive: true });
const lime = '#aaff00', white = '#f7f7f4', panel='#161618';
const sans = 'Inter,Arial,Helvetica,sans-serif';
const TAU=Math.PI*2, duration=5000;
const wrap=s=>s.slice(s.indexOf('>')+1,s.lastIndexOf('</svg>'));
const svgRoot=(body,w,h)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
const logoSource=readFileSync(resolve(root,'public/brand/SVG/dcxr-dark.svg'),'utf8');
const logo=logoSource.match(/<g id="Layer_1-2"[\s\S]*?<\/svg>/)[0].replace(/<\/svg>$/,'')
 .replace(/class="cls-([123])"/g,(_,i)=>'fill="'+[null,'#ffffff',lime,'#212121'][Number(i)]+'"')
 .replace(/\s(?:id|data-name)="[^"]*"/g,'');
if((logo.match(/<path\b/g)||[]).length!==6)throw Error('Unexpected canonical logo geometry');

// The ScienceCaustics footer's three domain-warped waves and ridge profile,
// adapted to a periodic phase domain. Bayer rank map matches the live CTA.
// The phase endpoint is explicitly identical to the first sample.
const field=compile({
 width:720,height:432,
 source:(x,y,t)=>{
  const p=TAU*(t===1?0:t),px=(x-360)/300,py=y/300;
  const drift=.74*Math.sin(p),cross=.48*Math.cos(p);
  const w1=Math.sin(py*6.7+drift),w2=Math.cos(py*4.1-cross);
  const u=px+.19*w1+.12*Math.sin(px*4.3+py*3.7-drift);
  const v=py+.16*Math.sin(px*5.1-cross)+.09*w2;
  const a=Math.sin(u*9.8+v*5.2+drift),b=Math.sin(u*5.6-v*11.2-cross);
  const c=Math.sin(u*7.3+v*8.8+Math.sin(v*3.5+cross)*1.6);
  const ridge=Math.abs(a+b*.76+c*.38);
  const glow=Math.exp(-ridge*ridge*7.2);
  const envelope=.70+.30*Math.cos((px-.38)*2.4+py*.9);
  return Math.max(0,Math.min(.999,(glow*.83+.11*(a*.5+.5))*envelope));
 },
 cell:{pitch:8,fill:1,shape:'square'},
 dither:{method:'bayer',size:4},
 palette:['transparent','#202916','#4f6e24','#c1ec73',lime],
 motion:{duration,fps:8},requireLoopClosure:true,
 objective:'balanced',maxTracks:220,maxBytes:550000
});

// Accent motion compiled independently with PHASOR, not hand-authored SMIL.
// A restrained breathing mark and moving highlight echo the active CTA.
const accent='<g id="accent-field"><circle id="status-pulse" cx="85" cy="25.5" r="3" fill="'+lime+'" opacity=".72"/><rect x="0" y="24" width="72" height="3" rx="1.5" fill="#40522c"/><rect id="accent-trace" transform="translate(0 0)" x="0" y="24" width="20" height="3" rx="1.5" fill="'+lime+'" opacity=".9"/></g>';
const tracks=[
 {target:{svgId:'status-pulse'},keyframes:[{offset:0,opacity:.72},{offset:.25,opacity:1},{offset:.5,opacity:.45},{offset:.75,opacity:1},{offset:1,opacity:.72}],timing:{duration,iterations:Infinity}},
 {target:{svgId:'accent-trace'},keyframes:[{offset:0,transform:'translate(0px, 0px)',opacity:.9},{offset:.3,transform:'translate(52px, 0px)',opacity:.9},{offset:.45,transform:'translate(52px, 0px)',opacity:0},{offset:.55,transform:'translate(0px, 0px)',opacity:0},{offset:.75,transform:'translate(0px, 0px)',opacity:.9},{offset:1,transform:'translate(0px, 0px)',opacity:.9}],timing:{duration,iterations:Infinity}}
];
const animated=compileSvgAnimation({svg:svgRoot(accent,92,36),tracks,options:{mode:'exact-only',profile:'svg-image',maxBytes:30000}});
if(animated.report.status!=='exact')throw Error('PHASOR compilation rejected');
const badge=(x,w,label,selected=false)=>'<g transform="translate('+x+' 0)"><rect width="'+w+'" height="29" rx="5" fill="'+(selected?'#202916':'#202023')+'" stroke="'+(selected?'#526b2c':'#343438')+'"/><text x="'+w/2+'" y="19" text-anchor="middle" fill="'+(selected?'#c1ec73':'#b2b2b8')+'" font-size="12" font-weight="600">'+label+'</text></g>';
// Segmented metadata badges: a single outline, two independently styled labels.
const splitBadge=(x,y,leftWidth,rightWidth,left,right,accent=false)=>{
 const w=leftWidth+rightWidth,h=18,r=4;
 return '<g transform="translate('+x+' '+y+')" class="split-metadata-badge">'+
 '<rect width="'+w+'" height="'+h+'" rx="'+r+'" fill="#242427"/>'+
 '<path d="M'+leftWidth+' 0 H'+(w-r)+' Q'+w+' 0 '+w+' '+r+' V'+(h-r)+' Q'+w+' '+h+' '+(w-r)+' '+h+' H'+leftWidth+'Z" fill="'+(accent?'#263619':'#1b1b1e')+'"/>'+
 '<rect x=".5" y=".5" width="'+(w-1)+'" height="'+(h-1)+'" rx="3.5" fill="none" stroke="'+(accent?'#43582b':'#36363b')+'"/>'+
 '<path d="M'+leftWidth+' 1V'+(h-1)+'" stroke="'+(accent?'#43582b':'#36363b')+'"/>'+
 '<text x="'+leftWidth/2+'" y="12.5" text-anchor="middle" font-size="10.5" font-weight="600" fill="#d4d4d8">'+left+'</text>'+
 '<text x="'+(leftWidth+rightWidth/2)+'" y="12.5" text-anchor="middle" font-size="10.5" font-weight="600" fill="'+(accent?'#aaff00':'#a1a1aa')+'">'+right+'</text></g>';
};
const icon= '<g transform="scale(.1196)">'+logo+'</g>';
function compose(motion,mobile){
 const w=mobile?640:1200,h=mobile?760:428;
 const x=mobile?34:44, y=mobile?33:37;
 const fieldX=mobile?-40:480,fieldY=mobile?328:0;
 const fieldTransform='translate('+fieldX+' '+fieldY+')';
 const mask=mobile?'<linearGradient id="veil" x1="0" y1="0" x2="0" y2="1"><stop stop-color="black"/><stop offset=".14" stop-color="black"/><stop offset=".46" stop-color="white"/><stop offset="1" stop-color="white"/></linearGradient>':'<linearGradient id="veil" x1="0" y1="0" x2="1" y2="0"><stop stop-color="black"/><stop offset=".17" stop-color="black"/><stop offset=".58" stop-color="white"/><stop offset="1" stop-color="white"/></linearGradient>';
 const art='<g clip-path="url(#frame)"><g transform="'+fieldTransform+'"><g mask="url(#art-mask)">'+wrap(motion?field.svg:field.frame(0))+'</g></g></g>';
 const content='<g transform="translate('+x+' '+y+')" font-family="'+sans+'">'+icon+
 splitBadge(94,15,140,48,'Cannabis Decarboxylation','Toolkit')+
 splitBadge(94,38,42,28,'DCXR','V4',true)+
 '<text class="wordmark" x="-2" y="141" font-size="60" font-weight="750" letter-spacing="-3" fill="'+white+'">Decarboxulator<tspan class="wordmark-trademark" font-size="12" font-weight="700" letter-spacing="0" dx="3" dy="-33">TM</tspan></text>'+
 '<g transform="translate(0 152)">'+wrap(motion?animated.svg:svgRoot(accent,92,36))+'</g>'+
 '<text x="0" y="217" font-size="27" font-weight="650" letter-spacing="-.5" fill="'+white+'">Chemistry, made calculable.</text>'+
 '<text x="0" y="247" font-size="16" fill="#a1a1aa">A scientific calculation studio.</text>'+
 '<g transform="translate(0 279)">'+badge(0,132,'Stoichiometry',true)+badge(140,104,'Modeling')+badge(252,130,'Measurement')+'</g>'+
 '<text x="0" y="347" font-size="11" letter-spacing=".25" fill="#a1a1aa">Designed &amp; developed by Jackson Cummings</text></g>';
 return svgRoot('<title>Decarboxulator V4 — chemistry, made calculable</title><desc>Original DCXR logo and a domain-warped, pixel-dithered caustic field inspired by the research paper call to action. Decorative motion, not a physical simulation.</desc>'+
 '<defs><clipPath id="frame"><rect x="1" y="1" width="'+(w-2)+'" height="'+(h-2)+'" rx="12"/></clipPath>'+mask+'<mask id="art-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="720" height="432"><rect width="720" height="432" fill="url(#veil)"/></mask></defs>'+
 '<rect width="'+w+'" height="'+h+'" rx="13" fill="'+panel+'"/>'+art+content+
 '<rect x=".5" y=".5" width="'+(w-1)+'" height="'+(h-1)+'" rx="12.5" fill="none" stroke="#3b3b3f"/>',w,h);
}
const files={};
for(const [name,motion,mobile] of [['hero',true,false],['hero-still',false,false],['hero-mobile',true,true],['hero-mobile-still',false,true]]){
 const svg=compose(motion,mobile);
 if(Buffer.byteLength(svg)>600000)throw Error(name+' exceeds asset budget');
 writeFileSync(resolve(out,name+'.svg'),svg);files[name]=Buffer.byteLength(svg);
}
const rev=dir=>execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
writeFileSync(resolve(out,'provenance.json'),JSON.stringify({design:'ScienceCaustics research CTA-inspired periodic domain-warped field; decorative, not a physical simulation',reference:'src/components/ScienceCaustics.tsx',logo:'public/brand/SVG/dcxr-dark.svg',phasorCommit:rev(phasorDir),sieveCommit:rev(sieveDir),phasor:animated.report,sieve:field.report,files},null,2)+'\n');
console.log(JSON.stringify({files,phasorEffects:animated.report.effects.length,sieveTracks:field.report.tracks,seam:field.report.loopSeamCells}));

await import('./publish-readme-hero.mjs');
