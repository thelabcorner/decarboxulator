import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const phasorDir = resolve(process.env.PHASOR_DIR || resolve(root, '../Phasor'));
const sieveDir = resolve(process.env.SIEVE_DIR || resolve(root, '../SIEVE'));
const { compileSvgAnimation } = await import(pathToFileURL(resolve(phasorDir, 'dist/index.js')).href);
const { compile, blueNoise } = await import(pathToFileURL(resolve(sieveDir, 'dist/index.js')).href);
const out = resolve(root, 'docs/readme');
mkdirSync(out, { recursive: true });
const lime = '#aaff00', white = '#f7f7f4', charcoal = '#212121';
const TAU = Math.PI * 2, period = 10000;
const mono = 'ui-monospace,SFMono-Regular,Consolas,monospace';
const sans = 'Inter,Arial,Helvetica,sans-serif';
const f = n => Number(n.toFixed(3));
const wrap = s => s.slice(s.indexOf('>') + 1, s.lastIndexOf('</svg>'));
const svgRoot = (body, w = 540, h = 360) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
const logoSource = readFileSync(resolve(root, 'public/brand/SVG/dcxr-dark.svg'), 'utf8');
const logo = logoSource.match(/<g id="Layer_1-2"[\s\S]*?<\/svg>/)[0].replace(/<\/svg>$/, '')
  .replace(/class="cls-([123])"/g, (_, i) => 'fill="'+[null,'#ffffff',lime,charcoal][Number(i)]+'"')
  .replace(/\s(?:id|data-name)="[^"]*"/g, '');
if ((logo.match(/<path\b/g)||[]).length !== 6) throw Error('Unexpected canonical logo geometry');

// One fixed blue-noise lattice: abstract optical section of a gas-evolving liquid.
// The sampled field is deliberately illustrative, not a physical or kinetic model.
const field = compile({
  width: 480, height: 172,
  source: (x,y,t) => {
    const p = t === 1 ? 0 : t, u = (x-240)/240, v=y/172;
    const surface = .49 + .037*Math.sin(u*5.5+TAU*p) + .019*Math.sin(u*11-TAU*p);
    if(v < surface) return 0;
    const depth = (v-surface)/(1-surface);
    const hot = Math.exp(-((u-.10-.18*Math.sin(TAU*p))**2)*5);
    const eddy = .5+.5*Math.cos(u*10+v*14-TAU*p);
    return Math.min(.88, Math.max(0, .055+.32*depth+.16*hot+.09*eddy+.22*Math.exp(-depth*23)));
  },
  cell: {pitch: 6, fill: .78, shape:'square'},
  dither: {method:'custom', map:blueNoise(16,404)},
  palette:['transparent','#405b16','#77a321',lime],
  motion:{duration:period,fps:10}, requireLoopClosure:true,
  objective:'playback', maxTracks:200, maxBytes:250000
});

// PHASOR compiles all bubble trajectories from explicit animation tracks.
// Birth and release occur at zero opacity, so every loop is continuous.
const tracks = [], objects = [];
const add = (id, keyframes) => tracks.push({target:{svgId:id},keyframes,
  timing:{duration:period,iterations:Infinity}});
