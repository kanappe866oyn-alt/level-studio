// Offline check of how the existing readers handle natural wording (tools/natural_wording_cases.mjs). No stage is generated and no AI
// request is made: only the readers that run without one are observed — the feeling table, the model-candidate selection, the
// literal-condition reader, the spatial reader and the density gate. What the AI reading adds (designGoals, unsupported, strategy) is
// NOT observed here; a line in the report says so for every request. Run: node tools/audit_natural_wording.mjs [--json] [--set=improve|heldout] [--n=3]
import ASSETS from '../src/assets.json' with {type: 'json'};
import {conceptsInText} from '../src/core/sensibility.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {explicitGenerationRequirements} from '../src/core/generationFidelity.js';
import {readSpatialRequest} from '../src/core/spatialRequest.js';
import {compositionDevelopmentRequested} from '../src/core/compositionDevelopment.js';
import {needsFeelingRead} from '../src/core/requestFeelings.js';
import {CASES} from './natural_wording_cases.mjs';

// The unsupported-play reader may not exist yet (the baseline run before it was added): then nothing is detected.
const unsupportedPlayFeatures = await import('../src/core/unsupportedPlay.js').then(m => m.unsupportedPlayFeatures, () => () => []);
const roles = ASSETS.MODE_CONFIG.free.roles;
const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1];
const json = process.argv.includes('--json');
const only = arg('n') ? Number(arg('n')) : null, setName = arg('set');

export function observe(request) {
  const found = conceptsInText(request);
  const withLayer = selectModelContext(request, {roles}), without = selectModelContext(request, {roles, feeling: false});
  const labels = selection => selection.models.map(m => m.label);
  const spatial = (() => { try { const r = readSpatialRequest(request); return {conditions: r.conditions.map(c => `${c.kind}:${c.evidence}`), notes: r.notes}; } catch (e) { return {error: e.message}; } })();
  return {
    invoked: [...found.invoked].map(([id, w]) => `${id}${w < 1 ? `(${w})` : ''}`), excluded: [...found.excluded],
    needsFeelingRead: needsFeelingRead(request),
    requirements: explicitGenerationRequirements(request, 'free').map(r => `${r.kind}/${r.role}${r.comparison === 'exact' ? '=' : r.comparison === 'atLeast' ? '>=' : '<='}${r.value}`),
    spatial, development: compositionDevelopmentRequested(request),
    unsupported: unsupportedPlayFeatures(request).map(u => u.feature),
    models: labels(withLayer), modelsWithoutLayer: labels(without), excludedByLayer: without.models.filter(m => !withLayer.models.some(x => x.key === m.key)).map(m => m.label),
    selectionMode: withLayer.selectionMode, excludedCount: withLayer.excludedCount,
  };
}

export function judge(c, o) {
  const w = c.want || {}, problems = [], ok = [];
  const has = id => o.invoked.some(x => x.startsWith(id));
  for (const id of w.concepts || []) (has(id) ? ok : problems).push(has(id) ? `読めた概念 ${id}` : `概念 ${id} を読めていない`);
  for (const id of w.notConcepts || []) if (has(id)) problems.push(`概念 ${id} を望みとして読んでしまった(誤読)`);
  for (const id of w.excluded || []) (o.excluded.includes(id) ? ok : problems).push(o.excluded.includes(id) ? `禁止として読めた概念 ${id}` : `概念 ${id} を禁止として読めていない`);
  if (w.fit) { const n = o.models.filter(l => w.fit.pattern.test(l)).length; (n >= w.fit.min ? ok : problems).push(`候補の適合 ${n}/${w.fit.min}`); }
  if (w.avoid) { const bad = o.models.filter(l => w.avoid.pattern.test(l)); (bad.length ? problems : ok).push(bad.length ? `避けたい候補が入った: ${bad.slice(0, 5).join('、')}` : '避けたい候補なし'); }
  for (const [kind, role, value] of w.requirements || []) { const hit = o.requirements.some(r => r.startsWith(`${kind}/${role}=`) && Number(r.split('=')[1]) === value); (hit ? ok : problems).push(hit ? `条件 ${kind}/${role}=${value}` : `条件 ${kind}/${role}=${value} を拾えていない`); }
  for (const [kind, role] of w.noRequirement || []) { const bad = o.requirements.filter(r => r.startsWith(`${kind}/${role}`)); (bad.length ? problems : ok).push(bad.length ? `否定・度合いが硬い条件になった: ${bad.join(',')}` : `硬い条件にならず ${kind}/${role}`); }
  for (const f of w.unsupported || []) { const hit = o.unsupported.length > 0; (hit ? ok : problems).push(hit ? `未対応として記録できる(${o.unsupported.join('、')})` : `未対応機能(${f})を決定的には拾えない`); }
  return {problems, ok};
}

if (process.argv[1] && process.argv[1].endsWith('audit_natural_wording.mjs')) {
  const rows = CASES.filter(c => (!only || c.n === only) && (!setName || c.set === setName)).map(c => { const o = observe(c.request); return {n: c.n, set: c.set, request: c.request, axes: c.axes, observed: o, judged: judge(c, o)}; });
  if (json) console.log(JSON.stringify(rows, null, 1));
  else for (const r of rows) {
    const o = r.observed;
    console.log(`\n#${r.n} [${r.set}] ${r.request}\n  軸: ${r.axes.join(' ')}`);
    console.log(`  概念: 望み[${o.invoked.join(' ')}] 禁止[${o.excluded.join(' ')}] / AIへの感性補助が必要: ${o.needsFeelingRead ? 'はい' : 'いいえ'}`);
    console.log(`  条件: ${o.requirements.join(' ') || 'なし'} / 空間: ${o.spatial.conditions?.join(' | ') || 'なし'}${o.spatial.notes?.length ? ' 注:' + o.spatial.notes.join(' | ') : ''} / 作り込み要求: ${o.development ? 'はい' : 'いいえ'} / 未対応の検出: ${o.unsupported.join('、') || 'なし'}`);
    console.log(`  候補(${o.selectionMode}, 除外${o.excludedCount}): ${o.models.join('、')}`);
    if (o.excludedByLayer.length) console.log(`  感性層で候補から外れた: ${o.excludedByLayer.join('、')}`);
    for (const p of r.judged.problems) console.log(`  × ${p}`);
    for (const p of r.judged.ok) console.log(`  ○ ${p}`);
    console.log('  ※ AIが読む designGoals / unsupported / spatialStrategy はこの確認では観察していません');
  }
}
