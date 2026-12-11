// (2026-12-10, docs chapter 71) The saved stages and pictures' data the tests compare with, kept in git.
// They lived in output/ (not in git) and five tests failed when output/ was emptied on 2026-12-09. A copy of every file a
// test reads is in tests/fixtures/out/<name>.gz (gzipped: about 100 MB of JSON is 14 MB); fixture('output/<name>') unpacks
// it once into the system's temp folder and gives that path, so a test reads it as it read output/<name> before.
// Only reads go through here: what a test writes still goes to output/ (or, with npm run test:nowrite, to a temp folder).
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const CACHE = join(tmpdir(), 'level-studio-test-fixtures');

const own = rel => {
  const r = String(rel).replace(/\\/g, '/').replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
  if (!r.startsWith('output/')) throw new Error(`fixture: ${rel} is not a file of output/`);
  return r.slice('output/'.length);
};

function unpack(name) {
  const gz = join(ROOT, 'out', `${name}.gz`), to = join(CACHE, name);
  if (!existsSync(gz)) return null;
  if (!existsSync(to) || statSync(to).mtimeMs < statSync(gz).mtimeMs) {
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, gunzipSync(readFileSync(gz)));
  }
  return to;
}

// fixture('output/front-gardens-8.json') → the unpacked copy's path. A folder (output/all-family-screens) is unpacked whole.
// A name with no copy gives the path it would have, so the test fails (or skips) as it would with the file missing.
export function fixture(rel) {
  const name = own(rel);
  const dir = join(ROOT, 'out', name);
  if (existsSync(dir) && statSync(dir).isDirectory()) {
    const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
    for (const f of walk(dir)) if (f.endsWith('.gz')) unpack(relative(join(ROOT, 'out'), f).slice(0, -3).replace(/\\/g, '/'));
    mkdirSync(join(CACHE, name), { recursive: true });
    return join(CACHE, name);
  }
  return unpack(name) || join(CACHE, name);
}

// a saved file that came from the real AI and is lost (it cannot be made again without calling the AI): the test is
// skipped with this reason
export const hasFixture = rel => existsSync(join(ROOT, 'out', `${own(rel)}.gz`));
