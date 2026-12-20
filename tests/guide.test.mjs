// (2026-12-20) The how-to page (src/guide): every number points at a measured box of a picture that exists, and the
// page's names stay the editor's own (a renamed button must be renamed here too).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SCENES, ADD_TABLE } from '../src/guide/guideData.js';
import RECTS from '../src/guide/guideRects.json' with { type: 'json' };
import { addableFor } from '../src/diorama/editing.js';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('every mark sits on a measured box of a picture that is in public/guide', () => {
  for (const scene of SCENES) for (const shot of scene.shots) {
    assert.ok(RECTS[shot.shot], `${shot.shot}: no measured boxes`);
    assert.ok(existsSync(new URL(`../public/guide/${shot.shot}.webp`, import.meta.url)), `${shot.shot}.webp`);
    for (const mark of shot.marks) {
      const box = RECTS[shot.shot].rects[mark.key];
      assert.ok(box, `${shot.shot}/${mark.key} (${mark.name}) has no box`);
      assert.ok(box.every(v => v >= 0 && v <= 100), `${shot.shot}/${mark.key} is outside its picture`);
      assert.ok(mark.text.length <= 90, `${mark.name}: keep it to one or two lines`);
    }
  }
});

test('the names of その他の操作 are the toolbar\'s own, and the developer-only check is not on the page', () => {
  const toolbar = read('src/components/TopToolbar.jsx');
  const save = SCENES.find(s => s.id === 'save').shots[0].marks;
  for (const key of ['openFile', 'guide', 'top', 'grid', 'quality', 'cover']) {
    const name = save.find(m => m.key === key).name;
    assert.ok(toolbar.includes(name), `${name} is not on the toolbar`);
  }
  assert.ok(!toolbar.includes('サイズ確認'), 'the size check was taken off');
  assert.ok(!JSON.stringify(SCENES).includes('表示速度'), 'the frame-time check is for development only');
});

test('「＋ 一覧から足す」 table lists the same groups as the editor for each mode', () => {
  const MODE_WORDS = { fps: 'FPS', free: '自由', athletic: 'アスレチック' };
  for (const [mode, word] of Object.entries(MODE_WORDS)) {
    const editor = new Set(addableFor(mode).map(a => a.group));
    const page = new Set(ADD_TABLE.filter(row => row.modes === 'どのモードにも' || row.modes.split('・').includes(word)).flatMap(row => row.groups.map(([g]) => g)));
    assert.deepEqual([...page].sort(), [...editor].sort(), mode);
  }
});
