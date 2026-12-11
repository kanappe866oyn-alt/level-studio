import { fixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { independentRoutePaths } from '../src/core/spatialPlan.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { compareSpatialRoutes, spatialRouteViews } from '../src/core/spatialRouteViews.js';

test('curved and flared stair witnesses never double back to the portals after drawing the climb', () => {
  const areas=[
    {id:'entry',name:'入口',kind:'entry',x:0,y:0,z:24,width:10,depth:10},
    {id:'mid',name:'中段',kind:'passage',x:0,y:2,z:0,width:10,depth:10},
    {id:'goal',name:'目的地',kind:'goal',x:24,y:2,z:0,width:10,depth:10},
  ];
  for(const reversed of [false,true]) for(const shape of [{curve:1.5},{flare:0.25}]) {
    const links=[{from:reversed?'mid':'entry',to:reversed?'entry':'mid',width:4,traversal:'stairs',passed:true,...shape},
      {from:'mid',to:'goal',width:4,passed:true}];
    const [route]=spatialRouteViews(areas,links);
    for(let i=1;i<route.points.length;i++) {
      assert.ok(route.points[i][2]<=route.points[i-1][2]+1e-9,'progress toward the landing must be monotonic');
      assert.ok(route.points[i][1]>=route.points[i-1][1]-1e-9,'the route must not return to the lower portal');
    }
    const drawn=route.points.slice(1).reduce((n,p,i)=>n+Math.hypot(...p.map((v,k)=>v-route.points[i][k])),0);
    assert.ok(Math.abs(drawn-route.distance)<1e-8,'drawn length agrees with the measured representative route');
  }
});
import { readFileSync } from 'node:fs';

test('comparison distinguishes length differences and shared rooms without counting endpoints', () => {
  const area = id => ({ id, name: id });
  const routes = [
    { id: 'long', label: '迂回', distance: 80, areas: ['entry', 'a', 'common', 'b', 'goal'].map(area) },
    { id: 'short', label: '近道', distance: 32, areas: ['entry', 'c', 'common', 'common', 'd', 'goal'].map(area) },
  ];
  const original = structuredClone(routes), comparison = compareSpatialRoutes(routes);
  assert.equal(comparison.shortest.id, 'short');
  assert.equal(comparison.longest.id, 'long');
  assert.equal(comparison.difference, 48);
  assert.equal(comparison.ratio, 2.5);
  assert.deepEqual(comparison.sharedAreas, [{ id: 'common', name: 'common', routes: 2 }]);
  assert.deepEqual(routes, original);
  assert.equal(compareSpatialRoutes(routes.slice(0, 1)), null);
  assert.equal(compareSpatialRoutes([]), null);
  assert.equal(compareSpatialRoutes([routes[0], { ...routes[1], distance: NaN }]), null);
  assert.equal(compareSpatialRoutes([routes[0], { ...routes[1], distance: 0 }]).ratio, null);
});

test('saved map comparison uses verified routes and vanishes when only one remains', () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-map-platform-supports.json'), 'utf8'));
  const design = p.metadata.design_rationale.spatial_design;
  const before = recheckSpatialStage(p.objects, design);
  const comparison = compareSpatialRoutes(before.routeViews);
  assert.equal(comparison.shortest.distance, 32);
  assert.ok(Math.abs(comparison.longest.distance - 66.1245154965971) < 1e-8);
  assert.deepEqual(comparison.sharedAreas, []);
  const after = recheckSpatialStage(p.objects.filter(o => o.id !== 'sp_link_0'), design);
  assert.equal(compareSpatialRoutes(after.routeViews), null);
});

test('flow rerouting returns final independent paths, without sharing cancelled edges', () => {
  const areas = ['s', 'a', 'b', 'c', 'd', 't'].map(id => ({ id, kind: id === 's' ? 'entry' : id === 't' ? 'goal' : 'room' }));
  const connections = [['s', 'a'], ['s', 'b'], ['a', 'c'], ['a', 'd'], ['b', 'c'], ['c', 't'], ['d', 't']].map(([from, to]) => ({ from, to }));
  const paths = independentRoutePaths(areas, connections);
  assert.deepEqual(paths, [['s', 'a', 'd', 't'], ['s', 'b', 'c', 't']]);
});

test('route witnesses match exhaustive minimum cuts for every five-node simple graph', () => {
  const areas = Array.from({ length: 5 }, (_, i) => ({ id: String(i), kind: i === 0 ? 'entry' : i === 4 ? 'goal' : 'room' }));
  const possible = [];
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) possible.push({ from: String(a), to: String(b) });
  for (let mask = 0; mask < 1024; mask++) {
    const connections = possible.filter((_, i) => mask & (1 << i));
    let cut = Infinity;
    for (let partition = 0; partition < 8; partition++) {
      const side = new Set(['0', ...[1, 2, 3].filter(i => partition & (1 << (i - 1))).map(String)]);
      cut = Math.min(cut, connections.filter(c => side.has(c.from) !== side.has(c.to)).length);
    }
    const paths = independentRoutePaths(areas, connections), used = new Set();
    assert.equal(paths.length, cut);
    for (const path of paths) {
      assert.equal(path[0], '0'); assert.equal(path.at(-1), '4');
      assert.equal(new Set(path).size, path.length);
      for (let i = 1; i < path.length; i++) {
        const key = [path[i - 1], path[i]].sort().join(':');
        assert.equal(used.has(key), false);
        assert.ok(connections.some(c => [c.from, c.to].sort().join(':') === key));
        used.add(key);
      }
    }
  }
});

test('real confirmed routes retain stair landings and lose a route after bridge removal', () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-map-request-checked.json'), 'utf8'));
  const design = p.metadata.design_rationale.spatial_design;
  const report = recheckSpatialStage(p.objects, design);
  assert.equal(report.routeViews.length, 3);
  assert.equal(report.routeViews[0].distance, 64);
  assert.equal(new Set(report.routeViews.map(r => r.color)).size, 3);
  const high = report.routeViews.find(r => r.areas.some(a => a.id === 'high_s'));
  assert.ok(high.points.length > high.areas.length);
  assert.ok(high.points.every(p => p.every(Number.isFinite)));
  assert.equal(recheckSpatialStage(p.objects.filter(o => o.id !== 'sp_link_0'), design).routeViews.length, 2);
});
