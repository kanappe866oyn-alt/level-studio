import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = 'output/model-library-intake';
await mkdir(root, { recursive: true });
for (const [pack, slug] of [['furniture', 'furniture-kit'], ['factory', 'factory-kit']]) {
  const source = `https://kenney.nl/assets/${slug}`, page = await fetch(source);
  if (!page.ok) throw new Error(`Source unavailable: ${page.status}`);
  const html = await page.text(), id = html.match(/data-download-id=['"]([^'"]+)['"]/i)?.[1];
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error('No public download identifier');
  const cookies = page.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ');
  const link = await fetch(`https://kenney.nl/download-link/${id}`, { cache: 'no-store', headers: { Referer: source, ...(cookies ? { Cookie: cookies } : {}), 'X-Requested-With': 'XMLHttpRequest' } });
  if (!link.ok) throw new Error(`Download link unavailable: ${link.status}`);
  const data = await link.json(), url = data.url;
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('No secure public download URL');
  const download = await fetch(url), bytes = Buffer.from(await download.arrayBuffer());
  if (!download.ok || bytes.length > 60_000_000 || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('Response is not a bounded ZIP archive');
  await writeFile(`${root}/${pack}.zip`, bytes);
  await writeFile(`${root}/${pack}.source.json`, JSON.stringify({ source, retrieved: new Date().toISOString(), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  console.log(`${pack}: ${bytes.length} bytes`);
}
