// (2026-12-18) runs of parts named 「建物・部屋」 with the same building become one group (3 or more parts)
export function partGroups(objects, on = true) {
  const out = [];
  for (const obj of objects) {
    const name = on && typeof obj.name === 'string' && obj.name.includes('・') ? obj.name.split('・')[0] : '';
    const last = out[out.length - 1];
    if (name && last && last.name === name) last.items.push(obj);
    else out.push({ name, items: [obj] });
  }
  return out.flatMap(g => (g.name && g.items.length < 3 ? g.items.map(o => ({ name: '', items: [o] })) : [g]));
}
