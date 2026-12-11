import {Euler,Vector3} from 'three';
import {isUpright,localXZ,worldXZ} from './spatialGeometry.js';

export const GROUND_FIT_SCHEMA={type:'object',properties:{
  mode:{type:'string',enum:['preserve','content'],description:'寸法指定・広い余白・参照画像・地形設計はpreserve。広さ未指定のコンパクトな平面空間で、実際の全物体と歩く余白から床を決めるならcontent'},
  margin:{type:'number',description:'contentのとき全物体の外側へ残す歩行・作業の余白m。0.7〜10。用途と必要な通路幅から決める。preserveなら0'},
},required:['mode','margin']};

const vector=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
// Only explicit whitespace/size intent vetoes the AI's optional fit request.
// Conservatively leave ambiguous layouts intact rather than compacting them.
export function preservedGroundIntent(request,brief) {
  if((brief.requirements||[]).some(r=>['groundWidth','groundDepth'].includes(r.kind)))return 'explicit-ground-dimensions';
  const text=String(request||'').normalize('NFKC');
  if(/\d+(?:\.\d+)?\s*(?:m|メートル)?\s*[×xX]\s*\d+(?:\.\d+)?\s*(?:m|メートル)/.test(text))return 'explicit-size-pair';
  if(/\d+(?:\.\d+)?\s*(?:平方メートル|平方m|㎡|m²|m2)|\d+(?:\.\d+)?\s*(?:m|メートル)\s*(?:四方|角)|(?:半径|直径)\s*\d+(?:\.\d+)?\s*(?:m|メートル)/.test(text))return 'explicit-area-or-domain';
  if(/[一二三四五六七八九十百〇零]+\s*(?:m|メートル)|(?:width|depth|length)\s*(?:of|is|=|:)?\s*\d+(?:\.\d+)?\s*(?:m\b|meters?)|\d+(?:\.\d+)?\s*(?:m\b|meters?)\s*(?:wide|deep|long)/i.test(text))return 'unresolved-language-dimensions';
  // Preserve any remaining ambiguous width/depth wording that did not become
  // a role measurement. A local path width is allowed when the brief owns it.
  const metreDimensions=[...text.matchAll(/(?:横幅|幅|奥行き?|縦幅)\s*(?:は|を|約|[:：=])?\s*\d+(?:\.\d+)?\s*(?:m|メートル)/g)];
  const localMeasurement=m=>/(?:通路|歩道|散歩道|街路|路地|歩行|歩く|道|階段|橋|机|デスク|家具|設備|作業台)(?:の)?$/.test(text.slice(0,m.index))||/^\s*(?:以上|以下)?の(?:通路|歩道|散歩道|街路|路地|道|階段|橋|机|デスク|家具|設備|作業台)/.test(text.slice(m.index+m[0].length));
  if(metreDimensions.some(m=>!localMeasurement(m)&&!(brief.requirements||[]).some(r=>['width','depth'].includes(r.kind)&&r.role!=='ground'&&r.evidence?.normalize('NFKC').includes(m[0]))))return 'unresolved-explicit-dimensions';
  const explicitOpen=text.split(/[。！？\n]/).some(clause=>{
    const wide=/広[いく]|広め|大きな|大き[いく]|広々|十分な|広大|ゆったり|たっぷり/.test(clause);
    const retained=/残す|残して|保つ|維持|確保|空ける|空けて|空けた|(?:余白|空白|空き地|空間)(?:の|が)ある/.test(clause);
    const stated=clause.match(/(?:広い|広めの|大きな|広大な|たっぷりの)(?:余白|空白|空間|敷地|会場|広場)|広い床|(?:余白|空白)を広く/);
    const unqualified=stated&&!/^(?:は|を|が|も)?(?:不要|なし|必要ない|作らない|残さない)/.test(clause.slice(stated.index+stated[0].length));
    return unqualified||(wide||/そのまま/.test(clause))&&retained&&/余白|空白|空き地|空間|空け/.test(clause)||/(?:余白|空白|空き地).{0,12}(?:埋めない|埋めず|保つ|維持|縮めない|狭めない|縮小しない)/.test(clause);
  });
  if(explicitOpen||/(?:地面|床|敷地|ステージ)(?:[^。！？\n]{0,12})(?:狭めない|縮めない|縮小しない)|(?:寸法|サイズ|広さ).{0,8}(?:保持|維持|保つ|変更しない)/.test(text))return 'preserved-open-space';
  return null;
}

