import { OUTDOOR_WORLDS, outdoorWorld } from './outdoorCatalog.js';
import { OUTDOOR_SHAPES, outdoorShape } from './outdoorShapes.js';
import { UNDERWATER_WORLDS, underwaterShape, underwaterWorld } from './underwaterCatalog.js';
// Did the stage keep what the request asked for? Each requirement (requirements.js) is judged from the built stage
// and its report, by code, as one of:
//   met      反映できた        partial  一部だけ        missed   反映できなかった        unknown  確かめられない
// with a short reason for the card. Nothing here changes the stage; it is the yardstick for later work.
// The play-time estimate and every threshold are explained in docs/diorama-fidelity-2026-11-14.md.
import { WALKING } from '../core/spatialGeometry.js';
import { TAGS, stageTags } from './tags.js';
import { INDOOR_ROOMS, INDOOR_BUILDINGS, indoorBuildingRequest } from './indoorCatalog.js';
import { THEMES } from './themes.js';
import { interpretRequest } from './interpret.js';
import { LAYOUTS } from './layouts.js';
import { PLAY_MECHANICS, readPlayWords } from './mechanics.js';
import { MODULES } from './plans/course.js';
import { FINAL_MODULES } from './plans/courseFinal.js';
import { wantsDive } from './plans/courseWater.js';
import { wantsCourseWater } from './courseWaterIntent.js';
import { dioramaHazards } from './collision.js';
import { liquidType, waterKind } from '../core/water.js';
import { FINAL_COURSE_SHAPES } from './plans/courseFinalShapes.js';
import { FLOW_KINDS, flowAsked, readFlowWords } from './flow.js';
import { VERTICAL_KINDS, verticalAsked, readVerticalWords } from './vertical.js';
import { SIZE_RANGES } from './sizeRanges.js';
import { REQUIREMENT_KINDS, UNBUILT_PLAY, extractRequirementsLocal, extractLayoutLocal, LAYOUT_KIND, LAYOUT_LABEL, atWords } from './requirements.js';

export const STATUS_LABELS = { met: '反映できた', partial: '一部だけ', missed: '反映できなかった', unknown: '確かめられない' };
const MODE_NAMES = { fps: 'FPS', free: '自由', athletic: 'アスレチック' };
// the factory type's four sections are built in (it does not list them as course modules)
const FACTORY_MODULES = ['conveyor', 'gears', 'spring', 'lift', 'blink'];
// (2026-11-17) the tower course is a climb round the tower from the bottom to the top
const LAYOUT_PLAY = { factory: FACTORY_MODULES, sky: ['steps'], tower: ['climb'] };
const VERTICAL_NAMES = {basement:'地下1階',basement2:'地下2階',tower:'塔の中の階段',roof:'屋上',cave:'洞窟',tunnel:'地下道',cliff_path:'崖の上の道',valley:'谷底と崖の上'};
const FLOW_DONE = {
  key:'鍵を取って扉を開けられます',gate:'スイッチで扉を開けられます',shortcut:'奥まで進むとスタートへの近道が開きます',bridge:'スイッチで橋を出せます',
  topdown:'上から下へ降りて戻れます',sequence:'3つのスイッチを順番に押して進めます',timed:'開くタイミングに合わせて扉を通れます',pressure:'床の板を踏むと扉が開きます',
};
const PLAY_DONE = {vehicle:'乗り物で走り回れます',defend:'宝を守る側と奪う側に分かれて遊べます',hide:'隠れて遊べる場所があります',variety:'いろいろな仕掛けを順に進めます'};

// ---- play time ----
// free:     a stroll that visits every area once (nearest unvisited area next, along the walkable path) at half the
//           walking speed (people look around, turn and stop), plus 20 s at each area.
// athletic: the main path at 70 % of the walking speed (lining up jumps), 2 s per jump (take-off, landing and the odd
//           retry), 1 s per spring, 12 s per obstacle section (waiting for the moving part's timing).
// fps:      the length of a match is set by its rules (rounds, score), not by the map: no estimate.
export const PLAY_TIME = { walk: WALKING.speed, strollFactor: 0.5, areaStop: 20, courseFactor: 0.7, perJump: 2, perSpring: 1, perSection: 12 };

export function estimatePlayTime({ mode, analysis, plan, report }) {
  const P = PLAY_TIME;
  if (mode === 'fps') return null;
  const m = analysis?.metrics || report?.metrics || {};
  if (mode === 'athletic') {
    if (!m.pathLength) return null;
    if(plan?.underwater)return finish([{label:`泳ぐ道のり ${m.pathLength}m`,seconds:m.pathLength/2.1}], 'athletic');
    const sections = report?.course?.modules?.length ?? (report?.layout === 'factory' ? FACTORY_MODULES.length : 0);
    const parts = [
      { label: `道のり ${m.pathLength}m`, seconds: m.pathLength / (P.walk * P.courseFactor) },
      { label: `ジャンプ ${m.jumps || 0}回`, seconds: (m.jumps || 0) * P.perJump },
      { label: `バネ ${m.springs || 0}回`, seconds: (m.springs || 0) * P.perSpring },
      { label: `仕掛け ${sections}か所`, seconds: sections * P.perSection },
    ];
    return finish(parts, 'athletic');
  }
  // free: the stroll
  const nav = analysis?.nav;
  const areas = plan?.districts || [];
  if (!nav || !plan?.anchors?.spawn || !areas.length) return null;
  const at = p => nav.nearest(p[0], p[2], p[1]);
  let here = at(plan.anchors.spawn), walked = 0, visited = 0;
  const left = areas.map(d => ({ d, node: at(d.p) })).filter(a => a.node >= 0);
  while (left.length) {
    const s = nav.search(here);
    let best = -1, bestLen = Infinity;
    left.forEach((a, i) => {
      if (!s.reached(a.node)) return;
      const path = nav.pathTo(s.prev, a.node);
      let len = 0;
      for (let k = 1; k < path.length; k++) len += Math.hypot(path[k].x - path[k - 1].x, path[k].h - path[k - 1].h, path[k].z - path[k - 1].z);
      if (len < bestLen) { bestLen = len; best = i; }
    });
    if (best < 0) break;
    walked += bestLen; visited++;
    here = left[best].node;
    left.splice(best, 1);
  }
  const parts = [
    { label: `全${visited}エリアを巡る道のり ${Math.round(walked)}m`, seconds: walked / (P.walk * P.strollFactor) },
    { label: '景色を眺めながら歩く目安', seconds: visited * P.areaStop },
  ];
  return finish(parts, 'free');
}
function finish(parts, basis) {
  const seconds = Math.round(parts.reduce((s, p) => s + p.seconds, 0));
  return { seconds, minutes: Math.round(seconds / 6) / 10, basis, parts: parts.map(p => ({ ...p, seconds: Math.round(p.seconds) })) };
}
export const minutesText = sec => (sec < 60 ? '1分未満' : `約${Math.round(sec / 60)}分`);