const bubbles = [
  [55,5,.07],[104,12,.46],[142,8,.23],[181,19,.73],[210,5,.34],
  [242,26,.03],[276,10,.57],[310,16,.27],[344,6,.86],[390,21,.42],
  [425,10,.13],[456,5,.64],[75,4,.81],[325,4,.51],[228,5,.93],
  [123,6,.62],[364,9,.04],[282,4,.39]
];
for (const [i,[x,r,shift]] of bubbles.entries()) {
  const id='b'+i, phase = t => ((t+shift)%1+1)%1;
  const state = t => {
    const q=phase(t), y=165-160*q, xx=x+(9+r*.28)*Math.sin(q*TAU+i*.87);
    const alpha=Math.min(1,q/.13,(1-q)/.19)*(.48+(i%4)*.14);
    return {transform:'translate('+f(xx)+'px, '+f(y)+'px)',opacity:f(Math.max(0,alpha))};
  };
  const knots = [...new Set([0,1,1-shift,...[.13,.30,.48,.66,.81].map(q=>((q-shift)%1+1)%1)])].sort((a,b)=>a-b);
  // Hide the wrap on both sides, with a nearly zero-width discontinuity in position.
  const seam=1-shift;
  if(seam>0 && seam<1) knots.push(seam-0.00001);
  knots.sort((a,b)=>a-b);
  const keys=knots.map(t=>({offset:t,...state(t===1?0:t)}));
  const initial=state(0), transform=initial.transform.replace(/px/g,'');
  objects.push('<g id="'+id+'" opacity="'+initial.opacity+'" transform="'+transform+'"><circle r="'+r+'" fill="#111710" fill-opacity=".5" stroke="'+lime+'" stroke-width="'+(r>12?1.15:.85)+'"/><circle r="'+f(r*.80)+'" fill="none" stroke="#77922e" stroke-opacity=".42" stroke-width=".65"/><path d="M '+f(-r*.76)+' '+f(-r*.24)+' Q '+f(-r*.60)+' '+f(-r*.74)+' '+f(-r*.14)+' '+f(-r*.82)+'" fill="none" stroke="#f3ffd8" stroke-width="'+(r>12?1.45:.85)+'" stroke-linecap="round"/>'+(r>=19?'<text y="3" text-anchor="middle" fill="#e7f6d0" font-family="'+mono+'" font-size="'+(r>22?10:8)+'">CO₂</text>':'')+'</g>');
  add(id,keys);
}

// Molecular symbol: the generic carboxyl group separates, then resolves into CO₂.
// Fade/reset rather than suggesting a reversible chemical transformation.
const bond = '<g id="bond" opacity="1"><path d="M118 42H151" stroke="'+lime+'" stroke-width="2" stroke-linecap="round"/><circle cx="134.5" cy="42" r="3" fill="'+lime+'"/></g>';
const fragment = '<g id="fragment" transform="translate(0 0)" opacity="1"><rect x="151" y="25" width="65" height="34" rx="7" fill="#1c2612" stroke="#658b22"/><text x="183.5" y="47" text-anchor="middle" fill="'+lime+'" font-size="13" font-family="'+mono+'">COOH</text></g>';
const released = '<g id="neutral" opacity="0"><rect x="268" y="25" width="54" height="34" rx="7" fill="#222722" stroke="#646c5e"/><text x="295" y="47" text-anchor="middle" font-size="13" font-family="'+mono+'" fill="'+white+'">R–H</text><text x="335" y="47" font-size="15" fill="#899780">+</text></g><g id="released" transform="translate(0 0)" opacity="0"><g transform="translate(90 0)"><path d="M272 39h14m0 6h-14m30-6h14m0 6h-14" stroke="#d9f9a2" stroke-width="1.25"/><circle cx="265" cy="42" r="7" fill="#212121" stroke="'+lime+'"/><circle cx="294" cy="42" r="8" fill="'+lime+'"/><circle cx="323" cy="42" r="7" fill="#212121" stroke="'+lime+'"/><text x="294" y="45" text-anchor="middle" font-size="8" font-weight="bold" font-family="'+mono+'" fill="#212121">C</text><text x="265" y="45" text-anchor="middle" font-size="8" font-family="'+mono+'" fill="'+white+'">O</text><text x="323" y="45" text-anchor="middle" font-size="8" font-family="'+mono+'" fill="'+white+'">O</text></g></g>';
const thermal = '<g id="thermal" opacity=".3"><path d="M125 65q-4-4 0-8m9 8q-4-4 0-8m9 8q-4-4 0-8" fill="none" stroke="'+lime+'" stroke-width="1.25" stroke-linecap="round"/></g>';
add('thermal',[{offset:0,opacity:.3},{offset:.15,opacity:1},{offset:.28,opacity:.9},{offset:.46,opacity:.1},{offset:1,opacity:.3}]);
add('neutral',[{offset:0,opacity:0},{offset:.30,opacity:0},{offset:.47,opacity:1},{offset:.77,opacity:1},{offset:.89,opacity:0},{offset:1,opacity:0}]);
add('bond',[{offset:0,opacity:1},{offset:.27,opacity:1},{offset:.40,opacity:0},{offset:.83,opacity:0},{offset:1,opacity:1}]);
add('fragment',[{offset:0,transform:'translate(0px, 0px)',opacity:1},{offset:.28,transform:'translate(0px, 0px)',opacity:1},{offset:.47,transform:'translate(60px, -12px)',opacity:0},{offset:.82,transform:'translate(60px, -12px)',opacity:0},{offset:.83,transform:'translate(0px, 0px)',opacity:0},{offset:1,transform:'translate(0px, 0px)',opacity:1}]);
add('released',[{offset:0,opacity:0,transform:'translate(0px, 12px)'},{offset:.32,opacity:0,transform:'translate(0px, 12px)'},{offset:.48,opacity:1,transform:'translate(0px, 0px)'},{offset:.74,opacity:1,transform:'translate(21px, -4px)'},{offset:.85,opacity:0,transform:'translate(30px, -9px)'},{offset:1,opacity:0,transform:'translate(0px, 12px)'}]);

