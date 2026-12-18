import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
import * as three from 'three';
import {createFallSequence,createWaterViewState,fallNotice} from '../src/core/water.js';

// Execute the component's real effect, frame callback and cleanup without a
// WebGL context. JSX leaves are inert; no DOM/effect implementation is copied.
const source=fs.readFileSync(new URL('../src/components/WaterExperience.jsx',import.meta.url),'utf8');
const {code}=transformSync(source,{loader:'jsx',format:'cjs',jsx:'automatic'});
function documentFixture(){
 const doc={defaultView:{getComputedStyle:el=>({position:el.style.position||el.cssPosition||'static'})}};
 doc.createElement=tag=>({tagName:tag,ownerDocument:doc,parentElement:null,children:[],style:{position:'',priorities:{},setProperty(name,value,priority=''){this[name]=value;this.priorities[name]=priority;},getPropertyPriority(name){return this.priorities[name]||'';}},attributes:{},textContent:'',
  setAttribute(name,value){this.attributes[name]=value;},
  appendChild(child){child.remove();this.children.push(child);child.parentElement=this;return child;},
  remove(){if(this.parentElement){const list=this.parentElement.children;list.splice(list.indexOf(this),1);this.parentElement=null;}}
 });
 doc.body=doc.createElement('body');return doc;
}
function mount({position='',cssPosition='static',width='1108px',height='828px',detached=false}={}){
 const doc=documentFixture(),foreign=documentFixture(),host=doc.createElement('div'),canvas=doc.createElement('canvas');
 Object.assign(host.style,{position,width,height,background:'#123456'});host.cssPosition=cssPosition;
 const sidebar=doc.createElement('aside'),toolbar=doc.createElement('header');
 toolbar.style.zIndex='32';doc.body.appendChild(sidebar);doc.body.appendChild(toolbar);doc.body.appendChild(host);
 if(!detached)host.appendChild(canvas);
 const scene={fog:{original:true}},gl={domElement:canvas},effects=[],memos=[],refs=[];
 const audio={disposed:0,submerged:[],dispose(){this.disposed++;},setSubmerged(value){this.submerged.push(value);}};
 const sequence=createFallSequence(),waterView=createWaterViewState();let frame;
 const module={exports:{}};
 const imports={
  react:{useEffect:fn=>effects.push(fn),useMemo:fn=>{const value=fn();memos.push(value);return value;},useRef:value=>{const ref={current:value};refs.push(ref);return ref;}},
  '@react-three/fiber':{useThree:()=>({scene,gl}),useFrame:fn=>{frame=fn;}},
  'react/jsx-runtime':{jsx:()=>null,jsxs:()=>null,Fragment:Symbol('fragment')},
  three,'../core/water.js':{fallNotice},
 };
 vm.runInNewContext(code,{module,exports:module.exports,document:foreign,require:name=>{assert.ok(imports[name],name);return imports[name];}});
 module.exports.default({sequence,waterView,audio});
 const geometry=memos.find(x=>x instanceof three.BufferGeometry);let disposed=false;
 geometry.addEventListener('dispose',()=>{disposed=true;});
 const cleanup=effects[0]();
 return {doc,foreign,host,canvas,sidebar,toolbar,scene,audio,sequence,waterView,refs,
  frame:()=>frame({scene},1/60),cleanup,geometryDisposed:()=>disposed};
}

