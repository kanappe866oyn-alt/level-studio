import { selectModelCandidates } from './modelSelectionContext.js';
import { getModelInfo } from './modelLibrary.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

// Evidence for semantic review, not a new source of mandatory object counts.
// A noun can describe a view, an alternative, or an example; the reviewer must
// still read its sentence. Generic role=plant does not prove a fern is present.
export function describeRequestedModelCoverage(request, objects) {
  const groups = selectModelCandidates(request, { maxFamilies: 128, maxModelsPerFamily: 256 });
  const native = objects.filter(o => !o.customModelUrl && !isGeneratedPrimitive(o)).map(o => ({ id: o.id, key: `${o.role}/${o.variant || 1}`, info: getModelInfo(o.role, o.variant || 1) })).filter(o => o.info);
  const terms = new Map();
  for (const group of groups) for (const term of group.matchedTerms) {
    if (!terms.has(term)) terms.set(term, { term, families: new Set(), candidateKeys: new Set() });
    const record = terms.get(term); record.families.add(group.family);
    for (const c of group.candidates) record.candidateKeys.add(`${c.role}/${c.variant}`);
  }
  return {
    measurement: '本文の肯定的なモデル名・一般名と実物の候補の照合。候補数は要求数ではない。名詞だけでは必須と断定せず、元の文で必須/選択肢/眺める対象/禁止を判断する。未検出を自動不合格にしない。草やシダ等を組み合わせる明示指示では、同じplant役割の花や低木だけを根拠に達成としない。部材で作った表現・非収録形状はこの表では未判定。',
    terms: [...terms.values()].map(r => ({ term: r.term, families: [...r.families], matchingObjects: native.filter(o => r.candidateKeys.has(o.key)).map(({ id, key, info }) => ({ id, key, label: info.label })) })),
  };
}