const moving = svgRoot('<g id="bubble-field">'+objects.join('')+'</g><g id="molecular-field">'+bond+fragment+thermal+released+'</g>');
const animated = compileSvgAnimation({svg:moving,tracks,options:{mode:'exact-only',profile:'svg-image',maxBytes:150000}});
if(animated.report.status!=='exact') throw Error('PHASOR compilation rejected');
function extract(s,id) {
  // XML group extraction by balanced tags; generated markup contains only quoted attributes.
  const start=s.indexOf('id="'+id+'"');
  if(start<0) throw Error('Missing '+id);
  const a=s.lastIndexOf('<g',start), re=/<\/?g\b[^>]*>/g;
  re.lastIndex=a; let depth=0,m;
  while((m=re.exec(s))) {
    if(m[0].startsWith('</')) depth--; else if(!m[0].endsWith('/>')) depth++;
    if(depth===0) return s.slice(a,re.lastIndex);
  }
  throw Error('Unbalanced '+id);
}
const grid = Array.from({length:12},(_,i)=>'<path d="M'+(18+i*44)+' 0V172" stroke="#30382a" stroke-opacity=".52" stroke-width=".6"/>').join('')
  + Array.from({length:5},(_,i)=>'<path d="M0 '+(i*43)+'H480" stroke="#30382a" stroke-opacity=".52" stroke-width=".6"/>').join('');
