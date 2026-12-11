import {serializeSceneForAI} from './sceneSerialization.js';

// Share repeated shape/material data, preserving every final object's exact
// ID, position and rotation. This is review input only; project data is intact.
export function compactReviewObjects(objects){
  const templates=[],lookup=new Map(),instances=[];
  for(const object of JSON.parse(serializeSceneForAI(objects,{compactTerrain:true}))){
    const {id,pos,rot,name,...shape}=object,key=JSON.stringify(shape);
    if(!lookup.has(key)){lookup.set(key,templates.length);templates.push(shape);}
    instances.push([id,lookup.get(key),...pos,...rot,name]);
  }
  return {format:'Each instance uses its template shape/material with its own exact centre position, rotation and name. No objects are omitted.',columns:['id','templateIndex','x','y','z','rx','ry','rz','name'],templates,instances};
}

const layerSummary=layer=>({count:layer.count,localExtents:layer.localExtents,groundFootprintFraction:layer.groundFootprintFraction,largestConnectionGap:layer.largestConnectionGap,
  models:[...new Set((layer.members||[]).map(m=>m.key))].map(key=>({key,count:layer.members.filter(m=>m.key===key).length}))});

export function compactReviewComposition(composition){
  const {nearest:_nearest,layers,groups,...summary}=composition;
  return {...summary,layers:Object.fromEntries(Object.entries(layers||{}).map(([name,layer])=>[name,layerSummary(layer)])),
    groups:(groups||[]).map(g=>({label:g.label,purpose:g.purpose,memberCount:g.ids.length,sampleIds:g.ids.slice(0,8),missingIds:g.missingIds,
      localExtents:g.localExtents,spacingLayer:g.spacingLayer,maxGap:g.maxGap,targetSpan:g.targetSpan,
      layers:Object.fromEntries(Object.entries(g.layers).map(([name,layer])=>[name,layerSummary(layer)]))}))};
}

export function compactReviewCoverage(coverage){
  return {...coverage,terms:coverage.terms.map(({matchingObjects,...term})=>({...term,matchingCount:matchingObjects.length,
    models:[...new Set(matchingObjects.map(m=>m.key))].map(key=>({key,label:matchingObjects.find(m=>m.key===key).label,count:matchingObjects.filter(m=>m.key===key).length})),sampleIds:matchingObjects.slice(0,4).map(m=>m.id)}))};
}