// Largest connected surface, rather than the sum of scattered decorative ponds.
export function largestWaterPatch(objects) {
  const patches=[];
  for(const o of objects)for(const p of o.diorama?.parts||[]){
    if(p.m!=='water'||liquidType(p)!=='water')continue;
    const x=o.pos[0]+p.p[0],y=o.pos[1]+p.p[1],z=o.pos[2]+p.p[2];
    patches.push({x,z,y,w:p.s[0],d:p.s[2],area:p.s[0]*p.s[2]*(p.g==='cyl'?Math.PI/4:1)});
  }
  let largest=0;
  const seen=new Set();
  for(let i=0;i<patches.length;i++){
    if(seen.has(i))continue;
    seen.add(i);const pending=[i];let area=0;
    while(pending.length){
      const a=patches[pending.pop()];area+=a.area;
      for(let j=0;j<patches.length;j++){
        if(seen.has(j))continue;
        const b=patches[j];
        if(Math.abs(a.y-b.y)<.15&&Math.abs(a.x-b.x)<=(a.w+b.w)/2+.02&&Math.abs(a.z-b.z)<=(a.d+b.d)/2+.02){seen.add(j);pending.push(j);}
      }
    }
    largest=Math.max(largest,area);
  }
  return largest;
}

// the island's footprint (㎡): the ground pieces' extent seen from above (what 「小さな島」「広大な」 are about)
export function stageFootprint(objects = []) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) {
    if (o.role !== 'diorama' || o.diorama?.kind !== 'terrain' || !o.pos || !o.size) continue;
    x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2);
    z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2);
  }
  return Number.isFinite(x0) ? Math.round((x1 - x0) * (z1 - z0)) : null;
}

// ---- size: where the stage sits among the checked maps of the same mode (sizeRanges.js) ----
// Position among the checked maps of the same mode, against their median: 15 % or more below / above is clearly the
// small / large side, 7.5–15 % is a little, anything closer is ordinary. (The maps of one mode are close in size: the
// generator does not size them to the request yet, so a third-split would call half-ordinary maps small.)
export const CLEAR_GAP = 0.15, SLIGHT_GAP = 0.075;
function sizePosition(mode, key, value) {
  const median = SIZE_RANGES[mode]?.[key]?.median;
  if (!median || !Number.isFinite(value)) return null;
  const d = (value - median) / median;
  return d <= -CLEAR_GAP ? 'small' : d >= CLEAR_GAP ? 'large' : d <= -SLIGHT_GAP ? 'smallish' : d >= SLIGHT_GAP ? 'largeish' : 'middle';
}
// requested side: 'small' or 'large' -> met / partial / missed
const cleanQuote = s => String(s || '').replace(/[、。・「」（）\s]/g, '').replace(/^(の|な)/, '');
function sideStatus(pos, want) {
  if (pos === want) return 'met';
  if (pos === `${want}ish`) return 'partial';
  return 'missed';
}
const POSITION_TEXT = { small: '小さい方', smallish: 'やや小さい方', middle: 'ふつう', largeish: 'やや大きい方', large: '大きい方' };

// ---- judging ----
// (2026-11-23, docs chapter 47) the layout words of the local reading (requirements.js extractLayoutLocal)
function judgeLayoutItem(req, { report, plan }) {
  const r = (status, reason) => ({ ...req, label: LAYOUT_LABEL, status, reason });
  if(req.value.startsWith('course:')){
    const id=req.value.slice(7),ok=report.course?.shape===id&&report.checks.every(c=>c.ok);
    return r(ok?'met':'missed',ok?'頼まれた道順を作りました':'頼まれた道順を作れませんでした');
  }
  if (req.value === 'unread') return r('unknown', '指定された位置を読み取れませんでした');
  if (req.value === 'rise' || req.value === 'fall') {
    const s = plan?.anchors?.spawn, g = plan?.anchors?.goal;
    if (!s || !g) return r('unknown', 'スタートとゴールの高さを測れませんでした');
    const d = Math.round((g[1] - s[1]) * 10) / 10;
    const ok = req.value === 'rise' ? d >= 2 : d <= -2;
    return r(ok ? 'met' : d === 0 || Math.abs(d) < 2 ? 'partial' : 'missed', `ゴールはスタートより${d >= 0 ? `${d}m 高い` : `${-d}m 低い`}（依頼 ${req.value === 'rise' ? '登る' : '下る'}）`);
  }
  if (req.value === 'order') {
    if(plan?.requestOrder?.length){const ok=report.checks.some(c=>c.id==='requestedOrder'&&c.ok);return r(ok?'met':'missed',ok?`${plan.requestOrder.join(' → ')} の順に進めます`:'頼まれた順に進む道をつなげませんでした');}
    if (report.joined?.stages?.length > 1) return r('met', `${report.joined.stages.map(s => s.title).join(' → ')} の順につないだ`);
    if (report.mode === 'athletic') {const ok=report.checks.every(c=>c.ok);return r(ok?'met':'partial',ok?'道を順につなぎました':'道のつながっていない場所があります');}
    return r('unknown', '場所の順番は読み取りましたが、1つのステージで作ったため順番は確かめられません');
  }
  if (req.value === 'at') {
    const ds = (plan?.districts || []).filter(d => d.p);
    const d = ds.find(x => String(x.name).includes(req.role));
    if (!d || ds.length < 2) return r('missed', `「${req.role}」の場所がありません`);
    const cx = ds.reduce((a, x) => a + x.p[0], 0) / ds.length, cz = ds.reduce((a, x) => a + x.p[2], 0) / ds.length;
    const dx = d.p[0] - cx, dz = d.p[2] - cz;
    const side = Math.hypot(dx, dz) < 6 ? 'center' : Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'front' : 'back');
    // met: on the asked side of the middle and the farthest that way of the places (or the one nearest the middle)
    const along = { right: q => q.p[0], left: q => -q.p[0], front: q => q.p[2], back: q => -q.p[2] }[req.at];
    const near = req.at === 'center' ? ds.every(x => x === d || Math.hypot(x.p[0] - cx, x.p[2] - cz) >= Math.hypot(dx, dz) - 0.5)
      : along(d) - along({ p: [cx, 0, cz] }) > 3 && ds.every(x => along(x) <= along(d) + 2);
    return r(near ? 'met' : side === req.at ? 'partial' : 'missed', `「${req.role}」は${atWords(near ? req.at : side)}（依頼 ${atWords(req.at)}）`);
  }
  return r('unknown', 'この指定は確かめられませんでした');
}

