// (2026-11-24, docs chapter 48) Runs the tests without writing into the repository: loaded with
// `node --import ./tests/support/redirectOutput.mjs` (npm run test:nowrite, tools/test_nowrite.mjs). Every file a test
// writes under <repo>/output goes to TEST_OUTPUT_DIR instead; a read looks there first, then in <repo>/output (the
// saved inputs some tests read), so tests that read what another test wrote still read the fresh file.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const repoOutput = path.resolve(fileURLToPath(new URL('../../output', import.meta.url)));
const target = process.env.TEST_OUTPUT_DIR ? path.resolve(process.env.TEST_OUTPUT_DIR) : null;
const asPath = p => (p instanceof URL ? fileURLToPath(p) : typeof p === 'string' ? p : null);
const inOutput = p => { const s = asPath(p); if (!s) return null; const abs = path.resolve(s); return abs === repoOutput || abs.startsWith(repoOutput + path.sep) ? abs : null; };
const moved = abs => path.join(target, path.relative(repoOutput, abs));
const forWrite = p => { const abs = inOutput(p); if (!abs) return p; const to = moved(abs); fs.mkdirSync(path.dirname(to), { recursive: true }); return to; };
const forRead = p => { const abs = inOutput(p); if (!abs) return p; const to = moved(abs); return original.existsSync(to) ? to : p; };

const original = { existsSync: fs.existsSync, mkdirSync: fs.mkdirSync };
if (target) {
  fs.mkdirSync(target, { recursive: true });
  for (const name of ['writeFileSync', 'appendFileSync', 'copyFileSync']) {
    const f = fs[name];
    fs[name] = name === 'copyFileSync' ? (a, b, ...r) => f.call(fs, forRead(a), forWrite(b), ...r) : (p, ...r) => f.call(fs, forWrite(p), ...r);
  }
  for (const name of ['readFileSync', 'existsSync', 'statSync', 'readdirSync']) { const f = fs[name]; fs[name] = (p, ...r) => f.call(fs, forRead(p), ...r); }
  fs.mkdirSync = (p, ...r) => { const abs = inOutput(p); return original.mkdirSync.call(fs, abs ? moved(abs) : p, ...r); };
  for (const name of ['writeFile', 'mkdir', 'readFile']) {
    const f = fs.promises[name];
    fs.promises[name] = name === 'readFile' ? (p, ...r) => f.call(fs.promises, forRead(p), ...r) : name === 'mkdir' ? (p, ...r) => { const abs = inOutput(p); return f.call(fs.promises, abs ? moved(abs) : p, ...r); } : (p, ...r) => f.call(fs.promises, forWrite(p), ...r);
  }
  syncBuiltinESMExports();
}
