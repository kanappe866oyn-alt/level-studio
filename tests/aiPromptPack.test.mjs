// (2026-12-14, ch.79) The prompt pack: the server (functions/) builds the same Gemini prompts as the page from
// templates, without importing three.js. Every template must give exactly the text the page's own prompt function gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from './helpers/buildReadable.mjs';
import { blueprintPrompt, BLUEPRINT_SCHEMA } from '../src/diorama/ai.js';
import { editPrompt, EDIT_SCHEMA } from '../src/diorama/editWords.js';
import { reviewPrompt, REVIEW_SCHEMA } from '../src/core/reviewPrompt.js';
import { blueprintFromPack, editFromPack, reviewFromPack, PACK_SCHEMAS } from '../src/diorama/aiPromptPack.js';
import { renderPack } from '../tools/build_ai_prompt_pack.mjs';

const PACK_FILE = 'src/diorama/aiPromptPack.js';
const TEXTS = ['森の中の砦', '城と町\nを作って', ''];

test('blueprint matches', () => {
  for (const t of TEXTS) {
    for (const m of ['auto', 'fps', 'free', 'athletic', undefined]) {
      assert.equal(blueprintFromPack(t, m), blueprintPrompt(t, { mode: m }), `text ${JSON.stringify(t)} mode ${m}`);
    }
  }
  // the page sends no mode and 'auto' alike: both are the pack's auto path
  assert.equal(blueprintPrompt('砦', { mode: undefined }), blueprintPrompt('砦', { mode: 'auto' }));
});

test('edit matches', () => {
  for (const t of [...TEXTS, '噴水を足して']) {
    for (const o of [{}, { selected: '学校' }, { selected: '学校', unitHint: '建物' }]) {
      assert.equal(editFromPack(t, o), editPrompt(t, o), `text ${JSON.stringify(t)} ${JSON.stringify(o)}`);
    }
  }
});

test('review matches', () => {
  const x = { mode: 'combat', rationaleJson: '{"overall_intent":"a"}', sceneJson: '[{"id":1}]' };
  assert.equal(reviewFromPack(x), reviewPrompt(x));
});

test('schemas match', () => {
  assert.deepEqual(PACK_SCHEMAS.blueprint, BLUEPRINT_SCHEMA);
  assert.deepEqual(PACK_SCHEMAS.edit, EDIT_SCHEMA);
  assert.deepEqual(PACK_SCHEMAS.review, REVIEW_SCHEMA);
});

test('fill is single-pass and literal', () => {
  const t = '{{SCENE}} $& $1 {{TEXT}}';
  const count = (s, part) => s.split(part).length - 1;
  for (const out of [blueprintFromPack(t, 'auto'), blueprintFromPack(t, 'fps'), editFromPack(t, {}), editFromPack(t, { selected: t, unitHint: '建物' })]) {
    assert.ok(out.includes(`「${t}」`), 'the text is inserted verbatim');
  }
  assert.equal(count(blueprintFromPack(t, 'auto'), t), 1);
  assert.equal(count(editFromPack(t, {}), t), 1);
  assert.equal(blueprintFromPack(t, 'auto'), blueprintPrompt(t, { mode: 'auto' }));
  assert.equal(editFromPack(t, { selected: t, unitHint: t }), editPrompt(t, { selected: t, unitHint: t }));
  const r = { mode: t, rationaleJson: t, sceneJson: t };
  assert.equal(reviewFromPack(r), reviewPrompt(r));
});

test('pack file is fresh', () => {
  // git on Windows (core.autocrlf) may check the file out with CRLF line ends; the text is the same
  assert.equal(fs.readFileSync(PACK_FILE, 'utf8').replace(/\r\n/g, '\n'), renderPack());
});

test('pack is small and standalone', async () => {
  const src = fs.readFileSync(PACK_FILE, 'utf8');
  assert.doesNotMatch(src, /\bimport\b/);
  // charset utf8: the Japanese text counted as its own bytes (esbuild's default writes each character as an escape,
  // about 1.5 times larger, 71 KB on 2026-12-14; the prompt text itself is about 32 KB)
  const out = await build({ entryPoints: [PACK_FILE], bundle: true, write: false, format: 'esm', minify: true, charset: 'utf8', logLevel: 'silent' });
  const size = out.outputFiles[0].contents.length;
  assert.ok(size < 60 * 1024, `bundle is ${size} bytes`);
});
