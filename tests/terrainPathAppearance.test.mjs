import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileTerrainDesign} from '../src/core/terrainDesign.js';
import {validateTerrainProfile,terrainMeshData} from '../src/core/terrainSurface.js';
import {terrainLandscapeColors} from '../src/core/natureAppearance.js';
import recorded from './fixtures/terrainDirectionAiRepair.json' with {type:'json'};
test('surface tint is independent of foundation and explicit colours remain authoritative',()=>{
 const a=structuredClone(recorded),b=structuredClone(recorded);
 a.objects.find(o=>o.role==='ground').color='#8b4513';b.objects.find(o=>o.role==='ground').color='#ff0000';
 const first=compileTerrainDesign(a).objects[1],second=compileTerrainDesign(b).objects[1];
 assert.equal(first.color,second.color);assert.equal(first.color,'#81916c');
 b.terrainDesign.surfaceColor='#56789a';const custom=compileTerrainDesign(b).objects[1];
 assert.equal(custom.color,'#56789a');assert.deepEqual(first.terrainProfile.surfaceGrid.heights,custom.terrainProfile.surfaceGrid.heights);
 b.terrainDesign.surfaceColor='red';assert.throws(()=>compileTerrainDesign(b),/地表色/);
});
test('authored path changes surface colours without changing mesh or saved heights',()=>{
 const terrain=compileTerrainDesign(recorded).objects[1];
 const profile=validateTerrainProfile(JSON.parse(JSON.stringify(terrain.terrainProfile)));
 assert.deepEqual(profile.surfaceGrid.pathWeights,terrain.terrainProfile.surfaceGrid.pathWeights);
 const old=structuredClone(terrain);delete old.terrainProfile.surfaceGrid.pathWeights;
 const data=terrainMeshData(terrain),before=terrainMeshData(old);
 assert.deepEqual(data.positions,before.positions);assert.deepEqual(data.indices,before.indices);
 const colors=terrainLandscapeColors(data,terrain),plain=terrainLandscapeColors(before,old);
 assert.notDeepEqual(colors,plain);
 for(let i=0;i<profile.surfaceGrid.pathWeights.length;i++)if(profile.surfaceGrid.pathWeights[i]===0)assert.deepEqual(colors.slice(i*3,i*3+3),plain.slice(i*3,i*3+3));
 profile.surfaceGrid.pathWeights=[NaN];assert.throws(()=>validateTerrainProfile(profile),/色分け/);
});
