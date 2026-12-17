// Geometry-only finishes; surface parts do not alter doors, stairs or walking.
import { INDOOR_STYLES } from './indoorCatalog.js';
export function drawIndoorFinish(k, style, axis, at, from, to, y) {
 const s=INDOOR_STYLES[style];if(!s)return;
 k.tags?.add(`interior:${style}`);
 const box=(u,h,w,hh,depth=.03)=>k.box(axis==='z'?[at,y+h,u]:[u,y+h,at],axis==='z'?[depth,hh,w]:[w,hh,depth],s.trim);
 // Upper wall only: never draw across a doorway's headroom.
 const h=2.8, size=Math.min(.24,s.width*.22);
 for(let u=from+s.gap/2;u<to;u+=s.gap) {
  const w=Math.min(s.width,to-u-.03);
  if(w<=0)continue;
  switch(s.motif) {
   case 'panels': box(u,h,w,.28);box(u,h+.18,w+.08,.04);break;
   case 'ribs': box(u,h,.07,.48,.12);box(u,h+.2,w,.06);break;
   case 'frames': box(u-w/2,h,.035,.5);box(u+w/2,h,.035,.5);box(u,h+.25,w,.035);break;
   case 'tiles': box(u,h,w,.2);box(u,h+.23,w,.2);break;
   case 'battens': box(u,h,.045,.5,.06);break;
   case 'drapes': box(u,h,w,.5,.08);box(u,h-.25,w*.7,.07,.1);break;
   case 'acoustic': box(u,h,w,.4,.07);box(u,h,w*.5,.18,.09);break;
   case 'rails': box(u,h,w,.055,.05);box(u,h+.18,w,.055,.05);break;
   case 'bars': box(u,h,.04,.55,.08);box(u,h+.2,w,.06,.06);break;
   case 'portholes': k.at(axis==='z'?at:u,y+h,axis==='z'?u:at,axis==='z'?Math.PI/2:0,kk=>{kk.cyl([0,0,0],[w,.05,w],s.trim,{rx:Math.PI/2,seg:12});kk.cyl([0,0,.03],[w*.7,.04,w*.7],'#a6cbd5',{rx:Math.PI/2,seg:12});});break;
   case 'flutes': for(const d of [-.15,0,.15])box(u+d,h,.035,.5,.07);break;
   case 'zigzag': box(u-w/3,h-.1,size,.2);box(u,h,size,.2);box(u+w/3,h+.1,size,.2);break;
   case 'stripes': box(u,h,w,.1);box(u,h+.22,w,.1);box(u,h-.22,w,.1);break;
   case 'lattice': box(u,h,.04,.5);box(u-w/3,h,.04,.5);box(u,h,w,.04);box(u,h+.18,w,.04);break;
   case 'broken': box(u-w/3,h,w/3,.2);box(u+w/3,h+.17,w/3,.32);break;
   case 'hex': box(u,h,w,.07);box(u-w/2,h+.1,.07,.2);box(u+w/2,h+.1,.07,.2);box(u,h+.2,w,.07);break;
   case 'glyphs': box(u,h,.05,.45);box(u,h+.15,w,.05);box(u+w/3,h-.12,.05,.2);break;
   case 'blocks': box(u,h,w,.45,.08);box(u,h,w*.8,.3,.1);break;
   case 'arches': box(u-w/2,h-.05,.06,.35);box(u+w/2,h-.05,.06,.35);box(u,h+.2,w*.6,.06);break;
   case 'braces': for(const d of [-1,1])box(u+d*.2,h+d*.13,.09,.24,.08);break;
   case 'cable': for(const d of [-.1,0,.1])box(u,h+d,w,.035,.06);break;
   case 'pegboard': for(const d of [-.12,.12])box(u+d,h,.07,.07,.06);break;
   case 'stars': box(u,h,.05,.4);box(u,h,w,.05);break;
   case 'glazing': box(u,h,w,.4,.015);box(u,h,.035,.5,.04);break;
   default: throw Error(`Unknown indoor finish ${s.motif}`);
  }
 }
}

