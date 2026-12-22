// (2026-12-22) School gallery polish round (docs ch.93): title-only works, the try link in the project file, the walk's
// loading line, list races and retries, the desktop picture cache, focus, early stops, invisible characters, my page hint.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadComponents } from './helpers/renderJsx.mjs';
import {
  publishSentence, publishTitle, openForWalk, stoppedEarly, hasOwnSentence, galleryOriginFrom, tryOrigin, PLAY_ONLY_TEXT, PUBLISH_TEXT, EARLY_STOP_MS,
} from '../src/gallery/playOnly.js';
import {
  getGalleryState, setGalleryState, resetGalleryState, setDesktopThumb, getDesktopThumb, desktopThumbCount, THUMB_CACHE_MAX,
} from '../src/gallery/galleryState.js';
import { GALLERY_TEXT } from '../src/gallery/galleryText.js';
import { GALLERY_MESSAGES } from '../src/core/galleryCloud.js';
import { createDraftSnapshot } from '../src/core/draftStorage.js';
import { focusOpener } from '../src/gallery/galleryFocus.js';

const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const page = await loadComponents('src/gallery/GalleryPage.jsx');
const noop = () => {};
const ITEM = { id: 'g1', title: '雪の町を歩く', sentence: '雪の町を散歩', sentenceKey: 'k1', hasSentence: true, nickname: 'ゆき', walks: 1, sameCount: 2, mine: false, createdAt: 1, updatedAt: 5 };
const TITLE_ONLY = { ...ITEM, id: 'g2', title: '手で組んだ城', sentence: '手で組んだ城', sentenceKey: 'own', hasSentence: false, sameCount: 3 };
const list = (over = {}) => ({ status: 'ready', code: null, school: { label: 'x.ac.jp' }, admin: false, items: [ITEM], next: null, ...over });
const view = (over = {}) => page('GalleryView', {
  list: list(), sentence: null, schools: null, school: '', message: '', backLabel: '戻る',
  thumbFor: () => null, onBack: noop, onWalk: noop, onTry: noop, onOpenSame: noop, onAll: noop,
  onRemove: noop, onAdminRemove: noop, onPickSchool: noop, onRetry: noop, ...over,
});
const menu = over => page('CardMenu', { item: { ...TITLE_ONLY, ...over.item }, admin: !!over.admin, open: true, onToggle: noop, onTry: noop, onRemove: noop, onAdminRemove: noop });

test('1 title-only work: the card shows the title only, no 「同じ1文」, no 「この1文で作ってみる」', () => {
  const html = view({ list: list({ items: [TITLE_ONLY] }) });
  assert.ok(html.includes('手で組んだ城'));
  assert.ok(html.includes('gl-title-only'));
  assert.ok(!html.includes('同じ1文'), 'never grouped, even with a count');
  assert.ok(!html.includes('gl-more'), "another person's title-only work has no … menu at all");
  assert.equal(menu({}), '');
  assert.ok(!menu({ item: { mine: true } }).includes('この1文で作ってみる'));
  assert.ok(menu({ item: { mine: true } }).includes('公開をやめる'));
  assert.ok(menu({ admin: true }).includes('管理者として消す'));
  // a work with a sentence still has both
  const normal = view();
  assert.ok(normal.includes('同じ1文 2件'));
  assert.equal(hasOwnSentence(ITEM), true);
  assert.equal(hasOwnSentence({ ...ITEM, hasSentence: undefined }), true, 'items from before the flag count as having one');
  assert.equal(hasOwnSentence(TITLE_ONLY), false);
});

test('1 the play-only corner offers 「この1文で作ってみる」 only for a work with a sentence; publish sends noSentence', () => {
  const app = read('src/App.jsx');
  assert.match(app, /hasOwnSentence\(initialGallery\?\.item\) && onGalleryTry/);
  assert.match(app, /noSentence: !hasSentence, fromItem: hasSentence \? originForPublish\(galleryOrigin, sentence\) : null/);
  assert.match(read('migrations/0006_gallery_sentence_flag.sql'), /ALTER TABLE gallery_items ADD COLUMN has_sentence INTEGER NOT NULL DEFAULT 1/);
});

