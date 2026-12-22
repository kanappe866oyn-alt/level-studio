// (2026-12-22) School gallery, Task 6: walking a work in one click (the play-only editor), 「この1文で作ってみる」 and
// 「学内に公開」 from the editor. The rules live in src/gallery/playOnly.js; the publish window in PublishDialog.jsx.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadComponents } from './helpers/renderJsx.mjs';
import {
  tryOrigin, originForPublish, publishSentence, playOnlyFlags, walkFailureMessage, openForWalk, publishBlocker,
  checkNickname, publishConfirmText, playOnlyHint, galleryOriginAfter, PLAY_ONLY_TEXT, PUBLISH_TEXT,
} from '../src/gallery/playOnly.js';
import { getGalleryState, setGalleryState, resetGalleryState } from '../src/gallery/galleryState.js';
import { GALLERY_MESSAGES } from '../src/core/galleryCloud.js';
import { checkNickname as serverCheckNickname } from '../functions/_lib/gallery.js';

const read = file => fs.readFileSync(file, 'utf8');
const ITEM = { id: 'g1', title: '雪の町', sentence: '雪の町', sentenceKey: 'k1', nickname: 'ゆき', walks: 3, sameCount: 0, updatedAt: 5 };
const GOOD_PROJECT = { metadata: { game_mode: 'free', theme: 'none' }, objects: [{ id: 'a', role: 'wall', pos: [0, 1, 0], size: [2, 2, 0.2], rot: [0, 0, 0], color: '#888888' }] };
const fakeCloud = (openResult, counts = []) => ({
  open: async () => openResult,
  count: async (kind, target) => { counts.push([kind, target]); return { ok: true, counted: true }; },
});

test('originForPublish: the original only when the sentence is the same after NFKC + trim', () => {
  assert.equal(originForPublish({ itemId: 'g1', sentence: '雪の町' }, '　雪の町 '), 'g1');
  assert.equal(originForPublish({ itemId: 'g1', sentence: '雪の町' }, '雪の村'), null);
  assert.equal(originForPublish(null, '雪の町'), null);
  assert.equal(originForPublish({ itemId: 'g1', sentence: 'ＡＢＣの森' }, 'ABCの森'), 'g1', 'full-width letters count as the same');
  assert.equal(originForPublish({ itemId: 'g1', sentence: '' }, ''), null, 'no sentence never links');
});

test('「この1文で作ってみる」 then the sentence changed before building: not linked (Review Focus 2)', () => {
  const origin = tryOrigin(ITEM);
  assert.deepEqual(origin, { itemId: 'g1', sentenceKey: 'k1', sentence: '雪の町' });
  const kept = publishSentence({ inputText: '雪の町', promptHistory: ['雪の町'], title: '雪の町' });
  assert.equal(originForPublish(origin, kept.sentence), 'g1');
  const edited = publishSentence({ inputText: '雪の町と川', promptHistory: ['雪の町', '雪の町と川'], title: '雪の町' });
  assert.equal(originForPublish(origin, edited.sentence), null);
});

test('publishSentence: inputText, else the first prompt, else the title (hasSentence false)', () => {
  assert.deepEqual(publishSentence({ inputText: '', promptHistory: [], title: '手で組んだ' }), { sentence: '手で組んだ', hasSentence: false, stripped: false });
  assert.deepEqual(publishSentence({ inputText: '  雪の町 ', promptHistory: ['森'], title: 't' }), { sentence: '雪の町', hasSentence: true, stripped: false });
  assert.deepEqual(publishSentence({ inputText: '', promptHistory: ['森の道'], title: 't' }), { sentence: '森の道', hasSentence: true, stripped: false });
  // the server takes 1-200 plain characters: line breaks become spaces and a longer one is cut
  assert.equal(publishSentence({ inputText: '雪の\n町', promptHistory: [], title: 't' }).sentence, '雪の 町');
  assert.equal([...publishSentence({ inputText: 'あ'.repeat(250), promptHistory: [], title: 't' }).sentence].length, 200);
  // invisible format characters (U+202E, U+200B) are dropped: the server refuses them
  assert.equal(publishSentence({ inputText: '雪の\u202E町\u200B', promptHistory: [], title: 't' }).sentence, '雪の町');
});

test('playOnlyHint: while the view is locked the first Esc only frees the mouse, so it says Esc twice', () => {
  assert.equal(playOnlyHint({ isLocked: true, isPlaying: true }), 'Esc 2回でギャラリーへ');
  assert.equal(playOnlyHint({ isLocked: false, isPlaying: true }), 'クリックで歩く ・ Esc でギャラリーへ');
  assert.equal(playOnlyHint({ isLocked: false, isPlaying: false }), 'Esc でギャラリーへ');
});

