// (2026-12-18, final UI round) the owner's rule: few words, plain names, nothing the user does not need on screen
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const visible = text => text.split('\n').filter(l => !/^\s*(\/\/|\{?\/\*)/.test(l)).join('\n');

test('the sentence box has no AI設定 button, no stage-print record line and no shelf counts', () => {
  const panel = visible(src('src/components/DioramaPanel.jsx'));
  assert.doesNotMatch(panel, />AI設定</);
  assert.doesNotMatch(panel, /記録を消す|前に作ったステージと比べて|使う数|棚/);
  assert.match(panel, /モデル一覧のモデルを使って作る/);
});

test('the stage card shows no seed and no reading badge', () => {
  const panel = visible(src('src/components/DioramaPanel.jsx'));
  assert.doesNotMatch(panel, /seed \{|読み取り：|dr-seed|生成 \{report\.ms\}ms/);
});

test('AI settings open from the my page, and nowhere in the sentence box', () => {
  assert.match(src('src/components/MyPage.jsx'), /onOpenAISettings && <button[^>]*>\{MY_PAGE_TEXT\.aiSettings\}/);
  assert.doesNotMatch(visible(src('src/App.jsx')).match(/<DioramaGenerator[\s\S]*?\/>\}/)[0], /onOpenAISettings/);
});

test('the model panel says モデル一覧, not 棚, and has no sample credits', () => {
  const panel = visible(src('src/components/DioramaModelImport.jsx'));
  assert.doesNotMatch(panel, /棚|札|Quaternius|Kenney|見本/);
  assert.match(panel, /モデル一覧に入れる/);
});

test('the inspector speaks Japanese and turns in degrees', () => {
  const side = visible(src('src/components/SidebarRight.jsx'));
  assert.doesNotMatch(side, /ラジアン|Semantic Role|Colors \(|>Position<|>Rotation<|>Size<|Blender/);
  assert.match(side, /向き（度）/);
  assert.match(side, /\* Math\.PI \/ 180/);
});

test('a building\'s parts fold into one group in the part list (3 or more in a row)', async () => {
  const { partGroups } = await import('../src/core/partGroups.js');
  const o = (id, name) => ({ id, name });
  const g = partGroups([o(1, '町の地面'), o(2, 'カフェ・入口'), o(3, 'カフェ・客席'), o(4, 'カフェ・屋根'), o(5, '家・玄関'), o(6, '家・居間'), o(7, 'スタート')]);
  assert.deepEqual(g.map(x => [x.name, x.items.map(i => i.id)]), [['', [1]], ['カフェ', [2, 3, 4]], ['', [5]], ['', [6]], ['', [7]]]);
  assert.deepEqual(partGroups([o(1, 'a・b'), o(2, 'a・c'), o(3, 'a・d')], false).map(x => x.name), ['', '', '']);
});