test('2 the try link lives in the project file: autosave, file, draft snapshot; never in the gallery copy', () => {
  const origin = tryOrigin(ITEM);
  assert.deepEqual(galleryOriginFrom({ galleryOrigin: origin }), { itemId: 'g1', sentenceKey: 'k1', sentence: '雪の町を散歩' });
  assert.equal(galleryOriginFrom({ galleryOrigin: { itemId: '', sentence: 's' } }), null);
  assert.equal(galleryOriginFrom(null), null);
  const snapshot = createDraftSnapshot({ metadata: { game_mode: 'free', galleryOrigin: origin }, objects: [], logs: {} }, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true });
  assert.deepEqual(snapshot.project.metadata.galleryOrigin, origin);
  const plain = createDraftSnapshot({ metadata: { game_mode: 'free' }, objects: [], logs: {} }, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true });
  assert.equal('galleryOrigin' in plain.project.metadata, false);
  const app = read('src/App.jsx');
  assert.match(app, /\.\.\.\(galleryOrigin \? \{ galleryOrigin \} : \{\}\) \},\n    objects, logs, aiReview,/, 'the autosave snapshot carries it');
  assert.match(app, /\/\/ \(2026-12-22\) the gallery work this was tried from[^\n]*\n        \.\.\.\(galleryOrigin \? \{ galleryOrigin \} : \{\}\)/, 'the project file carries it');
  assert.match(app, /useState\(\(\) => initialGalleryTry \?\? galleryOriginAfter\('open', null, \{ metadata: initialWorkspace\?\.project\.metadata \}\)\)/, 'a draft opened from the top page keeps it');
});

test('3 the walk shows 「読み込み中…」 in the play-only corner until the models have loaded', () => {
  assert.equal(PLAY_ONLY_TEXT.loading, '読み込み中…');
  const app = read('src/App.jsx');
  assert.match(app, /setStageLoading\(true\); \/\/ 「読み込み中…」/);
  assert.match(app, /\{\(stageLoading \|\| loadingModels\) && <p className="play-only-loading" role="status">\{PLAY_ONLY_TEXT\.loading\}<\/p>\}/);
  assert.match(app, /stageLoading && !isLoading && !playOnly\.hideChrome && <div className="stage-loading"/, 'not the big overlay on top of the walk');
});

test('4 the title is cleaned like the sentence; bad_title has its own line', () => {
  assert.deepEqual(publishTitle(' 雪の\u202E町\u200B '), { title: '雪の町', stripped: true });
  assert.deepEqual(publishTitle('雪の町'), { title: '雪の町', stripped: false });
  assert.equal([...publishTitle('あ'.repeat(70)).title].length, 60);
  assert.ok(GALLERY_MESSAGES.bad_title);
});

test('5 GalleryPage drops a late list or next-page answer for another school or sentence view, and never reads null items', () => {
  const source = read('src/gallery/GalleryPage.jsx');
  assert.match(source, /ticket !== listTicket\.current/);
  assert.match(source, /if \(viewOf\(getGalleryState\(\)\) !== view\) return;/);
  assert.match(source, /!Array\.isArray\(current\?\.items\)/);
  // a ready list whose items are missing draws the empty line instead of throwing
  assert.ok(view({ list: list({ items: null }) }).includes(GALLERY_TEXT.empty));
});

test('9 a next page that could not be read: 「もう一度読む」 under the list (no sentinel then)', () => {
  const html = view({ list: list({ next: 'c' }), moreFailed: true });
  assert.match(html, /<button[^>]*>もう一度読む<\/button>/);
  assert.ok(!html.includes('gl-sentinel'));
  const fine = view({ list: list({ next: 'c' }) });
  assert.ok(fine.includes('gl-sentinel'));
  assert.ok(!fine.includes('もう一度読む'));
});

