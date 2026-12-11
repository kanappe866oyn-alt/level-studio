import { planStairConnection, applyStairConnection } from './stairConnection.js';

// The kinds of connection the editor can place, one entry each. A person's proposal and the AI's JSON both go through here, so a new kind
// (a ramp, a road to an entrance) is one more entry with its own planner; nothing else in the editor or the generation changes.
// Every planner takes (objects, spec, options) and returns { ok, parts, summary, checks, issues }, with the same checks as the stair
// (heights meet, width, nothing in the way, walked up and down), and every parts[] entry is an ordinary object with its own XYZ.
export const CONNECTION_KINDS = {
  stairs: { label: '階段', plan: planStairConnection, apply: applyStairConnection },
};

const unsupported = kind => ({ ok: false, issues: [`接続の種類「${kind}」は未対応です（現在: ${Object.keys(CONNECTION_KINDS).join('・')}）。`], checks: [] });

export const planConnection = (objects, spec, options) => {
  const kind = CONNECTION_KINDS[spec?.kind || 'stairs'];
  return kind ? kind.plan(objects, spec, options) : unsupported(spec?.kind);
};
export const applyConnection = (objects, spec, options) => {
  const kind = CONNECTION_KINDS[spec?.kind || 'stairs'];
  return kind ? kind.apply(objects, spec, options) : { objects, plan: unsupported(spec?.kind), changes: [], applied: false };
};
