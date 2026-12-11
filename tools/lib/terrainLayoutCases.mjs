// Independent authored graphs exercise the general generator, without a provider.
const area = (id, name, kind, x, z, y, enclosure = 'open') => ({ id, name, kind, gx: x / 16, gz: z / 16, level: y / 4, width: 10, depth: 10, enclosure });
const link = (from, to, traversal, curve = 0) => ({ from, to, width: 4, enclosure: 'open', ...(traversal ? { traversal } : {}), ...(curve ? { curve } : {}) });

export function terrainLayoutCases() {
  return [
    { id: 'six-metre-terraces', label: '0・2・4・6mの二経路の集落', plan: {
      intent: '入口から2m・4mの踊り場を通って6mの目的広場へ登る。別の経路では低地の中庭と長い坂を通る。',
      foundation: 'terrain', openRailings: true,
      areas: [area('arrival', '低地の入口', 'entry', -24, 24, 0), area('market', '中段の住宅広場', 'courtyard', 0, 24, 2),
        area('landing', '4mの踊り場', 'high', 0, 0, 4), area('destination', '6mの目的広場', 'goal', 24, 0, 6),
        area('garden', '低地の庭', 'courtyard', -24, 0, 0), area('ridge', '西の高台', 'high', -24, -24, 4),
        area('upper', '上段の通り', 'high', 24, -24, 6)],
      connections: [link('arrival', 'market', 'ramp'), link('market', 'landing', 'stairs', 1.5), link('landing', 'destination', 'stairs'),
        link('arrival', 'garden'), link('garden', 'ridge', 'stairs'), link('ridge', 'upper', 'ramp', -2), link('upper', 'destination')],
      buildings: [{ id: 'arrival_house', from: 'arrival', side: 'south', variant: 2, approachLength: 2 },
        { id: 'market_house', from: 'market', side: 'east', variant: 1, approachLength: 2 },
        { id: 'garden_house', from: 'garden', side: 'west', variant: 3, approachLength: 2 }],
      requirements: { minimumRoutes: 2, sightlines: [] }, limitations: ['固定設計による構造検証用。新規AIの指示追従率と対戦バランスは未評価。'],
    } },
    { id: 'bridge-courtyard', label: '高架の上下を通る二経路の中庭', plan: {
      intent: '低地の中庭の近道と、高さ4mの高架を回る経路を持つ。高架下を横切って西の住宅広場へ歩ける。',
      foundation: 'terrain', openRailings: true,
      areas: [area('arrival', '南の入口', 'entry', 0, 24, 0), area('court', '低地の中庭', 'courtyard', 0, 0, 0),
        area('destination', '北の目的広場', 'goal', 0, -24, 0), area('south_deck', '南の高台', 'high', -24, 24, 4),
        area('north_deck', '北の高台', 'high', -24, -24, 4), area('underpass', '高架下の通り', 'passage', -24, 0, 0),
        area('residential', '西の住宅広場', 'courtyard', -48, 0, 0)],
      connections: [link('arrival', 'court'), link('court', 'destination'), link('arrival', 'south_deck', 'ramp'),
        link('south_deck', 'north_deck', undefined, -2), link('north_deck', 'destination', 'stairs'),
        link('court', 'underpass'), link('underpass', 'residential')],
      buildings: [{ id: 'west_house', from: 'residential', side: 'north', variant: 3, approachLength: 2 },
        { id: 'goal_house', from: 'destination', side: 'east', variant: 1, approachLength: 2 }],
      requirements: { minimumRoutes: 2, sightlines: [] }, limitations: ['固定設計による構造検証用。新規AIの指示追従率と対戦バランスは未評価。'],
    } },
  ];
}

export function rotateTerrainPlan(source, turns) {
  const plan = structuredClone(source), sides = ['north', 'east', 'south', 'west'];
  for (let turn = 0; turn < turns; turn++) {
    for (const a of plan.areas) [a.gx, a.gz] = [-a.gz || 0, a.gx || 0];
    for (const building of plan.buildings || []) building.side = sides[(sides.indexOf(building.side) + 1) % 4];
  }
  return plan;
}