// A compiler for an AI-authored sizing choice, only in NEW flat generation.
// It does not move/resize scene contents or impose a template/beauty score.
export function fitGeneratedGround(objects,{plan,request='',brief={},mode='free',hasImage=false,terrainCompilation}={}) {
  const preserve=reason=>({objects,changes:[],report:{applied:false,reason}});
  if(plan===undefined||plan?.mode==='preserve')return preserve(plan===undefined?'legacy-no-plan':'AI-preserve');
  if(mode!=='free'||hasImage)return preserve(hasImage?'reference-image':'non-free-mode');
  const intent=preservedGroundIntent(request,brief);if(intent)return preserve(intent);
  if(plan?.mode!=='content'||!Number.isFinite(plan.margin)||plan.margin<.7||plan.margin>10)return {...preserve('invalid-plan'),issues:['ground_fitはmode=preserve/margin=0、またはmode=content/margin=0.7〜10mで指定してください。']};
  const ground=objects.find(o=>o.role==='ground');
  if(!ground||!isUpright(ground)||ground.customModelUrl||!['box',undefined].includes(ground.type))return preserve('unsupported-ground');
  if(terrainCompilation||objects.some(o=>o.terrainProfile||o.riverProfile||o.type==='spline'||o.role==='landform'))return preserve('terrain-or-profile-domain');
  const contents=objects.filter(o=>o!==ground&&o.role!=='light');
  if(!contents.length)return preserve('empty-contents');
  if([ground,...contents].some(o=>!vector(o.pos)||!vector(o.size)||o.size.some(n=>n<=0)||(o.rot!==undefined&&!vector(o.rot))))return preserve('invalid-geometry');
  const points=contents.flatMap(o=>{
    const rotation=new Euler(...(o.rot||[0,0,0]));
    return [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>{
      const p=new Vector3(x*o.size[0]/2,y*o.size[1]/2,z*o.size[2]/2).applyEuler(rotation);
      return localXZ(ground,p.x+o.pos[0],p.z+o.pos[2]);
    })));
  });
  const extent=[Math.min(...points.map(p=>p[0])),Math.max(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[1]))];
  const [minX,maxX,minZ,maxZ]=extent,margin=plan.margin;
  // Existing invalid placement outside the original ground must be repaired,
  // not made valid by silently enlarging the stage or shifting the floor.
  if(minX< -ground.size[0]/2-.01||maxX>ground.size[0]/2+.01||minZ< -ground.size[2]/2-.01||maxZ>ground.size[2]/2+.01)return preserve('contents-outside-original-ground');
  const size=[Math.min(ground.size[0],maxX-minX+2*margin),ground.size[1],Math.min(ground.size[2],maxZ-minZ+2*margin)];
  if(ground.size[0]-size[0]<.05&&ground.size[2]-size[2]<.05)return preserve('already-fitted');
  // Keep the fitted rectangle within the original domain. Never alter Y.
  const centre=(lo,hi,length,original)=>Math.max(-original/2+length/2,Math.min(original/2-length/2,(lo+hi)/2));
  const cx=centre(minX,maxX,size[0],ground.size[0]),cz=centre(minZ,maxZ,size[2],ground.size[2]);
  const [x,z]=worldXZ(ground,cx,cz);
  const fitted={...ground,pos:[x,ground.pos[1],z],size};
  const achievedMargins={negativeX:minX-(cx-size[0]/2),positiveX:cx+size[0]/2-maxX,negativeZ:minZ-(cz-size[2]/2),positiveZ:cz+size[2]/2-maxZ};
  const report={applied:true,source:'AI sizing choice',margin,achievedMargins,limitedByOriginalDomain:Object.values(achievedMargins).some(n=>n<margin-1e-7),contents:contents.map(o=>o.id),localContentExtents:extent,before:{pos:[...ground.pos],size:[...ground.size]},after:{pos:[...fitted.pos],size:[...size]}};
  return {objects:objects.map(o=>o===ground?fitted:o),changes:[{id:ground.id,reason:'AIが選んだ実物範囲と歩く余白から未指定の床範囲を計算',before:report.before,after:report.after}],report};
}