function judgeOne(req, ctx) {
  const { mode, report, metrics, tags, playTime } = ctx;
  if (req.kind === LAYOUT_KIND) return judgeLayoutItem(req, ctx);
  const r = (status, reason) => ({ ...req, label: REQUIREMENT_KINDS[req.kind], status, reason });
  const v = req.value;
  switch (req.kind) {
    case 'flow': {
      const made = report.flow?.steps?.some(s => s.kind === v || (v === 'bridge' && s.bridge));
      const checked = report.checks?.filter(c => c.id.startsWith('flow_')) || [];
      const ok = made && checked.length > 0 && checked.every(c => c.ok) && !report.flow?.missing?.some(m => m.kind === v);
      return r(ok ? 'met' : made ? 'partial' : 'missed', ok ? FLOW_DONE[v] || '頼まれた仕掛けを作りました' : made ? '仕掛けはありますが、先へ進めない場所があります' : '頼まれた仕掛けを作れませんでした');
    }
    case 'vertical': {
      if(v==='tower'&&mode==='athletic'&&report.layout==='tower'&&ctx.names.some(n=>n==='中央の塔')&&report.checks?.every(c=>c.ok))return r('met','塔の周りを登るコースを作りました');
      if(ctx.plan?.underwater&&['cave','tunnel'].includes(v)&&ctx.plan.underwater.world==='cave'){
        const ok=report.checks?.find(c=>c.id==='dive')?.ok;
        return r(ok?'met':'missed',ok?'海底洞窟を泳いで抜けられます':'泳いで抜けられる海底洞窟を作れませんでした');
      }
      // (2026-12-19 final check) an AI that files 「海の底」 as a cave or a low place: the whole stage is the sea floor
      if(ctx.plan?.underwater&&/^(海の底|海底|水中|海の中)$/.test(String(req.quote||''))&&ctx.objects.some(o=>o.diorama?.hazards?.some(h=>h.waterKind==='dive')))return r('met','海底を泳ぐコースを作りました');
      const yes = v === 'basement' ? metrics.basement >= 1 : v === 'basement2' ? metrics.basement >= 2
        : v === 'roof' ? !!metrics.roofDeck : v === 'tower' ? (ctx.plan?.floorGraph?.floors || 1) > 1 && !!metrics.roofDeck
          : v === 'cave' || v === 'tunnel' ? report.layout === 'cave' : (metrics.levels || 0) >= 2;
      const reachable = report.checks?.find(c => c.id === 'reach')?.ok;
      const name = VERTICAL_NAMES[v] || req.quote;
      return r(yes && reachable ? 'met' : yes ? 'partial' : 'missed', yes ? `「${name}」${reachable ? 'へ行けます' : 'はありますが、通り道がつながっていません'}` : `「${name}」を作れませんでした`);
    }
    case 'time': {
      const want = Number(v);
      if (!playTime) return r('unknown', mode === 'fps' ? '対戦時間はゲームのルールによって変わります' : '遊ぶ時間の目安を出せませんでした');
      // the type could not be made long enough: say so (tuning.js limits)
      const capped = (report.tuning?.limits || []).find(l => l.kind === 'time');
      const got = playTime.seconds / 60, text = `目安 ${minutesText(playTime.seconds)}（依頼 ${want}分${capped ? `・${capped.text}` : ''}）`;
      if (got < want / 2) return r('missed', text);
      if (got < want * 0.8) return r('partial', text);
      if (got > want * 2) return r('partial', `${text}・依頼より長め`);
      return r('met', text);
    }
    case 'size': {
      const floors = v.match(/^(\d+)floors$/), metres = v.match(/^(\d+)m$/);
      if (floors) {
        const n = Number(floors[1]), levels = metrics.levels || 0;
        // (2026-11-26, docs chapter 51) the house walk (mansion) and the rooms crossed (rooms) are one floor: say so on the
        // card (「洋館の2階の寝室を調べる」 showed only 「歩ける高さの段 1」)
        if (levels < n && ['mansion', 'rooms'].includes(report.layout)) return r('missed', `${n}階は作れませんでした。部屋は1階にあります`);
        return r(levels >= n ? 'met' : levels >= n - 1 ? 'partial' : 'missed', `歩ける高さは${levels}段です（希望は${n}階）`);
      }
      const length = metrics.pathLength;
      if (metres) {
        const want = Number(metres[1]);
        if (!length) return r('unknown', '道のりの長さを測れませんでした');
        const ratio = length / want;
        return r(ratio >= 0.7 && ratio <= 1.4 ? 'met' : ratio >= 0.5 && ratio <= 2 ? 'partial' : 'missed', `道のり ${length}m（希望は${want}m）`);
      }
      const isLength = v === 'short' || v === 'long';
      // (2026-12-08, docs chapter 65) a town or island is sized among towns: 村（いちばん小さい）・町・大きな町
      const town = ctx.plan?.town;
      if (!isLength && report.layout === 'town' && town?.scale) {
        const order = ['village', 'town', 'city'], got = order.indexOf(town.scale), want = v === 'small' ? 0 : 2;
        const noun=town.island?'島':/町|街/.test(req.quote||'')?'町':/村|集落/.test(req.quote||'')?'村':town.scale==='village'?'村':'町';
        const word = `${{village:'小さな',town:'中くらいの',city:'大きな'}[town.scale]}${noun}`;
        const [w, d] = town.size || [];
        const text = `${word}を作りました${w&&d?`（約${w}m×${d}m）`:''}`;
        return r(got === want ? 'met' : Math.abs(got - want) === 1 ? 'partial' : 'missed', text);
      }
      const key = isLength ? 'pathLength' : 'footprint';
      const value = key === 'footprint' ? ctx.footprint : metrics[key];
      const pos = sizePosition(mode, key, value);
      if (!pos) return r('unknown', '大きさを測れませんでした');
      const wantPos = v === 'small' || v === 'short' ? 'small' : 'large';
      // (2026-12-10, docs chapter 71) the walkable floor of any type (it said 「島の広さ」 for a lakeside village too)
      const what = isLength ? `道のり ${value}m` : `歩ける広さ ${value}㎡`;
      const posText = isLength ? POSITION_TEXT[pos].replace(/小さい/, '短い').replace(/大きい/, '長い') : POSITION_TEXT[pos];
      const sizeCap = (report.tuning?.limits || []).find(l => l.kind === 'size');
      // (2026-12-10, docs chapter 71) the type is already made as small (large) as it can be, the way asked: not a miss.
      // The card says it is the smallest (largest) of this type instead of the failure colour.
      const atBound = sizeCap?.bound === (wantPos === 'small' ? 'min' : 'max');
      if (atBound && sideStatus(pos, wantPos) !== 'met') {
        const most = wantPos === 'small' ? (isLength ? 'いちばん短い' : 'いちばん狭い') : (isLength ? 'いちばん長い' : 'いちばん広い');
        return r('met', `${what}（作れる範囲で${most}大きさです）`);
      }
      const text = `${what}（${posText}）`;
      return r(sideStatus(pos, wantPos), text);
    }
    case 'players': {
      const vs = v.match(/^(\d+)v(\d+)$/), people = v.match(/^(\d+)p$/);
      if (!vs && !people) return r('unknown', '人数を読み取れませんでした');
      if (mode === 'fps') {
        const per = vs ? Math.max(Number(vs[1]), Number(vs[2])) : Math.ceil(Number(people[1]) / 2);
        const est = playersPerTeam(metrics.walkableArea);
        if (!est) return r('unknown', '歩ける面積を測れませんでした');
        const ratio = per / est, text = `2チームの対戦・広さの目安 ${est}対${est}（依頼 ${vs ? `${vs[1]}対${vs[2]}` : `${people[1]}人`}）`;
        return r(ratio >= 0.7 && ratio <= 1.4 ? 'met' : ratio >= 0.5 && ratio <= 2 ? 'partial' : 'missed', text);
      }
      if (report.layout === 'race') {
        const n = vs ? Number(vs[1]) + Number(vs[2]) : Number(people[1]);
        return r(n <= 2 ? 'met' : 'partial', `2本の道で${n <= 2 ? '' : '2人ずつ'}競争できます（依頼 ${n}人）`);
      }
      return r('unknown', `${MODE_NAMES[mode]}モードには人数の決まりがありません`);
    }
    case 'place': case 'object': {
      if(ctx.plan?.underwater&&typeof v==='string'&&v.startsWith('underwater_')){
        const [kind,id]=v.split(':'),data=ctx.plan.underwater;
        const made=kind==='underwater_world'?data.world===id&&tags.has(`underwater:${id}`):kind==='underwater_shape'&&data.shape===id;
        const ok=made&&report.checks?.find(c=>c.id==='dive')?.ok;
        return r(ok?'met':'missed',ok?`「${req.quote}」を作りました`:'指定された水中コースを作れませんでした');
      }
      if (typeof v === 'string' && v.startsWith(WORLD_WORD)) return judgeWorldWord(req, ctx, r);
      if(ctx.plan?.underwater){
        const data=ctx.plan.underwater, q=String(req.quote||'');
        const worldMatch=underwaterWorld(q)===data.world || v==='ship'&&data.world==='wreck';
        if(worldMatch&&tags.has(`underwater:${data.world}`))return r('met',`「${UNDERWATER_WORLDS[data.world].name}」を作りました`);
        if((v==='undersea'||/^(海の底|海底|水中)$/.test(q))&&ctx.objects.some(o=>o.diorama?.hazards?.some(h=>h.waterKind==='dive')))return r('met','海底を泳ぐコースを作りました');
      }
      if (v === 'none') return r('missed', 'この部品はまだありません');
      if(typeof v==='string'&&v.startsWith('shape:')&&OUTDOOR_SHAPES[v.slice(6)]){
        const id=v.slice(6),ok=(report.assembly?.shape||ctx.plan?.variant?.shape)===id&&report.checks?.every(c=>c.ok)===true;
        return r(ok?'met':'missed',ok?`${OUTDOOR_SHAPES[id].name}の地形を作りました`:'指定された地形を作れませんでした');
      }
      if(OUTDOOR_WORLDS[v]){
        const w=OUTDOOR_WORLDS[v],ok=report.themeId===v&&tags.has(`outdoor:${v}`)&&w.motifs.every(m=>tags.has(`landscape:${m}`));
        return r(ok?'met':'missed',ok?`${w.name}の地形と景観を作りました`:`${w.name}の景観が不足しています`);
      }
      if(INDOOR_ROOMS[v]) {
        const room=INDOOR_ROOMS[v];
        return r(tags.has(v)&&tags.has(`equipment:${room.equipment}`)?'met':'missed',tags.has(v)&&tags.has(`equipment:${room.equipment}`)?`${room.name}と専用の設備を作りました`:`${room.name}の部屋または専用の設備が足りません`);
      }
      if(INDOOR_BUILDINGS[v]) {
        const b=INDOOR_BUILDINGS[v],actual=ctx.plan?.floorGraph?.building||ctx.plan?.indoorBuilding;
        return r(actual===v?'met':'missed',actual===v?`${b.name}の用途に合わせた部屋を作りました`:`${b.name}の間取りは作られていません`);
      }
      const name = TAGS[v] || v;
      // (2026-11-17, docs chapter 42) the asked word is the tag's own name (「要塞」 in 「城・要塞」, 「旅館」 in 「温泉旅館」)
      // or a built piece is named by it (「古城」「校庭」): the thing itself is there, whatever the reading said
      const q = cleanQuote(req.quote);
      const named = q.length >= 2 && (ctx.names || []).find(n => n.includes(q));
      const covered = q.length >= 2 && ((TAGS[v] || '').includes(q) || (q === 'お城' && v === 'keep'));
      if (v === 'lake') {
        // A pond or a lake label alone is not a lake. Require a broad water surface.
        const made=tags.has('lake')&&largestWaterPatch(ctx.objects)>=300;
        return r(made?'met':'missed',made?'湖を作りました':'湖と分かる広さの水辺を作れませんでした');
      }
      if (v === 'village') {
        const made=ctx.objects.filter(o=>o.diorama?.kind==='building'&&o.diorama.parts?.length&&/家|住宅|店|民家/.test(o.name)).length>=3;
        return r(made?'met':'missed',made?'家が並ぶ町を作りました':'家が並ぶ町を作れませんでした');
      }
      if (ctx.plan?.underwater && underwaterWorld(q) === ctx.plan.underwater.world && tags.has(`underwater:${ctx.plan.underwater.world}`)) return r('met',`「${UNDERWATER_WORLDS[ctx.plan.underwater.world].name}」を作りました`);
      if (named) return r('met', `「${q}」を作りました`);
      // (2026-12-17, after publishing) a place the built world is named by (「渓谷」 in 紅葉の渓谷の宿場): the world is it
      const world = THEMES[ctx.report.themeId];
      if (req.kind === 'place' && q.length >= 2 && world && [world.name, ...(world.names || [])].some(n => n && n.includes(q))) return r('met', `「${q}」の世界（${world.name}）で作りました`);
      // (2026-12-17, final check) the AI may give an older near id (「温泉旅館の中」 as onsen, similar) for a building the
      // catalog now builds inside: the asked building's name in the quote and the floor plan built for it count as met
      const askedBuilding = q.length >= 2 ? indoorBuildingRequest(q) : null, builtBuilding = ctx.plan?.floorGraph?.building || ctx.plan?.indoorBuilding;
      if (askedBuilding && INDOOR_BUILDINGS[askedBuilding] && askedBuilding === builtBuilding) return r('met', `${INDOOR_BUILDINGS[askedBuilding].name}の用途に合わせた部屋を作りました`);
      if (v === 'harbor' && /港の倉庫街|倉庫街|コンテナヤード/.test(q) && tags.has('harbor') && (tags.has('warehouse') || tags.has('container'))) return r('met', '岸壁と倉庫・コンテナのある港を作りました');
      if (v === 'indoor' && ctx.plan?.floorGraph?.building === 'hospital' && /病院/.test(q) && tags.has('ward')) return r('met', '病室と診察室を持つ病院の内部を作りました');
      // a stand-in: the thing itself is not made yet; the near one counts as part of it when it is there
      if (req.match === 'similar' && !covered) return r(tags.has(v) ? 'partial' : 'missed', tags.has(v) ? `まだ作れません。近い「${name}」で代用` : `まだ作れません（近い「${name}」もありません）`);
      if (tags.has(v)) return r('met', `「${name}」を置きました`);
      return r('missed', `「${name}」を作れませんでした`);
    }
    case 'play': {
      if (v === 'course_water') {
        const water = dioramaHazards(ctx.objects).some(h => liquidType(h) === 'water' && waterKind(h.waterKind) === 'fall');
        const surface = ctx.objects.some(o => o.diorama?.parts?.some(p => p.m === 'water' && liquidType(p) === 'water' && waterKind(p.waterKind) === 'fall'));
        return r(water && surface ? 'met' : 'missed', water && surface ? '足場の下に水を作りました' : '足場の下に水を作れませんでした');
      }
      if (v === 'dive') {
        const checked = report.checks?.find(c => c.id === 'dive');
        return r(checked?.ok ? 'met' : 'missed', checked?.ok ? '水中を泳いで抜ける区間があります' : '泳いで抜けられる水中区間を作れませんでした');
      }
      if (FLOW_KINDS[v]) return judgeOne({ ...req, kind: 'flow' }, ctx);
      if (v === 'defend' && ['bomb2', 'bomb3'].includes(report.layout)) {
        const n = report.layout === 'bomb2' ? 2 : 3;
        const ok = report.tactical?.sites?.length === n && tags.has('bomb_site') && report.checks?.every(c => c.ok);
        return r(ok ? 'met' : 'missed', ok ? `攻撃側と防衛側を分けた${n}か所の爆弾設置場所があります` : '攻防の目標地点までの道がつながっていません');
      }
      // (2026-11-23, docs chapter 47) a way of playing the generator has no pieces for (旗取り…): said plainly, at generation too
      if (ctx.plan?.underwater && report.checks?.find(c=>c.id==='dive')?.ok) {
        const data=ctx.plan.underwater, q=String(req.quote||'');
        const ship=data.world==='wreck'&&tags.has('underwater:wreck')&&/(?:沈没船|船内|船の中|船室).*(?:抜け|進|通)/.test(q);
        if(ship || underwaterShape(q)===data.shape) return r('met',ship?'沈没船の中を泳いで抜けるコースです':'頼まれた道順で泳げます');
      }
      if (v === 'none') return { ...r('missed', 'この遊び方はまだ作れません'), cannotBuild: true };
      if (v === 'race') return r(report.layout === 'race' ? 'met' : 'missed', report.layout === 'race' ? '2本の道で競争するコース' : '競争用の2本の道ではありません');
      // (2026-11-16) a way of playing with a type or pieces of its own (mechanics.js): met when the stage carries it and
      // its walker check passes, partial when it is built but the check fails
      if (PLAY_MECHANICS[v] || MODULES[v]?.askOnly) {
        const m = report.mechanics?.[v];
        const name = PLAY_MECHANICS[v]?.name || MODULES[v].name;
        if (m) return r(m.ok ? 'met' : 'partial', m.ok ? PLAY_DONE[v] || `「${name}」があります` : `「${name}」はありますが、通り抜けられない場所があります`);
        if (MODULES[v] && ([...(report.course?.modules || []),...(report.playAreas?.placed||[])]).includes(v)) return r('met', `「${name}」の区間があります`);
        return r('missed', `「${name}」を作れませんでした`);
      }
      if(report.playAreas?.placed?.includes(v))return r('met',`「${MODULES[v]?.name||v}」の遊び場があります`);
      if (mode !== 'athletic') return r('missed', 'このステージには頼まれた仕掛けを置けませんでした');
      if (v === 'escape') return r(report.course?.escape ? 'met' : 'missed', report.course?.escape ? `${report.course.escape.name}が下から迫ります` : '迫ってくるマグマや水はありません');
      // the sections listed by the course, and what a type is made of by itself (the sky course is jumping from
      // island to island, i.e. stepping stones all the way)
      const built = [...(report.course?.modules || []), ...(LAYOUT_PLAY[report.layout] || [])];
      const name = MODULES[v]?.name || v;
      return r(built.includes(v) ? 'met' : 'missed', built.includes(v) ? `「${name}」の区間があります` : `「${name}」の区間はありません`);
    }
    case 'difficulty': {
      if (mode !== 'athletic') return r('unknown', '難しさの目安を出せませんでした');
      const cps = metrics.checkpoints || 0, jumps = metrics.jumps || 0, pos = sizePosition('athletic', 'jumps', jumps);
      const jumpText = `ジャンプ ${jumps}回（コースの中では${pos ? POSITION_TEXT[pos].replace(/小さい/, '少ない').replace(/大きい/, '多い') : '—'}）`;
      if (v === 'restart') {
        if (report.layout === 'tiers') return r('missed', '落ちても下の段からやり直せます');
        return r(cps === 0 ? 'met' : 'missed', cps === 0 ? '休憩地点がなく、落ちるとスタートに戻ります' : `休憩地点が${cps}か所あり、落ちてもそこから再開します`);
      }
      if (v === 'easy') {
        // fewer jumps than most courses, and somewhere to start again after a fall
        const few = sideStatus(pos, 'small'), safe = cps > 0 || report.layout === 'tiers';
        return r(few === 'met' && safe ? 'met' : few !== 'missed' || safe ? 'partial' : 'missed', `${jumpText}・休憩地点 ${cps}か所`);
      }
      if (v === 'hard') return r(sideStatus(pos, 'large'), `${jumpText}・休憩地点 ${cps}か所`);
      return r('unknown', '難しさの目安を出せませんでした');
    }
    case 'mood': {
      const mood = report.mood || 'day';
      const moodName = { day: '昼', sunset: '夕暮れ', night: '夜', morning: '朝' };
      if (moodName[v]) return r(mood === v ? 'met' : 'missed', `時間帯は${moodName[mood]}（依頼 ${moodName[v]}）`);
      if (v === 'snow') { const snowy = THEMES[report.themeId]?.base === 'snow'; return r(snowy ? 'met' : 'missed', snowy ? '雪の景色を作りました' : '雪の景色を作れませんでした'); }
      if (v === 'dark') return r(mood === 'night' ? 'met' : 'missed', mood === 'night' ? '夜の暗さで作りました' : `時間帯は${moodName[mood]}で、暗くはありません`);
      return r('unknown', 'この雰囲気は確かめられませんでした');
    }
    // (2026-11-17) an 「other」 item whose value is a tag (「狭い通路」 corridor, 「溶岩」 lava) is judged as a thing
    default: return TAGS[v] ? { ...judgeOne({ ...req, kind: 'object' }, ctx), kind: req.kind, label: REQUIREMENT_KINDS[req.kind] } : r('unknown', 'この指定は確かめられませんでした');
  }
}

