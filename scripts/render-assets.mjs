import satori from 'satori';
import { createHash } from 'node:crypto';
import { getOgPages } from './og-registry.mjs';
import { createElement as h } from 'react';
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { generateBrandIcons } from './generate-brand-icons.mjs';

const root = new URL('../', import.meta.url);
const pages = getOgPages();
const assets = JSON.parse(readFileSync(new URL('docs/readme/assets.json', root), 'utf8'));
const hero = readFileSync(new URL('docs/readme/' + assets.hero, root), 'utf8');
const defs = hero.match(/<defs>[\s\S]*?<\/defs>/)?.[0];
const field = hero.match(/<g clip-path="url\(#frame\)">[\s\S]*?(?=<g transform="translate\(44 37\)" font-family=)/)?.[0];
if (!defs || !field) throw new Error('README artwork structure changed; update OG frame extraction');
// Evaluate the actual discrete visibility timeline, including hidden->visible
// groups, so each static social PNG depicts one authentic animation instant.
const groupPattern = /<g visibility="(visible|hidden)"><animate attributeName="visibility"[^>]*keyTimes="([^"]+)" values="([^"]+)"[^>]*\/>((?:<path[^>]*\/>)+)<\/g>/g;
const timelineGroups = [...field.matchAll(groupPattern)].map(([,initial,keyTimes,values,paths])=>({
 initial,times:keyTimes.split(';').map(Number),values:values.split(';'),paths
}));
if(timelineGroups.length<pages.length)throw new Error('Insufficient authored SIEVE timeline groups: '+timelineGroups.length+'/'+pages.length);
const frameTimes=pages.map((_,i)=>(i+.5)/pages.length);
const visibilityAt=(group,t)=>{
 let state=group.initial;
 for(let i=0;i<group.times.length;i++){if(t<group.times[i])break;state=group.values[i];}
 return state;
};
const frameSignatures=frameTimes.map(t=>timelineGroups.map(g=>visibilityAt(g,t)==='visible'?'1':'0').join(''));
if(new Set(frameSignatures).size!==pages.length)throw new Error('Animation samples are not distinct; retune frame times');
const rasterFrameHashes=new Set();
function backgroundAt(time){
 let groupIndex=0;
 const sampled=field.replace(groupPattern,()=>{
  const group=timelineGroups[groupIndex++];
  return visibilityAt(group,time)==='visible'?group.paths:'';
 });
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">'+defs+'<rect width="1200" height="630" fill="#161618"/><g transform="scale(1 1.472)">'+sampled+'</g></svg>';
 const png=new Resvg(svg).render().asPng();
 const hash=createHash('sha256').update(png).digest('hex');
 if(rasterFrameHashes.has(hash))throw new Error('Two OG animation samples rasterized to the same image at t='+time);
 rasterFrameHashes.add(hash);
 return 'data:image/png;base64,'+png.toString('base64');
}
const logo='data:image/svg+xml;base64,'+readFileSync(new URL('public/brand/SVG/dcxr-dark.svg',root)).toString('base64');
const fonts=[
 {name:'Inter',data:readFileSync(new URL('scripts/fonts/Inter-Regular.ttf',root)),weight:400,style:'normal'},
 {name:'Inter',data:readFileSync(new URL('scripts/fonts/Inter-Bold.ttf',root)),weight:700,style:'normal'},
];
const div=(style,...children)=>h('div',{style:{display:'flex',...style}},...children);
const text=(value,style={})=>div({fontFamily:'Inter',...style},value);
const badge=(label,accent=false)=>div({padding:'8px 14px',borderRadius:6,alignItems:'center',backgroundColor:accent?'#263619':'#202023',border:'1px solid '+(accent?'#526b2c':'#3b3b3f')},text(label,{fontSize:16,fontWeight:700,color:accent?'#c1ec73':'#c4c4c9'}));
function card(page,frameIndex){
 const home=page.path==='/';
 const heading=home?'Decarboxulator':page.title.join(' ');
 const size=heading.length>39?43:heading.length>28?50:heading.length>20?57:67;
 const category=home?'Toolkit':page.path.startsWith('/tools/')?'Calculator':page.path.startsWith('/learn/')?'Article':'Toolkit';
 return div({width:1200,height:630,position:'relative',backgroundColor:'#161618',color:'#f7f7f4',fontFamily:'Inter',overflow:'hidden'},
  h('img',{src:backgroundAt(frameTimes[frameIndex]),width:1200,height:630,style:{position:'absolute',left:0,top:0}}),
  div({position:'absolute',left:66,top:68,width:700,height:492,flexDirection:'column'},
   div({alignItems:'center',gap:20},h('img',{src:logo,width:76,height:76,style:{width:76,height:76}}),
    div({flexDirection:'column',gap:8},text('Decarboxulator',{fontSize:23,fontWeight:700,letterSpacing:'-.5px'}),text('Cannabis decarboxylation',{fontSize:15,color:'#a1a1aa'}))),
   div({flex:1}),text(heading,{fontSize:size,fontWeight:700,lineHeight:1.12,letterSpacing:'-2px',maxWidth:675}),
   div({width:72,height:4,backgroundColor:'#aaff00',marginTop:24,marginBottom:25}),
   ...(home?[text('Chemistry, made calculable.',{fontSize:25,color:'#d4d4d8'})]:[]),
   div({height:home?26:0}),div({gap:10},badge(category,true),badge(home?'DCXR V4':'DCXR')),div({height:24})));
}
mkdirSync(new URL('public/og/',root),{recursive:true});
for(const [index,page] of pages.entries()){
 const svg=await satori(card(page,index),{width:1200,height:630,embedFont:true,fonts});
 const path=page.path==='/'?'og-image.png':'og/'+page.path.split('/').filter(Boolean).join('-')+'.png';
 writeFileSync(new URL('public/'+path,root),new Resvg(svg).render().asPng());
 console.log('OG',path,'frame',index+1+'/'+pages.length,'t='+frameTimes[index].toFixed(4));
}
if(rasterFrameHashes.size!==pages.length)throw new Error('Not all OG cards have unique animation raster frames');
generateBrandIcons();
console.log('Generated '+pages.length+' distinct-frame social cards from '+timelineGroups.length+' SIEVE timeline groups.');
