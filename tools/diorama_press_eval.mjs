// The press yardstick for both readings (2026-11-23, docs chapter 47): from the files of one run of
// tools/diorama_skeleton_eval.mjs with FIVE=1 PRESSES=1 and REUSE=<saved AI readings> (0 AI calls), per mode:
//   apart       the requests whose 5 builds (first + 4 presses of 「別の配置で作る」) are all different skeletons
//   sameType    the requests whose 5 builds are all the same fixed type (a press that changes nothing but the seed)
//   leftInside  the requests whose first build is a room type and a press is not (the inside turned into a town)
//   ms          the slowest assembled build and the slowest type build of the run (the time rule: assembled <= type)
//   checks      builds that pass every check / all builds, and builds with a repair
//   node tools/diorama_press_eval.mjs <dir>     (reads <dir>/local.json and <dir>/ai.json, writes <dir>/press.md)
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || 'output/final-2026-11-23/s3-ai');
const ROOM = new Set(['indoor', 'mansion', 'rooms']);
//   fidelity    (2026-11-24, docs chapter 48) the requests a press of which kept less of the request than the first build
//               (fidelity met + half the partly kept), the presses that took another layout to keep it, and the items kept
const lines = ['| 読み取り | モード | 5回とも違う | 5回とも同じ型 | 屋内→屋外 | 反映が下がった | 反映のため替えた押す | 反映（最初・押す4回の合計） | 組み立ての最長 | 型の最長 | 検査 | 補修 |', '|---|---|---|---|---|---|---|---|---|---|---|---|'];
const out = {};
for (const reading of ['local', 'ai']) {
  const f = path.join(dir, `${reading}.json`);
  if (!fs.existsSync(f)) continue;
  const rows = JSON.parse(fs.readFileSync(f, 'utf8')).rows.filter(r => !r.failed && r.five);
  for (const mode of ['free', 'fps', 'athletic', 'all']) {
    const rs = rows.filter(r => mode === 'all' || r.mode === mode);
    const ms = kind => Math.max(0, ...rs.flatMap(r => (r.five.msList || []).filter((_, i) => (r.five.builts || [])[i] === kind)));
    const all = rs.flatMap(r => r.five.checks || []);
    const s = {
      apart: `${rs.filter(r => r.five.apart).length}/${rs.length}`,
      sameType: rs.filter(r => new Set(r.five.layouts).size === 1 && r.five.layouts[0] !== 'assembled').length,
      leftInside: rs.filter(r => ROOM.has(r.five.layouts[0]) && r.five.layouts.some(l => !ROOM.has(l))).length,
      msAssembled: ms('assembled'), msType: ms('type'),
      fidDrop: rs.filter(r => (r.five.fids || []).some(f => f < r.five.fids[0])).length,
      kept: rs.flatMap(r => r.five.kept || []).filter(Boolean).length,
      fid: `${rs.reduce((n, r) => n + (r.five.fids?.[0] || 0), 0)}・${rs.reduce((n, r) => n + (r.five.fids || []).slice(1).reduce((a, b) => a + b, 0), 0)}（4倍なら ${4 * rs.reduce((n, r) => n + (r.five.fids?.[0] || 0), 0)}）`,
      checks: `${all.filter(Boolean).length}/${all.length}`, repairs: rs.flatMap(r => r.five.repairs || []).filter(n => n > 0).length,
    };
    out[`${reading}.${mode}`] = s;
    lines.push(`| ${reading === 'ai' ? 'AI（保存した読み取り）' : '手元'} | ${mode} | ${s.apart} | ${s.sameType} | ${s.leftInside} | ${s.fidDrop} | ${s.kept} | ${s.fid} | ${s.msAssembled}ms | ${s.msType}ms | ${s.checks} | ${s.repairs} |`);
  }
}
fs.writeFileSync(path.join(dir, 'press.md'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(dir, 'press.json'), JSON.stringify(out, null, 1));
console.log(lines.join('\n'));
