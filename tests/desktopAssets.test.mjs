// (2026-11-27) The desktop exe ships only the files the diorama editor uses (tools/desktop_assets.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MODEL_PATHS } from '../src/diorama/kit.js';
import { shipInDesktop, KEEP_FILES } from '../tools/desktop_assets.mjs';
import { reportMissingAsset, missingAssets, clearMissingAssets } from '../src/core/missingAssets.js';

const sources = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? sources(path.join(dir, e.name)) : /\.(js|jsx)$/.test(e.name) ? [path.join(dir, e.name)] : []);

test('every model the diorama swaps in is listed, and exists in public/', () => {
  const named = new Set();
  for (const file of sources('src/diorama')) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/swap\('([a-z]+\/\d+)'/g)) named.add(m[1]);
    for (const m of text.matchAll(/(?:path|snow): '([a-z]+\/\d+)'/g)) named.add(m[1]);
  }
  assert.ok(named.size >= 10);
  for (const p of named) assert.ok(MODEL_PATHS.includes(p), `${p} is used by the diorama but not in MODEL_PATHS`);
  for (const p of MODEL_PATHS) assert.ok(fs.existsSync(`public/${p}.glb`), `public/${p}.glb`);
});

test('the desktop exe keeps the code, the top page, the licences and the diorama models, and leaves the old models out', () => {
  for (const rel of ['index.html', 'vite.svg', 'dummy.glb', 'assets/index-abc.js', 'images/stage-overview.png', 'images/landing/stage-canal.webp', 'brand/logo-mark-128.webp', 'guide/before.webp', 'fonts/unbounded/OFL.txt', 'favicon.ico', 'manifest.webmanifest', 'licenses/vegetation/LICENSE.txt', 'tree/29.glb', 'prop/153.glb', 'textures/ambientcg/Rock030_Color.jpg', 'textures/ambientcg/LICENSE.txt']) assert.equal(shipInDesktop(rel), true, rel);
  for (const rel of ['tower/4.glb', 'prop/1.glb', 'landmark/1.glb', 'tree/16.glb', 'ground/mat_1.jpg', 'cover/3.glb']) assert.equal(shipInDesktop(rel), false, rel);
  assert.ok(KEEP_FILES.has('tree/46.glb'));
  for (const rel of ['desktop-login.html', 'desktop-login.js', 'privacy.html', 'signin-done.html', 'signin-done.js']) assert.equal(shipInDesktop(rel), false, `${rel} is a web-only page`);
});

test('a missing file is reported once', () => {
  clearMissingAssets();
  reportMissingAsset('/tower/4.glb'); reportMissingAsset('/tower/4.glb'); reportMissingAsset('/cover/2.glb');
  assert.deepEqual(missingAssets(), ['/tower/4.glb', '/cover/2.glb']);
  clearMissingAssets();
});
