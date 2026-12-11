// The goals array is the first JSON array after the checks heading; later review sections add more JSON.
export function firstJsonArray(prompt) {
  const start = prompt.indexOf('】\n[') + 2;
  let depth = 0, quoted = false;
  for (let i = start; i < prompt.length; i++) {
    const c = prompt[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return JSON.parse(prompt.slice(start, i + 1));
  }
  throw new Error('goals array not found');
}
