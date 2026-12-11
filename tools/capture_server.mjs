// A tiny localhost-only receiver, used while checking the editor in a browser: the page posts the stage it holds,
// and the file is written next to the other records. Nothing leaves the machine; it listens on 127.0.0.1 only.
//   node tools/capture_server.mjs [--port=5199] [--dir=output/finish-2026-11-07/live]
import http from 'node:http';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
const arg = (n, d) => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const port = Number(arg('port', 5199)), dir = arg('dir', 'output/finish-2026-11-07/live');
await mkdir(dir, { recursive: true });
http.createServer((req, res) => {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end(); }
  if (req.method === 'GET' && req.url.startsWith('/project')) {
    // The stage held in a captured autosave, as a project file the editor can import.
    const file = new URL(req.url, 'http://x').searchParams.get('name') || '';
    if (!/^[a-z0-9_.-]{1,80}$/i.test(file)) { res.writeHead(400, headers); return res.end('bad'); }
    readFile(path.join(dir, file), 'utf8').then(text => { const j = JSON.parse(text); res.writeHead(200, { ...headers, 'Content-Type': 'application/json' }); res.end(JSON.stringify(j.drafts?.[0]?.project || j)); }).catch(() => { res.writeHead(404, headers); res.end('missing'); });
    return;
  }
  if (req.method === 'GET' && req.url.startsWith('/helper.js')) { readFile('tools/ui_helper.js').then(text => { res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }); res.end(text); }); return; }
  const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
  if (req.method !== 'POST' || !/^[a-z0-9_.-]{1,80}$/i.test(name)) { res.writeHead(400, headers); return res.end('bad'); }
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', async () => {
    const body = Buffer.concat(chunks);
    // Base64 payloads (binary files) are sent as ?encoding=base64.
    const data = new URL(req.url, 'http://x').searchParams.get('encoding') === 'base64' ? Buffer.from(body.toString(), 'base64') : body;
    await writeFile(path.join(dir, name), data);
    res.writeHead(200, headers); res.end(JSON.stringify({ saved: name, bytes: data.length }));
  });
}).listen(port, '127.0.0.1', () => console.log(`capture server on 127.0.0.1:${port} -> ${dir}`));