// players per team the floor suits: the catalog FPS maps' median walkable area counts as 5 per team, in proportion
function playersPerTeam(area) {
  const median = SIZE_RANGES.fps?.walkableArea?.median;
  if (!median || !area) return null;
  return Math.max(2, Math.min(10, Math.round(5 * area / median)));
}

// requirements: from the AI blueprint when it returned them, otherwise the local reading of the text
// (2026-11-16, docs chapter 41) the AI is told not to list the mode's own way of playing (撃ち合い・チーム戦・跳んで渡る・
// 歩ける ...) as a requirement, yet at temperature 0 it still returns some of them as play "none" (6 of 36 requests). Such an
// item asks for nothing the stage lacks: it is left out, like a malformed item, and counted (`modeItself`). A play item
// naming anything else (a car, ice, a chandelier ...) is never left out.
const MODE_ITSELF = /^.{0,6}(撃ち合|打ち合|銃撃戦|チーム戦|対戦|撃ち合える|戦える|戦う|拠点を(取り合|奪い合)|敵に(出会|会)|近距離|遠距離|ジャンプ|跳んで|跳び移|飛び移|跳ねて|登って|登る|登れる|ゆっくり歩|歩ける|歩いて|散歩|散策|探検|見て回|狙撃|スナイパー)[^車乗宝隠氷滑落雪]{0,8}$/;
// (2026-11-17) a place or thing named only by the mode's own word (「障害物」「障害物コース」「アスレチック」「マップ」)
// (2026-11-17, docs chapter 42) 「スナイパー」「狙撃手」 too: the sniper type itself; such a noun is left out whatever tag
// the reading gave it, and an 「other」 item that is the mode's own way of playing (「近距離」「すぐ敵に出会える」
// 「きびしいジャンプコース」) is left out like a play item
const MODE_NOUN = /^(障害物|障害物コース|アスレチック|アスレチックコース|コース|ステージ|マップ|フィールド|戦場|対戦マップ|スナイパー|狙撃手)$/;
// words of a way of playing that is more than the mode: such an item is always kept
const MORE_THAN_MODE = /車|乗り|宝|隠|かくれ|鬼|氷|滑|すべ|落ち|落下|雪|仕掛|ギミック|迷路|動く|よけ|避け|かわ|競争|レース|逃げ|迫/;
export function isModeItself(r) {
  const q = String(r?.quote || '').trim();
  // (2026-11-24, docs chapter 48) 「旗を取り合う対戦」 is a way of playing there are no pieces for, not the mode itself
  if (new RegExp(UNBUILT_PLAY.source).test(q)) return false;
  // (2026-11-18) 「障害物」 returned as a way of playing is the mode's own noun too
  if ((r?.kind === 'place' || r?.kind === 'object' || (r?.kind === 'play' && r?.value === 'none')) && MODE_NOUN.test(q)) return true;
  if (r?.kind === 'other') return MODE_ITSELF.test(q) && !MORE_THAN_MODE.test(q);
  if (r?.value !== 'none') return false;
  if (r.kind === 'play' && /^(急いで)?(頂上|てっぺん|上)まで(駆け上がる|登る|のぼる)$/.test(q)) return true;
  return r.kind === 'play' && MODE_ITSELF.test(q) && !MORE_THAN_MODE.test(q);
}
// (round 2 of widening, 2026-11-17) at temperature 0 the AI still returns some ways of playing it was given a value
// for as play "none" (「動く家具」 -> mover, 「レールの上を走るアスレチック」 -> the coaster track). Such an item is read
// again from its own words: a course section whose words it contains, a way of playing (mechanics.js), or the thing an
// asked-only type is built of. Anything else stays none.
const TYPE_THINGS = [[/ジェットコースター|コースターのレール|レールの上を走|レールを伝/, 'object', 'coaster'], [/港の倉庫|倉庫街|コンテナヤード/, 'place', 'harbor']];
function rereadNone(r) {
  const shape=outdoorShape(r?.quote);
  if(shape&&r?.value==='none'&&['place','object'].includes(r.kind))return {...r,value:`shape:${shape}`,match:'same'};
  const flow = readFlowWords(r?.quote || '')[0];
  if (flow && (r?.kind === 'play' || r?.kind === 'other' || (r?.kind === 'object' && flow === 'key'))) return { ...r, kind: 'flow', value: flow };
  if (r?.kind === 'place' && r.value === 'none' && r.quote === '岬') return { ...r, value: 'cliff', match: 'same' };
  const vertical = readVerticalWords(r?.quote || '')[0];
  if (vertical && (r?.value === 'none' || r?.kind === 'size')) return { ...r, kind: 'vertical', value: vertical };
  if (r?.value !== 'none' || r.kind !== 'play') return r;
  const q = String(r.quote || '');
  const mod = Object.entries(MODULES).find(([, m]) => (m.words || []).some(w => w.length >= 2 && q.includes(w)));
  if (mod) return { ...r, value: mod[0], reread: 'none' };
  const play = readPlayWords(q)[0];
  if (play) return { ...r, value: play, reread: 'none' };
  const thing = TYPE_THINGS.find(([re]) => re.test(q));
  if (thing) return { ...r, kind: thing[1], value: thing[2], match: 'same', reread: 'none' };
  return r;
}
export function isWorldItself(r, text = '', themeId = null) {
  if (!(r?.kind === 'object' || r?.kind === 'place') || r.source === 'local') return false;
  const q = String(r.quote || '').trim(), t = String(text || '');
  const names = [THEMES[themeId]?.name, ...(THEMES[themeId]?.names || [])].filter(n => n && n.length >= q.length && n.includes(q));
  if (!q || !names.length || !t.includes(q)) return false;
  // every place the quote appears in the sentence is inside the world's name
  const rest = names.reduce((s, n) => s.split(n).join('＿'), t);
  return !rest.includes(q);
}
// (2026-12-17, after publishing) the place and world words the local reading chose the world from (「渓谷」 -> the
// canyon world) that the AI's requirements do not name: the AI may read the sentence as another world (「ロープの橋と
// 落ちる床を越えて渓谷を進むアスレチック」 built the toy factory) and the card listed nothing about the canyon. Each such
// word is added as a place item `world:<word>` and judged against the built world (judgeWorldWord). Not when the person
// chose the world themself, and not a word inside a longer one or one an AI item already quotes.
export const WORLD_WORD = 'world:';
function droppedWorldWords(request, list) {
  const text = String(request.text || '');
  if (!text || (request.themeId && request.themeId !== 'auto' && THEMES[request.themeId])) return [];
  const local = interpretRequest(text, { mode: request.mode }), th = THEMES[local.themeId];
  if (!th || local.reading?.noCue) return [];
  // the world's own name and words only (not the loose hints: 「橋」 of 「ロープの橋」 points at the canal town), and no
  // word of a way of playing (「探検」)
  const words = [...new Set([...[th.name, ...(th.names || [])].filter(n => n && text.includes(n)), ...(local.reading?.themeWords || []).filter(w => (th.keywords || []).includes(w))])]
    .filter(w => w.length >= 2 && /[぀-ヿ一-鿿]/.test(w) && !MODE_ITSELF.test(w));
  const quoted = list.map(r => String(r.quote || '')).filter(q => q.length >= 2);
  return words
    .filter(w => !words.some(o => o !== w && o.includes(w)))
    .filter(w => !quoted.some(q => q.includes(w) || w.includes(q)))
    .map(w => ({ kind: 'place', value: `${WORLD_WORD}${w}`, quote: w, match: 'same', source: 'local' }));
}
// met: the built world is named by the word (its name, other names or own words) or a built piece is; partly: only the
// type's shape is (the valley type of a 「渓谷」 built in another world); missed: the world is another one
function judgeWorldWord(req, ctx, r) {
  const w = req.value.slice(WORLD_WORD.length), theme = THEMES[ctx.report.themeId];
  if(ctx.plan?.underwater && /^(海の底|海底|海中|水中|海底の世界|水の中)$/.test(w) && ctx.objects.some(o=>o.diorama?.hazards?.some(h=>h.waterKind==='dive'))) return r('met',`「${w}」の水中コースを作りました`);
  const own = theme && [theme.name, ...(theme.names || []), ...(theme.keywords || [])].some(n => n && String(n).includes(w));
  if (own) return r('met', `「${w}」の世界（${theme.name}）で作りました`);
  const named = (ctx.names || []).find(n => n.includes(w));
  if (named) return r('met', `「${named}」を置きました`);
  const layout = LAYOUTS[ctx.mode]?.[ctx.report.layout];
  if (layout?.words?.includes(w)) return r('partial', `「${layout.name}」の地形があります。景色は${theme?.name || '別の世界'}です`);
  return r('missed', `「${w}」の景色を作れませんでした`);
}
export function requirementsFor(request = {}, mode = request.mode) {
  const world=outdoorWorld(request.text);
  const shape=outdoorShape(request.text);
  const extra = [
    ...(/湖(?!底|の底)|湖畔/.test(request.text||'')?[{kind:'place',value:'lake',quote:'湖',source:'local'}]:[]),
    ...(/湖|湖畔/.test(request.text||'')&&/村|町|集落/.test(request.text||'')&&!/水中|海底|湖底|沈没船/.test(request.text||'')?[{kind:'place',value:'village',quote:String(request.text).match(/村|町|集落/)[0],source:'local'}]:[]),
    ...(mode === 'athletic' && wantsCourseWater(request.text) ? [{kind:'play',value:'course_water',quote:'水上のコース',source:'local'}] : []),
    ...(mode === 'athletic' && wantsDive(request.text) ? [{kind:'play',value:'dive',quote:'水中区間',source:'local'}] : []),
    ...Object.entries(FINAL_MODULES).filter(([,m])=>m.words.some(w=>String(request.text||'').includes(w))).map(([value,m])=>({kind:'play',value,quote:m.name,source:'local'})),
    ...Object.entries(FINAL_COURSE_SHAPES).filter(([,s])=>s.words.some(w=>String(request.text||'').includes(w))).map(([id,s])=>({kind:LAYOUT_KIND,value:`course:${id}`,quote:s.name,source:'local'})),
    ...(shape?[{kind:'place',value:`shape:${shape}`,quote:OUTDOOR_SHAPES[shape].name,source:'local'}]:[]),
    ...(world?[{kind:'place',value:world,quote:OUTDOOR_WORLDS[world].name,source:'local'}]:[]),
    // These extra rows come from the sentence, not AI-only flow/vertical fields.
    // Otherwise an invented cave returns as a "local" failure after filtering the AI requirements.
    ...flowAsked({text:request.text,mode},mode).map(value => ({ kind: 'flow', value, quote: FLOW_KINDS[value].word, source: 'local' })),
    ...verticalAsked({text:request.text}).map(value => ({ kind: 'vertical', value, quote: VERTICAL_KINDS[value].name, source: 'local' })),
  ];
  const ai0 = request.blueprint?.requirements;
  const addedByAI = [];
  const ai = Array.isArray(ai0) ? ai0.filter(r => {
    const text=cleanQuote(request.text), quote=cleanQuote(String(r.quote||'').replace(/[（(].*$/, ''));
    const local=[...extractRequirementsLocal(request.text||''),...extractLayoutLocal(request.text||''),...extra];
    const aliases=[...(String(TAGS[r.value]||'').split(/[・（]/)), VERTICAL_KINDS[r.value]?.word, VERTICAL_KINDS[r.value]?.name?.replace(/（.*$/, '')].filter(q=>q&&q.length>=2);
    const supported=!!quote&&text.includes(quote) || local.some(q=>q.kind===r.kind&&q.value===r.value) || aliases.some(q=>String(request.text||'').includes(q));
    if(!supported)addedByAI.push(r);
    return supported;
  }).map(rereadNone).map(r => {
    // A saved reading used a gate as a stand-in for the key's door. Judge the
    // actual lock-and-key sequence rather than looking for a decorative gate.
    if (r.kind === 'object' && /^(扉|ドア)$/.test(r.quote || '') && flowAsked(request).includes('key')) return { ...r, kind: 'flow', value: 'key' };
    return r;
  }) : ai0;
  if (Array.isArray(ai)) {
    const modeItself = ai.filter(isModeItself);
    // (2026-11-26, docs chapter 50) a thing the AI made out of the world's own name (「お菓子の国」 -> object 「お菓子」 as a
    // cake or a candy house, which the stage then lacks or replaces): the sentence asked for the world, not for a thing,
    // so the item is left out like the mode's own words (counted as `worldItself`)
    const worldItself = ai.filter(r => isWorldItself(r, request.text, request.blueprint?.theme));
    const list = modeItself.length || worldItself.length ? ai.filter(r => !isModeItself(r) && !worldItself.includes(r)) : [...ai];
    // (2026-11-24, docs chapter 48) a way of playing there are no pieces for (旗取り…) is said with the AI reading too:
    // the AI often returns the flag as a thing (object 「旗」) and no way of playing, so the sentence's own words add it
    for (const m of String(request.text || '').matchAll(UNBUILT_PLAY)) {
      const q = m[0];
      if (!list.some(r => r.kind === 'play' && r.value === 'none' && (String(r.quote || '').includes(q) || q.includes(String(r.quote || '')) && r.quote))) list.push({ kind: 'play', value: 'none', quote: q, source: 'local' });
    }
    for (const r of extra) if (!list.some(q => q.kind === r.kind && q.value === r.value)) list.push(r);
    for (const r of droppedWorldWords(request, list)) list.push(r);
    return { list, source: 'ai', addedByAI, ...(modeItself.length ? { modeItself: modeItself.map(r => r.quote) } : {}), ...(worldItself.length ? { worldItself: worldItself.map(r => r.quote) } : {}) };
  }
  return { list: [...extractRequirementsLocal(request.text || ''), ...extractLayoutLocal(request.text || ''), ...extra], source: 'local' };
}

export function judgeFidelity({ requirements, source, objects, report, analysis, plan }) {
  const metrics = analysis?.metrics || report.metrics || {};
  const playTime = estimatePlayTime({ mode: report.mode, analysis, plan, report });
  const tags = stageTags(objects, report.layout, report.themeId);
  const footprint = stageFootprint(objects);
  const names = objects.map(o => String(o.name || '')).filter(Boolean);
  // a world word the AI dropped (droppedWorldWords) is listed only when the built world does not carry it: a world that
  // is the asked one is not a request item of its own (chapter 50: 「お菓子の国」 adds nothing to the card)
  const items = requirements.map(req => judgeOne(req, { mode: report.mode, report, metrics, tags, playTime, footprint, names, plan, objects }))
    .filter(i => !(String(i.value).startsWith(WORLD_WORD) && i.status === 'met'));
  const count = s => items.filter(i => i.status === s).length;
  return {
    source,
    // without the AI only numbers and size words are read (the card says so)
    localOnly: source === 'local',
    items,
    total: items.length, met: count('met'), partial: count('partial'), missed: count('missed'), unknown: count('unknown'),
    playTime, footprint,
  };
}