const lab = (motion) => {
 const source=motion?animated.svg:moving.replace('id="neutral" opacity="0"','id="neutral" opacity="1"').replace('id="released" transform="translate(0 0)" opacity="0"','id="released" transform="translate(0 0)" opacity="1"');
 return '<g font-family="'+mono+'"><rect width="540" height="360" rx="13" fill="#121512" stroke="#343a30"/>'+
 '<text x="18" y="24" fill="#a7b29f" font-size="10" letter-spacing="1.5">DCXR / REACTION VISUALIZATION</text><circle cx="512" cy="19" r="3" fill="'+lime+'"/>'+
 '<g transform="translate(14 33)"><rect width="512" height="84" rx="8" fill="#181c17" stroke="#343d2e"/><text x="12" y="15" fill="#aab6a1" font-size="10" letter-spacing="1">01 / THERMAL CLEAVAGE</text><rect x="69" y="25" width="49" height="34" rx="7" fill="#222722" stroke="#646c5e"/><text x="93.5" y="47" text-anchor="middle" font-size="13" fill="'+white+'">R</text>'+extract(source,'molecular-field')+
 '<path d="M234 42h25m-5-5 5 5-5 5" stroke="#647255" fill="none" stroke-width="1.4"/><text x="498" y="73" text-anchor="end" fill="#899480" font-size="9">R–COOH → R–H + CO₂</text></g>'+
 '<g transform="translate(14 127)"><rect width="512" height="211" rx="8" fill="#111611" stroke="#343d2e"/><g clip-path="url(#chamber)"><g transform="translate(16 18)">'+grid+wrap(motion?field.svg:field.frame(0))+extract(source,'bubble-field')+'</g></g><rect x="1" y="1" width="510" height="19" rx="7" fill="#111611"/><text x="12" y="15" fill="#aab6a1" font-size="10" letter-spacing="1">02 / GAS EVOLUTION</text><rect x="1" y="188" width="510" height="22" rx="6" fill="#111611"/><path d="M12 190H500" stroke="#78924d" stroke-opacity=".38" stroke-dasharray="3 5"/><text x="12" y="203" fill="#a4af9b" font-size="10">ILLUSTRATIVE / NOT TO SCALE</text><text x="500" y="203" text-anchor="end" fill="'+lime+'" font-size="11">CO₂ ↑</text></g></g>';
};
const left = '<g font-family="'+sans+'"><g transform="translate(0 0) scale(.1196)">'+logo+'</g>'+
 '<text x="96" y="27" font-size="12" font-family="'+mono+'" fill="#aab1a5" letter-spacing="2.1">THELABCORNER / SCIENTIFIC SOFTWARE</text>'+
 '<text x="96" y="51" font-size="11" fill="'+lime+'" font-family="'+mono+'" letter-spacing="2">DCXR — V4</text>'+
 '<text x="-2" y="146" font-size="60" font-weight="800" letter-spacing="-3.3" fill="'+white+'">Decarboxulator<tspan font-size="18" baseline-shift="super">™</tspan></text>'+
 '<rect x="0" y="164" width="72" height="3" rx="1.5" fill="'+lime+'"/><rect x="81" y="164" width="21" height="3" rx="1.5" fill="#3d4832"/>'+
 '<text x="0" y="207" font-size="26" font-weight="650" fill="'+white+'">Chemistry, made calculable.</text>'+
 '<text x="0" y="239" font-size="16" fill="#a4aca0">A scientific calculation studio.</text>'+
 '<g transform="translate(0 280)" font-size="11" font-family="'+mono+'"><rect width="129" height="28" rx="6" fill="#1e2913" stroke="#51672d"/><text x="64.5" y="18" text-anchor="middle" fill="'+lime+'">STOICHIOMETRY</text><rect x="138" width="102" height="28" rx="6" fill="#1b201b" stroke="#373f35"/><text x="189" y="18" text-anchor="middle" fill="#bdc5b9">MODELING</text><rect x="249" width="128" height="28" rx="6" fill="#1b201b" stroke="#373f35"/><text x="313" y="18" text-anchor="middle" fill="#bdc5b9">MEASUREMENT</text></g>'+
 '<text x="0" y="347" font-family="'+mono+'" font-size="10" fill="#929b8c" letter-spacing="1.3">DESIGNED &amp; DEVELOPED BY JACKSON CUMMINGS</text></g>';
function compose(motion,mobile){
 const w=mobile?640:1200,h=mobile?760:428;
 const body='<title>Decarboxulator V4 — chemistry, made calculable</title><desc>Original DCXR logo and stylized molecular cleavage with rising carbon dioxide bubbles. An illustrative animation, not a reaction simulation.</desc>'+
 '<defs><clipPath id="chamber"><rect x="1" y="1" width="510" height="208" rx="7"/></clipPath><linearGradient id="back" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#212121"/><stop offset="1" stop-color="#101410"/></linearGradient></defs>'+
 '<rect width="'+w+'" height="'+h+'" rx="15" fill="url(#back)"/><rect x=".5" y=".5" width="'+(w-1)+'" height="'+(h-1)+'" rx="14.5" fill="none" stroke="#3a4535"/>'+
 '<g transform="translate('+ (mobile?'36 29':'44 34') +')">'+left+'</g>'+
 '<g transform="translate('+ (mobile?'36 382':'620 34') +')'+(mobile?' scale(1.05)':'')+'">'+lab(motion)+'</g>';
 return svgRoot(body,w,h);
}
const files={};
for(const [name,motion,mobile] of [['hero',true,false],['hero-still',false,false],['hero-mobile',true,true],['hero-mobile-still',false,true]]) {
 const svg=compose(motion,mobile);
 if(Buffer.byteLength(svg)>600000) throw Error(name+' exceeds asset budget');
 writeFileSync(resolve(out,name+'.svg'),svg); files[name]=Buffer.byteLength(svg);
}
const rev=dir=>execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
writeFileSync(resolve(out,'provenance.json'),JSON.stringify({design:'Illustrative gas evolution; not a physical or kinetic model',logo:'public/brand/SVG/dcxr-dark.svg',phasorCommit:rev(phasorDir),sieveCommit:rev(sieveDir),phasor: animated.report,sieve:field.report,files},null,2)+'\n');
console.log(JSON.stringify({files,phasorEffects:animated.report.effects.length,sieveTracks:field.report.tracks,seam:field.report.loopSeamCells}));