test('galleryOriginAfter: opening another work takes the link its file kept; a build keeps it for a try or the same sentence', () => {
  const origin = tryOrigin(ITEM);
  assert.equal(galleryOriginAfter('open'), null);
  assert.equal(galleryOriginAfter('open', origin), null, 'a try never carries over to another work');
  assert.deepEqual(galleryOriginAfter('open', null, { metadata: { galleryOrigin: origin } }), origin);
  assert.equal(galleryOriginAfter('open', null, { metadata: { galleryOrigin: { itemId: 5 } } }), null, 'a broken link is dropped');
  assert.equal(galleryOriginAfter('generate'), null);
  assert.deepEqual(galleryOriginAfter('generate', origin), origin);
  assert.equal(galleryOriginAfter('generate', { itemId: null }), null);
  // a plain rebuild (new seed, type or world on the result card) of the same sentence keeps the link
  assert.deepEqual(galleryOriginAfter('generate', null, { current: origin, text: ' 雪の町 ' }), origin);
  assert.equal(galleryOriginAfter('generate', null, { current: origin, text: '森の城' }), null);
});

test('playOnlyFlags: play-only hides the editor, does not autosave and starts walking', () => {
  assert.deepEqual(playOnlyFlags({ item: ITEM, project: GOOD_PROJECT }), { hideChrome: true, autosave: false, startPlaying: true });
  // without a gallery work the editor is the usual one (it autosaves as before)
  assert.deepEqual(playOnlyFlags(null), { hideChrome: false, autosave: true, startPlaying: false });
  assert.deepEqual(playOnlyFlags(undefined), { hideChrome: false, autosave: true, startPlaying: false });
});

test('walkFailureMessage: a broken or too big copy says 「開けませんでした」, others their own line', () => {
  assert.equal(walkFailureMessage('bad_stage'), GALLERY_MESSAGES.bad_stage);
  assert.equal(walkFailureMessage('too_big'), GALLERY_MESSAGES.bad_stage);
  assert.equal(walkFailureMessage('bad_response'), GALLERY_MESSAGES.bad_stage);
  assert.equal(walkFailureMessage('not_found'), GALLERY_MESSAGES.not_found);
  assert.equal(walkFailureMessage('signed_out'), GALLERY_MESSAGES.signed_out);
  assert.equal(walkFailureMessage('network'), GALLERY_MESSAGES.network);
  assert.equal(walkFailureMessage('timeout'), GALLERY_MESSAGES.network);
  assert.equal(walkFailureMessage(undefined), GALLERY_MESSAGES.other);
});

test('a walk that cannot open goes back to the same list with the message, nothing counted (Review Focus 3)', async () => {
  resetGalleryState();
  const list = { status: 'ready', items: [ITEM, { ...ITEM, id: 'g2' }, { ...ITEM, id: 'g3' }], next: 'c1' };
  setGalleryState({ list, scrollTop: 640 });
  for (const result of [{ ok: false, code: 'too_big' }, { ok: false, code: 'bad_stage' }, { ok: true, project: { objects: 'broken' } }]) {
    const counts = [];
    assert.equal(await openForWalk(fakeCloud(result, counts), ITEM), null);
    assert.deepEqual(counts, []);
    const state = getGalleryState();
    assert.equal(state.list, list, 'the list is kept as it was (not read again)');
    assert.equal(state.scrollTop, 640);
    assert.equal(state.notice, GALLERY_MESSAGES.bad_stage);
    assert.equal(state.opening, null);
  }
  const counts = [];
  await openForWalk(fakeCloud({ ok: false, code: 'network' }, counts), ITEM);
  assert.equal(getGalleryState().notice, GALLERY_MESSAGES.network);
  await openForWalk(fakeCloud({ ok: false, code: 'http_500' }, counts), ITEM);
  assert.equal(getGalleryState().notice, GALLERY_MESSAGES.other);
  resetGalleryState();
});

test('a walk that opens: counted once, the list and place stay for Esc (Review Focus 4)', async () => {
  resetGalleryState();
  const list = { status: 'ready', items: [ITEM, { ...ITEM, id: 'g2' }], next: null };
  setGalleryState({ list, scrollTop: 900, notice: 'old' });
  const counts = [];
  const walk = await openForWalk(fakeCloud({ ok: true, project: GOOD_PROJECT, title: '雪の町', sentence: '雪の町' }, counts), ITEM);
  assert.equal(walk.item, ITEM);
  assert.equal(walk.project, GOOD_PROJECT);
  assert.equal(walk.sentence, '雪の町');
  assert.deepEqual(counts, [['walk', 'g1']]);
  // walking does not reset the kept state: Esc shows the same list (same object, so nothing is read again) at 900
  const state = getGalleryState();
  assert.equal(state.list, list);
  assert.equal(state.list.items.length, 2);
  assert.equal(state.scrollTop, 900);
  assert.equal(state.notice, null);
  resetGalleryState();
  assert.equal(getGalleryState().notice, null);
});

