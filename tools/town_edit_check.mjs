// (2026-12-07, docs chapter 63 after the merge with 62) "1文で作り直す" on the town stages: each kind of change once per
// mode, chosen by a piece name pattern (or a spot on the ground), timed. Local reading only, nothing is sent; no test play.
//   node tools/town_edit_check.mjs > output/edit-2026-12-07/town/town_edit.json
import { generateDiorama } from '../src/diorama/generate.js';
import { applyEdit, roomOf } from '../src/diorama/regenerate.js';
import { readEditLocal } from '../src/diorama/editWords.js';

const STAGES = [
  { mode: 'free', text: '駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい' },
  { mode: 'fps', text: '駅と病院とオフィス街と公園がある都会の街全体' },
  { mode: 'athletic', text: '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って' },
];
// [what, pick, sentence]: pick is a piece name pattern, 'room' (a room of a building one walks into), or
// 'ground:<district name pattern>' (the middle of that area, as a click on the ground)
const EDITS = [
  ['kind', /家並み/, 'この建物を学校に'],
  ['kind', /^[^・]+・(入口|店先|駅前口)$/, 'この建物を病院に'],
  ['kind', 'room', 'この部屋を図書室に'],
  ['kind', 'ground:公園|森|裏山|住宅', 'このエリアを森に'],
  ['add', 'ground:広場|駅前|商店', 'ここに森を足して'],
  ['add', 'ground:公園|広場|学校', '噴水を'],
  ['add', 'ground:港|浜|川', '橋をかけて'],
  ['floors', /家並み/, '2階を足して'],
  ['remove', /家並み/, 'この建物を消して空き地に'],
  ['thin', /木/, '木を減らして'],
  ['resize', 'room', 'この部屋を広げて'],
  ['resize', /広場|公園/, 'この広場を大きく'],
  ['move', /家並み/, 'この建物をもっと奥へ'],
  ['turn', /家並み/, '入口を道の方へ'],
  ['look', /家並み/, 'この建物をレンガに'],
  ['look', 'ground:.', 'ここを夜に'],
  ['look', /^[^・]+・(入口|店先|駅前口)$/, '古くして'],
];
const out = [];
for (const st of STAGES) {
  const t0 = Date.now();
  const r = generateDiorama({ text: st.text, mode: st.mode, seed: 7 });
  const genMs = Date.now() - t0;
  const session = { report: r.report, plan: r.plan, request: { text: st.text, mode: st.mode, seed: 7, layout: r.report.layout } };
  const terrain = r.objects.find(o => o.diorama?.kind === 'terrain');
  const sp = r.plan.anchors.spawn;
  const rows = [];
  let serial = 0;
  for (const [what, pick, sentence] of EDITS) {
    let selection, picked;
    if (typeof pick === 'string' && pick.startsWith('ground:')) {
      const re = new RegExp(pick.slice(7));
      const d = (r.plan.districts || []).find(x => re.test(x.name)) || r.plan.districts?.[0];
      selection = { id: terrain.id, point: [d.p[0], d.p[1], d.p[2]] };
      picked = `地面 ${d.name} [${Math.round(d.p[0])},${Math.round(d.p[2])}]`;
    } else {
      const o = pick === 'room' ? r.objects.find(x => !/の(床|家具)$/.test(x.name) && roomOf(r.objects, r.plan, x)?.room.role === 'room')
        : r.objects.filter(x => pick.test(x.name || '')).sort((a, b) => Math.hypot(a.pos[0] - sp[0], a.pos[2] - sp[2]) < 30 ? 1 : Math.hypot(b.pos[0] - sp[0], b.pos[2] - sp[2]) < 30 ? -1 : 0)[0];
      if (!o) { rows.push({ what, sentence, picked: null, ok: false, reason: '選べる部品がない' }); serial++; continue; }
      // a click on a house row lands on one house's wall (the one farthest from the start)
      const walls = /家並み/.test(o.name) ? o.diorama.parts.filter(q => q.s[1] >= 2.5).map(q => [o.pos[0] + q.p[0], o.pos[1] + q.p[1], o.pos[2] + q.p[2]]) : [];
      const far = walls.sort((a, b) => Math.hypot(b[0] - sp[0], b[2] - sp[2]) - Math.hypot(a[0] - sp[0], a[2] - sp[2]))[0];
      const pt = far || [o.pos[0], o.pos[1] - o.size[1] / 2, o.pos[2]];
      selection = { id: o.id, point: pt };
      picked = o.name;
    }
    const t = Date.now();
    let res;
    try { res = applyEdit({ objects: r.objects, session, selection, reading: readEditLocal(sentence), serial: ++serial }); }
    catch (e) { res = { ok: false, reason: `例外: ${e.message}`, stack: e.stack?.split('\n').slice(0, 4).join(' | ') }; }
    const ms = Date.now() - t;
    rows.push({ what, sentence, picked, ok: !!res.ok, ms, summary: res.summary, reason: res.reason, stack: res.stack,
      checks: res.analysis ? `${res.analysis.checks.filter(c => c.ok).length}/${res.analysis.checks.length}` : null });
  }
  out.push({ mode: st.mode, text: st.text, layout: r.report.layout, objects: r.objects.length, genMs,
    checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, rows });
}
console.log(JSON.stringify(out, null, 1));
