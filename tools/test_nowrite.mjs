// (2026-11-24, docs chapter 48) all tests, with the files they write sent to a temporary folder instead of <repo>/output
// (tests/support/redirectOutput.mjs), and the run's output kept in a log.
//   node tools/test_nowrite.mjs [LOG=<file>]      (npm run test:nowrite)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'level-studio-test-output-'));
const log = process.env.LOG ? path.resolve(process.env.LOG) : null;
const out = log ? fs.createWriteStream(log) : null;
const started = new Date();
const child = spawn(process.execPath, ['--import', './tests/support/redirectOutput.mjs', '--test', '--test-concurrency=4', 'tests/*.test.mjs'], { env: { ...process.env, TEST_OUTPUT_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
const head = `# ${started.toISOString()} node ${process.version}, files written by tests go to ${dir}\n`;
process.stdout.write(head); out?.write(head);
for (const s of [child.stdout, child.stderr]) s.on('data', d => { process.stdout.write(d); out?.write(d); });
child.on('close', code => { const tail = `# exit ${code}, ${((Date.now() - started) / 1000).toFixed(0)} s\n`; process.stdout.write(tail); out?.end(tail); process.exitCode = code; });
