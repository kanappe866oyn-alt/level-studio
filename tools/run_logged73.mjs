// Preserve native UTF-8 logs even if an interactive session is interrupted.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const [label, ...args] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(label || '') || !args.length) throw new Error('label and node arguments required');
const out = fs.createWriteStream(`output/variety-2026-12-10/logs/${label}.log`, { flags: 'wx' });
const start = Date.now();
const child = spawn(process.execPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
out.write(`# child_pid ${child.pid}, started ${new Date().toISOString()}\n`);
for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { out.write(bytes); process.stdout.write(bytes); });
child.on('close', code => { const result = `\n# exit ${code}, seconds ${(Date.now()-start)/1000}\n`; out.end(result); process.stdout.write(result); process.exitCode = code; });