test('10 the desktop picture cache keeps at most 200 and is cleared when the gallery is left', () => {
  resetGalleryState();
  for (let n = 0; n < THUMB_CACHE_MAX + 20; n++) setDesktopThumb(`k${n}`, `data:${n}`);
  assert.equal(desktopThumbCount(), THUMB_CACHE_MAX);
  assert.equal(getDesktopThumb('k0'), null, 'the oldest go first');
  assert.equal(getDesktopThumb(`k${THUMB_CACHE_MAX + 19}`), `data:${THUMB_CACHE_MAX + 19}`);
  resetGalleryState();
  assert.equal(desktopThumbCount(), 0);
});

test('11 the same-sentence view: an empty line without cards, and the sentence as heading when opened by key only', () => {
  const empty = view({ sentence: { key: 'k1', text: '雪の町を散歩', status: 'ready', items: [], next: null } });
  assert.ok(empty.includes(GALLERY_TEXT.sameEmpty));
  assert.ok(empty.includes('<h2>雪の町を散歩</h2>'));
  const byKey = view({ sentence: { key: 'k1', text: '', status: 'ready', items: [ITEM], next: null } });
  assert.ok(byKey.includes('<h2>雪の町を散歩</h2>'));
  assert.ok(!view({ sentence: { key: 'k1', text: '', status: 'loading', items: null, next: null } }).includes('<h2></h2>'));
  assert.match(read('src/gallery/GalleryPage.jsx'), /given \|\| now\.list\?\.items\?\.find\(item => item\.sentenceKey === key && item\.sentence\)\?\.sentence/);
});

test('12 closing the gallery gives the focus back to the button that opened it', () => {
  const focused = [];
  const el = (name, { connected = true, rects = 1 } = {}) => ({ name, isConnected: connected, getClientRects: () => ({ length: rects }), focus: () => focused.push(name) });
  const doc = { querySelectorAll: selector => (selector === '[data-gallery-opener]' ? [el('hidden', { rects: 0 }), el('nav')] : []) };
  assert.equal(focusOpener(el('toolbar'), doc).name, 'toolbar');
  // the opener was redrawn (the top page): the shown [data-gallery-opener]
  assert.equal(focusOpener(el('old', { connected: false }), doc).name, 'nav');
  assert.equal(focusOpener(null, { querySelectorAll: () => [] }), null);
  assert.deepEqual(focused, ['toolbar', 'nav']);
  const src = read('src/gallery/GalleryPage.jsx');
  assert.match(src, /requestAnimationFrame\(\(\) => requestAnimationFrame\(\(\) => focusOpener\(saved\)\)\)/);
  assert.match(read('src/components/TopToolbar.jsx'), /data-gallery-opener=""/);
  assert.match(read('src/LandingPage.jsx'), /<a href="#gallery" data-gallery-opener=""/);
});

test('13 a walk: left while opening → no walk and nothing counted; 60 s → network line; opening always cleared', async () => {
  resetGalleryState();
  let release;
  const counts = [];
  const slow = { open: () => new Promise(resolve => { release = resolve; }), count: (kind, id) => { counts.push([kind, id]); return Promise.resolve({ ok: true }); } };
  const pending = openForWalk(slow, ITEM);
  assert.equal(getGalleryState().opening, 'g1');
  await new Promise(resolve => setTimeout(resolve, 0));
  resetGalleryState(); // the person went back from the gallery
  release({ ok: true, project: { objects: [] }, title: 't', sentence: 's' });
  assert.equal(await pending, null);
  assert.deepEqual(counts, []);
  assert.equal(getGalleryState().opening, null);
  assert.equal(getGalleryState().notice, null, 'no line for a page that is gone');
  // never answers: the time limit gives the network line
  const never = { open: () => new Promise(() => {}), count: async () => ({ ok: true }) };
  assert.equal(await openForWalk(never, ITEM, { timeoutMs: 20 }), null);
  assert.equal(getGalleryState().opening, null);
  assert.equal(getGalleryState().notice, GALLERY_MESSAGES.network);
  // throws: network line, opening cleared
  assert.equal(await openForWalk({ open: () => { throw new Error('x'); }, count: async () => ({}) }, ITEM), null);
  assert.equal(getGalleryState().opening, null);
  assert.equal(getGalleryState().notice, GALLERY_MESSAGES.network);
  resetGalleryState();
});

