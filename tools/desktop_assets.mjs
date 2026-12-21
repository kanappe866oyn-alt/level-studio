// (2026-11-27) Which files of the built app (dist/) go into the desktop exe. The diorama generator draws its stages
// from code and uses only a few GLB trees (src/diorama/kit.js MODEL_PATHS); the other models and pictures in public/
// belong to the old model-placing generator (removed from the screen in 93f01ba) and stay in the repository for its
// tests and for opening old saved stages in the browser. A stage that still names one of them draws a box and the
// editor says so (src/core/missingAssets.js).
//   node tools/desktop_assets.mjs [dist]   prints what would be left out and kept
import fs from 'node:fs';
import path from 'node:path';
import { MODEL_PATHS } from '../src/diorama/kit.js';

// top-level folders of dist/ that are always shipped whole (code, the top page pictures, licence records, and since
// docs chapter 64 the logo / icons and the one web font with its licence)
const KEEP_DIRS = new Set(['assets', 'images', 'licenses', 'brand', 'fonts', 'guide']); // + the how-to page's pictures (2026-12-20)
// single files outside those folders that the app needs: the person for scale (人型モデル), and the diorama's trees
export const KEEP_FILES = new Set(['dummy.glb', ...MODEL_PATHS.map(p => `${p}.glb`)]);

// relative path inside dist/ (forward slashes) -> ship it?
// (ch.78) pages only the website serves (the exe opens them on level-studio.pages.dev in the browser)
// (2026-12-22) + the page the small Microsoft sign-in window ends on
const WEB_ONLY = new Set(['desktop-login.html', 'desktop-login.js', 'privacy.html', 'signin-done.html', 'signin-done.js']);

export function shipInDesktop(rel) {
  if (WEB_ONLY.has(rel)) return false;
  const parts = rel.split('/');
  if (parts.length === 1) return true; // index.html, vite.svg, dummy.glb ...
  if (KEEP_DIRS.has(parts[0])) return true;
  // (2026-11-28, docs chapter 54) the texture finish photos (ambientCG, 512 px)
  if (parts[0] === 'textures' && parts[1] === 'ambientcg') return true;
  // (2026-12-01, docs chapter 58) the MegaKit bark picture (Quaternius, CC0, 512 px)
  if (parts[0] === 'textures' && parts[1] === 'megakit') return true;
  return KEEP_FILES.has(rel);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const dist = path.resolve(process.argv[2] || 'dist');
  const kept = [], left = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else { const rel = path.relative(dist, p).split(path.sep).join('/'); (shipInDesktop(rel) ? kept : left).push([rel, fs.statSync(p).size]); } } })(dist);
  const mb = list => (list.reduce((s, [, b]) => s + b, 0) / 1e6).toFixed(1);
  console.log(JSON.stringify({ kept: kept.length, keptMB: mb(kept), leftOut: left.length, leftOutMB: mb(left), keptModels: kept.filter(([r]) => r.endsWith('.glb')).map(([r]) => r) }, null, 1));
}
