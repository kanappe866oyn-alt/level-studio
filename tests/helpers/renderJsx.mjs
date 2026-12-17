// (2026-12-15, ch.80) Renders a component file to HTML in node --test: esbuild bundles the .jsx together with React and
// react-dom/server (one React, so hooks work), CSS imports are dropped, and the bundle is loaded from a temp file.
// Effects do not run in a server render, so a component is rendered in the state its props give it.
import { build } from './buildReadable.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);

/** → render(exportName, props) → HTML string, for the exports of `file` (relative to the repo; 'default' for the default). */
export async function loadComponents(file) {
  const out = await build({
    stdin: {
      contents: `export { renderToStaticMarkup } from 'react-dom/server'; export { createElement } from 'react'; import * as M from './${file}'; export { M };`,
      resolveDir: ROOT, loader: 'jsx',
    },
    bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic', loader: { '.css': 'empty', '.js': 'jsx' },
    define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent',
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-jsx-'));
  const target = path.join(dir, 'bundle.cjs');
  fs.writeFileSync(target, out.outputFiles[0].contents);
  const bundle = require(target);
  fs.rmSync(dir, { recursive: true, force: true });
  return (name, props = {}) => bundle.renderToStaticMarkup(bundle.createElement(bundle.M[name], props));
}