// Different roof-edge/entrance profiles, described by hand in metres. Decorations
// stand on the outside face of the existing wall; the roof deck stays clear.
const profiles={
 canopy:[[0,.15,3.7,.12,.7]],wing:[[-1,.18,1.8,.12,.6],[1,.45,1.8,.12,.6]],
 clerestory:[[0,.25,3.6,.4,.25],[0,.55,3.8,.08,.4]],vault:[[-1.1,.2,.3,.4,.3],[0,.45,1.8,.15,.3],[1.1,.2,.3,.4,.3]],
 barrel:[[0,.25,3.6,.3,.4],[-1.5,.1,.3,.3,.5],[1.5,.1,.3,.3,.5]],pediment:[[0,.18,3.8,.15,.4],[0,.5,2.6,.15,.4],[0,.8,1.2,.15,.4]],
 marquee:[[0,.25,3.8,.5,.7],[0,.55,3.6,.06,.75]],sawtooth:[[-1,.2,1.8,.3,.4],[1,.5,1.8,.3,.4]],
 battlement:[[-1.4,.35,.55,.7,.4],[0,.35,.55,.7,.4],[1.4,.35,.55,.7,.4]],funnel:[[0,.6,.9,1.2,.9],[0,1.2,1.2,.15,1.1]],
 cross:[[0,.55,.25,1.1,.15],[0,.65,1,.2,.15]],columns:[[-1.4,.4,.35,.8,.5],[1.4,.4,.35,.8,.5],[0,.8,3.6,.18,.55]],
 entablature:[[0,.1,3.9,.1,.5],[0,.35,3.5,.25,.35],[0,.6,3.9,.1,.5]],neon:[[-1.5,.35,.12,.7,.3],[0,.65,3.1,.12,.3],[1.5,.35,.12,.7,.3]],
 lanterns:[[-1.2,.4,.5,.65,.5],[0,.4,.5,.65,.5],[1.2,.4,.5,.65,.5]],hip:[[0,.15,3.9,.15,.8],[0,.35,2.8,.15,.6],[0,.55,1.3,.15,.3]],
 ridge:[[0,.15,3.9,.2,.5],[0,.4,2.4,.2,.4],[0,.7,1,.2,.3],[0,.9,3.5,.08,.2]],gables:[[-1.4,.2,.5,.4,.5],[-.7,.5,.5,1,.5],[0,.8,.5,1.6,.5],[.7,.5,.5,1,.5],[1.4,.2,.5,.4,.5]],
 antennae:[[-1,.7,.08,1.4,.08],[.5,1,.08,2,.08],[.5,1.5,.8,.08,.08]],periscope:[[0,.7,.25,1.4,.25],[.3,1.35,.7,.2,.25]],
 pyramid:[[0,.15,3.8,.3,.5],[0,.45,2.8,.3,.5],[0,.75,1.8,.3,.5],[0,1.05,.8,.3,.5]],buttress:[[-1.5,.4,.5,.8,.8],[1.5,.4,.5,.8,.8],[0,.1,2,.2,.4]],
 spires:[[-1.3,.9,.35,1.8,.35],[1.3,.9,.35,1.8,.35],[0,.3,1,.6,.4]],vents:[[-1,.3,.8,.6,.8],[1,.3,.8,.6,.8],[0,.15,1,.2,.5]],
 coolingtowers:[[-.9,.6,.75,1.2,.75],[.9,.6,.75,1.2,.75],[0,.1,3,.15,1]],paw:[[0,.3,.7,.6,.2],[-.7,.75,.3,.3,.2],[0,.95,.3,.3,.2],[.7,.75,.3,.3,.2]],
 watchtower:[[0,.7,1,1.4,1],[0,1.45,1.4,.15,1.2]],beacon:[[0,.15,2.8,.3,.4],[0,.5,.4,.4,.4]],
 awning:[[0,.1,3.9,.12,1.1],[-1.5,.25,.2,.3,1.1],[0,.25,.2,.3,1.1],[1.5,.25,.2,.3,1.1]],loading:[[0,.35,3.8,.7,.3],[-1.6,.3,.15,.6,.6],[1.6,.3,.15,.6,.6]],
 lyre:[[-.6,.55,.12,1.1,.12],[.6,.55,.12,1.1,.12],[0,.2,1.2,.12,.12],[0,.9,1.2,.12,.12]],northlight:[[-.9,.35,1.6,.6,.5],[.9,.55,1.6,1,.5]],
 dome:[[0,.15,3,.3,.9],[0,.45,2.4,.3,.8],[0,.75,1.6,.3,.6],[0,.95,.7,.1,.4]],glazed:[[-1.4,.35,.08,.7,.8],[0,.35,.08,.7,.8],[1.4,.35,.08,.7,.8],[0,.75,3.6,.08,.8]],
 mast:[[0,1,.1,2,.1],[0,1.5,1.6,.08,.08],[0,1.9,.8,.08,.08]],letterbox:[[0,.45,1.5,.9,.5],[0,.5,1.1,.12,.55]],
 chimneys:[[-1.2,.8,.45,1.6,.45],[0,.6,.45,1.2,.45],[1.2,.8,.45,1.6,.45]],porch:[[0,.25,2.8,.15,1],[-1.2,.1,.12,.2,1],[1.2,.1,.12,.2,1]],
 tooth:[[0,.6,1.1,1.2,.3],[-.35,.1,.3,.3,.3],[.35,.1,.3,.3,.3]],terrace:[[0,.1,3.8,.12,1],[-1.6,.5,.08,.8,.08],[0,.5,.08,.8,.08],[1.6,.5,.08,.8,.08],[0,.9,3.3,.08,.08]],
 shell:[[-1.4,.2,.55,.4,.5],[-.7,.4,.55,.8,.5],[0,.6,.55,1.2,.5],[.7,.4,.55,.8,.5],[1.4,.2,.55,.4,.5]],irimi:[[0,.1,3.8,.15,.6],[0,.4,2.8,.15,.4],[0,.7,1.8,.15,.3]],
 karahafu:[[-1.5,.2,.7,.15,.6],[1.5,.2,.7,.15,.6],[-.8,.45,.8,.15,.6],[.8,.45,.8,.15,.6],[0,.6,.8,.15,.6]],oculus:[[0,.15,3,.3,.4],[-.8,.55,.3,.8,.3],[.8,.55,.3,.8,.3],[0,.95,1.3,.15,.4]],
 stepped:[[-1.2,.15,1,.3,.6],[0,.35,1,.7,.6],[1.2,.55,1,1.1,.6]],dish:[[0,.5,.12,1,.12],[0,1,1.6,.12,.8],[0,1.2,.2,.3,.2]],
 solar:[[-1,.3,1.7,.1,1],[1,.5,1.7,.1,1],[0,.15,.15,.3,.2]],conning:[[0,.5,1.5,1,1],[-.4,1.3,.1,.6,.1],[.4,1.5,.1,1,.1]],
 gatehouse:[[-1.3,.6,.7,1.2,.7],[1.3,.6,.7,1.2,.7],[0,.9,2,.2,.5]],flagpoles:[[-1.3,1,.07,2,.07],[-.9,1.6,.7,.4,.04],[1.3,1,.07,2,.07],[.9,1.6,.7,.4,.04]],
 clock:[[0,.6,1.3,1.2,.35],[0,.6,.8,.8,.4],[0,.7,.08,.4,.45],[.2,.6,.4,.08,.45]],colonnade:[[-1.5,.6,.18,1.2,.3],[-.5,.6,.18,1.2,.3],[.5,.6,.18,1.2,.3],[1.5,.6,.18,1.2,.3],[0,1.25,3.7,.15,.4]],
 dormer:[[-1,.3,1.3,.6,.4],[1,.3,1.3,.6,.4],[-1,.65,1.6,.1,.6],[1,.65,1.6,.1,.6]],veranda:[[0,.15,3.9,.1,1],[-1.7,.6,.1,.9,.1],[1.7,.6,.1,.9,.1],[0,1.1,3.8,.12,.8]],
 alpine:[[0,.2,3.9,.15,1],[0,.45,2.9,.15,.8],[0,.7,1.9,.15,.6],[0,.95,.9,.15,.4],[0,1.1,.2,.15,.2]],headframe:[[-.7,.9,.15,1.8,.2],[.7,.9,.15,1.8,.2],[0,1.7,1.8,.2,.3],[0,.8,1.5,.1,.2]],
 kiln:[[0,.2,2.5,.4,.9],[0,.6,1.8,.4,.8],[0,1,1,.4,.6],[0,1.4,.45,.4,.45]],
};
export function drawBuildingProfile(k,profile,mx,mz,dc,dr,y,H,roofDeck=false) {
 const parts=profiles[profile];if(!parts)return;
 // Keep decorations above the door lintel, away from every traversable floor.
 const top=roofDeck?y+H-.8:y+H;
 for(const [u,h,w,hh,d] of parts) {
  if(roofDeck&&h+hh/2>.7)continue;
  const x=mx+dc*(.28+d/2)+(dc?0:u),z=mz+dr*(.28+d/2)+(dr?0:u);
  k.box([x,top+h,z],dc?[d,hh,w]:[w,hh,d],'#61717a');
 }
 k.tags?.add(`building-profile:${profile}`);
}
export const BUILDING_PROFILES=profiles;