test('13 a walk that stops by itself within 2 s goes back with 「歩けませんでした。」', () => {
  assert.equal(PLAY_ONLY_TEXT.stopped, '歩けませんでした。');
  assert.equal(EARLY_STOP_MS, 2000);
  assert.equal(stoppedEarly(1000, 2500), true);
  assert.equal(stoppedEarly(1000, 3500), false);
  assert.equal(stoppedEarly(null, 3500), false);
  const app = read('src/App.jsx');
  assert.match(app, /if \(stoppedEarly\(walkStartRef\.current\)\) setGalleryState\(\{ notice: PLAY_ONLY_TEXT\.stopped \}\);/);
});

test('16 invisible characters: stripped from what is sent, and the confirm step says so once', async () => {
  const said = publishSentence({ inputText: '雪の\u200B町', promptHistory: [], title: 't' });
  assert.deepEqual(said, { sentence: '雪の町', hasSentence: true, stripped: true });
  assert.equal(publishSentence({ inputText: '雪の町', promptHistory: [], title: 't\u200B' }).stripped, false, 'only what is sent counts');
  assert.equal(publishSentence({ inputText: '', promptHistory: [], title: 't\u200B' }).stripped, true);
  const dialog = await loadComponents('src/gallery/PublishDialog.jsx');
  const confirm = stripped => dialog('PublishView', { step: 'confirm', nickname: 'ゆき', name: '', message: '', busy: false, titleId: 't', stripped, onName: noop, onSaveName: noop, onPublish: noop, onClose: noop });
  assert.ok(confirm(true).includes(PUBLISH_TEXT.stripped));
  assert.equal(PUBLISH_TEXT.stripped, '見えない文字を外して公開します。');
  assert.ok(!confirm(false).includes(PUBLISH_TEXT.stripped));
  assert.match(read('src/App.jsx'), /stripped=\{publishing\.stripped\}/);
});

test('17 my page: an unpublished saved stage shows the publish hint, only for school accounts', async () => {
  const render = await loadComponents('src/components/CloudStages.jsx');
  const stage = { id: 's', title: '城', updatedAt: Date.UTC(2026, 11, 22), bytes: 1000 };
  const info = over => render('CloudStageInfo', { stage, isPublished: false, canPublish: true, ...over });
  assert.ok(info().includes('エディタで開くと学内に公開できます'));
  assert.ok(!info({ canPublish: false }).includes('エディタで開くと学内に公開できます'));
  const published = info({ isPublished: true });
  assert.ok(published.includes('公開中'));
  assert.ok(!published.includes('エディタで開くと学内に公開できます'));
  assert.match(read('src/components/CloudStages.jsx'), /if \(!live\.current \|\| !result\?\.ok\) return;\n    setCanPublish\(true\);/, 'only after ?mine=1 answered');
});

test('words stay short and never say 棚', () => {
  for (const text of [GALLERY_TEXT.sameEmpty, GALLERY_TEXT.publishHint, PLAY_ONLY_TEXT.loading, PLAY_ONLY_TEXT.stopped, PUBLISH_TEXT.stripped, GALLERY_MESSAGES.bad_title]) {
    assert.ok(text.length <= 32, text);
    assert.ok(!text.includes('棚'));
  }
});

void setGalleryState;