test('water effects belong only to the renderer canvas wrapper at editor, exe and mobile sizes',()=>{
 for(const profile of [
  {width:'1108px',height:'828px'},
  {width:'1280px',height:'720px',position:'relative'},
  {width:'360px',height:'520px'},
 ]){
  const s=mount(profile),el=s.host.children[1],notice=el.children[0];
  assert.equal(s.host.children[0],s.canvas);assert.equal(el.parentElement,s.host);
  assert.equal(s.doc.body.children.length,3);assert.equal(s.foreign.body.children.length,0);
  assert.equal(s.sidebar.children.length,0);assert.equal(s.toolbar.children.length,0);
  assert.equal(s.host.style.position,'relative');
  assert.equal(el.style.position,'absolute');assert.equal(el.style.inset,'0');
  assert.equal(el.style.overflow,'hidden');assert.equal(el.style.pointerEvents,'none');
  assert.ok(Number(el.style.zIndex)<Number(s.toolbar.style.zIndex),'play controls stay above the effect');
  assert.equal(notice.style.position,'absolute');assert.equal(notice.style.top,'30%');
  assert.equal(notice.attributes.role,'status');assert.equal(notice.attributes['aria-live'],'polite');
  // Resizing has no cached window/pixel dimensions to update or leak outside.
  s.host.style.width='280px';s.host.style.height='400px';
  assert.equal(el.style.inset,'0');assert.equal(el.style.width,undefined);assert.equal(el.style.height,undefined);
  s.cleanup();assert.equal(s.host.children.length,1);assert.equal(s.host.style.position,profile.position||'');
  assert.equal(s.host.style.width,'280px');assert.equal(s.host.style.background,'#123456');
 }
});

test('blue tint and recovery notices update the local overlay and clear after surfacing',()=>{
 const s=mount(),el=s.host.children[1],notice=el.children[0];
 s.waterView.setSubmerged(true);s.frame();assert.equal(el.style.opacity,'0.22');assert.equal(el.style.background,'#1479a8');
 assert.notEqual(s.scene.fog.original,true);assert.equal(s.audio.submerged.at(-1),true);
 for(const kind of ['water','lava','pit']){
  s.sequence.reset();s.sequence.start(kind,[0,0,0]);s.sequence.tick(.2,()=>{});s.frame();
  assert.equal(notice.textContent,fallNotice(kind));assert.ok(Number(el.style.opacity)>.22);
  assert.equal(el.style.background,'#06111e');assert.equal(s.host.children.length,2);
 }
 s.sequence.reset();s.waterView.setSubmerged(false);s.frame();
 assert.equal(el.style.opacity,'0');assert.equal(notice.textContent,'');assert.equal(s.scene.fog.original,true);
 s.cleanup();
});

test('ending play or detaching the page removes the overlay and restores owned state and resources',()=>{
 for(const leavePage of [false,true]){
  const s=mount(),original=s.scene.fog;s.waterView.setSubmerged(true);s.frame();
  if(leavePage)s.host.remove();
  s.cleanup();assert.equal(s.host.children.length,1);assert.equal(s.host.style.position,'');
  assert.equal(s.scene.fog,original);assert.equal(s.audio.disposed,1);assert.equal(s.geometryDisposed(),true);
  assert.equal(s.refs[0].current,null);assert.equal(s.foreign.body.children.length,0);
 }
});

test('a positioned wrapper keeps its existing inline or stylesheet positioning',()=>{
 for(const position of ['relative','absolute','fixed','sticky'])for(const inline of [false,true]){
  const s=mount(inline?{position}:{cssPosition:position});
  assert.equal(s.host.style.position,inline?position:'');s.cleanup();assert.equal(s.host.style.position,inline?position:'');
 }
});

test('cleanup preserves later layout changes and repeated mounts leave no stray divs',()=>{
 const s=mount();s.host.style.position='absolute';s.cleanup();assert.equal(s.host.style.position,'absolute');
 for(let i=0;i<3;i++){const again=mount();assert.equal(again.host.children.length,2);again.cleanup();assert.equal(again.host.children.length,1);}
});

test('a detached canvas never falls back to a body-wide overlay and still disposes resources',()=>{
 const s=mount({detached:true});assert.equal(s.host.children.length,0);assert.equal(s.doc.body.children.length,3);assert.equal(s.foreign.body.children.length,0);
 s.cleanup();assert.equal(s.audio.disposed,1);assert.equal(s.geometryDisposed(),true);
});