test('publishBlocker: only a stage saved to the account, by this person, with no changes since', () => {
  const entry = [{ id: 'a' }];
  const link = { documentId: 'd1', stageId: 's1', userId: 'u1', entry };
  assert.deepEqual(publishBlocker({ cloudLink: link, documentId: 'd1', userId: 'u1', currentEntry: entry }), { ok: true, stageId: 's1' });
  assert.deepEqual(publishBlocker({ cloudLink: null, documentId: 'd1', userId: 'u1', currentEntry: entry }), { ok: false, code: 'save_first' });
  assert.deepEqual(publishBlocker({ cloudLink: link, documentId: 'd2', userId: 'u1', currentEntry: entry }), { ok: false, code: 'save_first' });
  assert.deepEqual(publishBlocker({ cloudLink: link, documentId: 'd1', userId: 'u2', currentEntry: entry }), { ok: false, code: 'save_first' });
  assert.deepEqual(publishBlocker({ cloudLink: link, documentId: 'd1', userId: 'u1', currentEntry: [{ id: 'a' }] }), { ok: false, code: 'save_first' }, 'an edit after saving');
});

test('checkNickname matches the server rule (1-20 characters, no line breaks)', () => {
  for (const name of ['ゆき', ' ゆき ', '', '   ', 'あ'.repeat(20), 'あ'.repeat(21), 'a\nb', 'a\tb', '😀'.repeat(20), 'a\u202Eb', 'a\u200Bb']) {
    assert.equal(checkNickname(name), serverCheckNickname(name), JSON.stringify(name));
  }
});

test('words: short and concrete; the confirm line as in the spec', () => {
  assert.equal(publishConfirmText('ゆき'), 'この作品を、同じ大学の人が見られるようにします。ニックネーム『ゆき』で出ます。');
  assert.equal(PLAY_ONLY_TEXT.back, 'Esc でギャラリーへ');
  assert.equal(PLAY_ONLY_TEXT.tryThis, 'この1文で作ってみる');
  assert.equal(PLAY_ONLY_TEXT.edit, 'エディタで開く');
  assert.equal(PUBLISH_TEXT.saveFirst, '先に保存してください。');
  assert.doesNotMatch(JSON.stringify({ PLAY_ONLY_TEXT, PUBLISH_TEXT }) + publishConfirmText('x'), /棚|いい感じ|素敵|AI/);
});

test('PublishView: save-first, nickname, confirm and done steps; buttons, not divs', async () => {
  const render = await loadComponents('src/gallery/PublishDialog.jsx');
  const noop = () => {};
  const view = over => render('PublishView', { step: 'confirm', nickname: 'ゆき', name: '', message: '', busy: false, titleId: 't', onName: noop, onSaveName: noop, onPublish: noop, onClose: noop, ...over });
  const saveFirst = view({ step: 'save_first' });
  assert.ok(saveFirst.includes('先に保存してください。'));
  assert.ok(!saveFirst.includes('公開する</button>'));
  const nick = view({ step: 'nickname' });
  assert.match(nick, /<input[^>]*maxLength="40"|<input[^>]*maxlength="40"/i);
  assert.match(nick, /<button[^>]*type="submit"[^>]*>決める<\/button>/);
  const confirm = view({});
  assert.ok(confirm.includes(publishConfirmText('ゆき')));
  assert.match(confirm, /<button[^>]*>公開する<\/button>/);
  assert.match(confirm, /<button[^>]*>やめる<\/button>/);
  // the nickname can be changed later, as the nickname step says
  assert.match(confirm, /<button[^>]*type="button"[^>]*>ニックネームを変える<\/button>/);
  assert.ok(!view({ step: 'confirm', busy: true }).match(/<button(?![^>]*disabled)[^>]*>ニックネームを変える/), 'not while sending');
  assert.ok(view({ step: 'done' }).includes('公開しました。'));
  assert.ok(view({ step: 'confirm', busy: true }).includes('公開しています…'));
  assert.ok(view({ step: 'error', message: GALLERY_MESSAGES.not_school }).includes(GALLERY_MESSAGES.not_school));
});

test('wiring: launcher opens the editor play-only, the editor hides its parts and does not autosave, 学内に公開 in その他の操作', () => {
  const launcher = read('src/AppLauncher.jsx');
  assert.match(launcher, /openForWalk\(galleryCloud, item\)/);
  assert.match(launcher, /initialGallery=\{launch\.gallery\}/);
  assert.match(launcher, /onGalleryBack=/);
  const app = read('src/App.jsx');
  assert.match(app, /playOnlyFlags\(/);
  assert.match(app, /enabled: playOnly\.autosave && \(/, 'the play-only editor never writes the autosave');
  assert.match(app, /playOnlyHint\(\{ isLocked, isPlaying \}\)/);
  assert.match(app, /setGalleryOrigin\(galleryOriginAfter\('open', null, \{ metadata: workspace\.project\.metadata \}\)\)/, 'opening another work takes the link it kept');
  assert.match(app, /setGalleryOrigin\(current => galleryOriginAfter\('generate', galleryTry, \{ current, text \}\)\)/, 'a build keeps it for a try or the same sentence');
  assert.match(app, /originForPublish\(galleryOrigin, /);
  assert.match(app, /publishableProject\(buildProjectFile\(\)\)/);
  assert.match(app, /thumbFromCanvasDataUrl\(/);
  assert.match(app, /<PublishDialog/);
  assert.match(read('src/components/TopToolbar.jsx'), /onClick=\{run\(onPublishGallery\)\}>学内に公開<\/button>/);
});
