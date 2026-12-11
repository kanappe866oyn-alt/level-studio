import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'output/model-expansion-intake';
await mkdir(root, { recursive: true });
const packs = process.argv.includes('--space-only') ? [['space', 'space-kit']] : [['nature', 'nature-kit'], ['suburban', 'city-kit-suburban']];
for (const [pack, slug] of packs) {
  const source = `https://kenney.nl/assets/${slug}`, page = await fetch(source);
  if (!page.ok) throw new Error(`Source unavailable: ${page.status}`);
  const html = await page.text();
  if (!/Creative Commons CC0/.test(html)) throw new Error('Official page did not identify CC0');
  const id = html.match(/data-download-id=['"]([^'"]+)['"]/i)?.[1];
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('No public download identifier');
  const cookies = page.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ');
  const link = await fetch(`https://kenney.nl/download-link/${id}`, { cache: 'no-store', headers: { Referer: source, ...(cookies ? { Cookie: cookies } : {}), 'X-Requested-With': 'XMLHttpRequest' } });
  if (!link.ok) throw new Error(`Download link unavailable: ${link.status}`);
  const data = await link.json();
  if (typeof data.url !== 'string' || !data.url.startsWith('https://')) throw new Error('No secure public download URL');
  const download = await fetch(data.url), bytes = Buffer.from(await download.arrayBuffer());
  if (!download.ok || bytes.length > 60_000_000 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('Response is not a bounded ZIP archive');
  await writeFile(`${root}/${pack}.zip`, bytes);
  await writeFile(`${root}/${pack}.source.json`, JSON.stringify({ source, retrieved: new Date().toISOString(), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), license: 'CC0-1.0', officialPageIdentifiedCC0: true }, null, 2));
  console.log(`${pack}: ${bytes.length} bytes`);
}
