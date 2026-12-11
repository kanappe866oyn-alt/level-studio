export function stackedPlazaPlan() {
  const area = (id, name, kind, x, z, y, width = 8) => ({ id, name, kind, gx: x / 16, gz: z / 16, level: y / 4, width, depth: width, enclosure: 'open' });
  return { intent: '上下に重なる広場を柱と梁で支え、下層の通りと上層の広場を使う。', foundation: 'terrain', openRailings: true,
    areas: [area('entry', '南の入口', 'entry', 0, 24, 0), area('low', '下層の中庭', 'courtyard', 0, 0, 0),
      area('west', '低地の通り', 'room', -24, 0, 0), area('mid', '中段の踊り場', 'room', 24, 24, 2),
      area('east', '東の高台', 'high', 24, 0, 4), area('upper', '柱で支える上段広場', 'high', 0, 0, 4, 12),
      area('goal', '北の目的広場', 'goal', 0, -24, 4)],
    connections: [['entry', 'low'], ['low', 'west'], ['entry', 'mid'], ['mid', 'east'], ['east', 'upper'], ['upper', 'goal']].map(([from, to]) => ({ from, to, width: 4, enclosure: 'open' })),
    requirements: { minimumRoutes: 1, sightlines: [] }, limitations: ['固定設計による構造検証用。新規AIの設計精度と対戦バランスは未評価。'] };
}
