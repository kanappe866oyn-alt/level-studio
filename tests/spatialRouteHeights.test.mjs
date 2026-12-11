import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spatialRouteViews, compareSpatialRoutes } from '../src/core/spatialRouteViews.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

test('cumulative climb distinguishes repeated rises from net elevation and reverses descent correctly', () => {
  for(const reverse of [false,true]) {
    const areas=[0,4,2,6].map((y,i)=>({id:String(i),name:String(i),kind:i===0?(reverse?'goal':'entry'):i===3?(reverse?'entry':'goal'):'room',x:0,z:i*20,y,width:8,depth:8}));
    const connections=[0,1,2].map(i=>({from:String(i+1),to:String(i),passed:true,width:4,traversal:'stairs',curve:1}));
    const [route]=spatialRouteViews(areas,connections);
    assert.equal(route.ascent,reverse?2:8);assert.equal(route.descent,reverse?8:2);assert.equal(route.highest,6);
    assert.equal(route.ascent-route.descent,reverse?-6:6);
  }
});

test('height comparison keeps distance ranking separate and ignores absent or invalid height measurements', () => {
  const areas=[{id:'s',name:'s',kind:'entry',x:0,z:0,y:0,width:8,depth:8},
    {id:'a',name:'a',kind:'room',x:0,z:20,y:4,width:8,depth:8},
    {id:'b',name:'b',kind:'room',x:0,z:40,y:2,width:8,depth:8},
    {id:'c',name:'c',kind:'room',x:20,z:0,y:3,width:8,depth:8},
    {id:'t',name:'t',kind:'goal',x:20,z:40,y:6,width:8,depth:8}];
  const connections=[['s','a'],['a','b'],['b','t'],['s','c'],['c','t']].map(([from,to])=>({from,to,passed:true,width:4}));
  const routes=spatialRouteViews(areas,connections), original=structuredClone(routes);
  const c=compareSpatialRoutes(routes);assert.equal(c.climbing.least.ascent,6);assert.equal(c.climbing.most.ascent,8);assert.equal(c.climbing.difference,2);
  assert.deepEqual(routes,original);
  assert.equal(compareSpatialRoutes(routes.map(r=>({...r,ascent:undefined}))).climbing,null);
  assert.equal(compareSpatialRoutes([{...routes[0],ascent:NaN},routes[1]]).climbing,null);
  assert.equal(spatialRouteViews(areas,connections.map(c=>({...c,passed:false}))).length,0);
});

test('saved rule25 map heights follow only verified routes after removing the main court connection',()=>{
 const p=JSON.parse(fs.readFileSync(fixture('output/cloister-connections-20.json')));
 const design=p.metadata.design_rationale.spatial_design;
 const before=recheckSpatialStage(p.objects,design);
 assert.ok(before.passed);assert.equal(before.routeViews.length,3);
 for(const route of before.routeViews) {
  assert.equal(route.ascent-route.descent,4);assert.ok(route.highest>=4);
 }
 const after=recheckSpatialStage(p.objects.filter(o=>o.id!=='sp_link_8'),design);
 assert.equal(after.passed,false);assert.equal(after.routeViews.length,2);
 assert.ok(after.routeViews.every(r=>!r.links.some(([a,b])=>[a,b].includes('arrival')&&[a,b].includes('court'))));
 fs.writeFileSync('output/route-heights-summary.json',JSON.stringify({passed:true,version:25,seed:20,
  before:before.routeViews.map(({id,distance,ascent,descent,highest})=>({id,distance,ascent,descent,highest})),
  after:after.routeViews.map(({id,distance,ascent,descent,highest})=>({id,distance,ascent,descent,highest}))},null,2));
});
