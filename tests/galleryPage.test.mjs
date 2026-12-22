// (2026-12-22) The school gallery page (src/gallery/GalleryPage.jsx) rendered with react-dom/server, its words
// (src/gallery/galleryText.js), the kept list state (galleryState.js), and the ways in (#gallery, toolbar, top page).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadComponents } from './helpers/renderJsx.mjs';
import { GALLERY_TEXT, unpublishConfirmText, adminRemoveConfirmText } from '../src/gallery/galleryText.js';
import { getGalleryState, setGalleryState, resetGalleryState } from '../src/gallery/galleryState.js';
import { pageFromHash } from '../src/pageHash.js';
import { GALLERY_MESSAGES } from '../src/core/galleryCloud.js';

const read = file => fs.readFileSync(file, 'utf8');
const render = await loadComponents('src/gallery/GalleryPage.jsx');
const noop = () => {};
const ITEM = { id: 'g1', title: '雪の町を歩く', sentence: '雪の町を散歩', sentenceKey: 'k1', nickname: 'ゆき', walks: 12, sameCount: 2, mine: false, createdAt: 1, updatedAt: 5 };
const list = (over = {}) => ({ status: 'ready', code: null, school: { label: 'x.ac.jp' }, admin: false, items: [ITEM], next: null, ...over });
const view = (over = {}) => render('GalleryView', {
  list: list(), sentence: null, schools: null, school: '', message: '', backLabel: '戻る',
  thumbFor: item => `/api/gallery/${item.id}/thumb?v=${item.updatedAt}`, onBack: noop, onWalk: noop, onTry: noop, onOpenSame: noop, onAll: noop,
  onRemove: noop, onAdminRemove: noop, onPickSchool: noop, onRetry: noop, ...over,
});

test('not_school: only the message, no list and no empty line', () => {
  const html = view({ list: list({ status: 'error', code: 'not_school', items: [], school: null }) });
  assert.ok(html.includes(GALLERY_MESSAGES.not_school));
  assert.ok(!html.includes('gl-card'));
  assert.ok(!html.includes(GALLERY_TEXT.empty));
  assert.ok(html.includes(GALLERY_TEXT.title));
});

test('a card: picture button, sentence, nickname, walks and 「同じ1文 2件」; no email or real name field', () => {
  const html = view();
  assert.ok(html.includes('雪の町を散歩'));
  assert.ok(html.includes('ゆき'));
  assert.ok(html.includes('👣 12'));
  assert.ok(html.includes('同じ1文 2件'));
  assert.ok(html.includes('x.ac.jp'));
  assert.match(html, /<button[^>]*class="gl-thumb"[^>]*aria-label="「雪の町を歩く」を歩く"/);
  assert.ok(html.includes('src="/api/gallery/g1/thumb?v=5"'));
  assert.doesNotMatch(html, /@|メール|本名|学籍/);
  // no 「同じ1文」 when there is no other
  assert.ok(!view({ list: list({ items: [{ ...ITEM, sameCount: 0 }] }) }).includes('同じ1文'));
  // no nickname: 名前なし
  assert.ok(view({ list: list({ items: [{ ...ITEM, nickname: null }] }) }).includes('名前なし'));
});

test('the … menu: try for everyone, unpublish for own work, admin remove for admins', () => {
  const menu = over => render('CardMenu', { item: { ...ITEM, ...over.item }, admin: !!over.admin, onTry: noop, onRemove: noop, onAdminRemove: noop, open: true, onToggle: noop });
  const other = menu({});
  assert.ok(other.includes('この1文で作ってみる'));
  assert.ok(!other.includes('公開をやめる'));
  assert.ok(!other.includes('管理者として消す'));
  assert.ok(menu({ item: { mine: true } }).includes('公開をやめる'));
  assert.ok(menu({ admin: true }).includes('管理者として消す'));
  assert.ok(!menu({ admin: true, item: { mine: true } }).includes('管理者として消す'), 'own work is 公開をやめる even for an admin');
});

test('no works: the empty line', () => {
  const html = view({ list: list({ items: [] }) });
  assert.ok(html.includes('まだ作品がありません。エディタの『その他の操作』から公開できます。'));
});

test('the same-sentence view: the sentence on top, its cards, and 「すべて」', () => {
  const html = view({ sentence: { key: 'k1', text: '雪の町を散歩', status: 'ready', items: [ITEM, { ...ITEM, id: 'g2', nickname: 'かな' }], next: null } });
  assert.ok(html.includes('gl-sentence-head'));
  assert.ok(html.includes('かな'));
  assert.match(html, /<button[^>]*>すべて<\/button>/);
});

test('an admin sees the school picker', () => {
  const html = view({ list: list({ admin: true }), schools: [{ school: 'tid-a', label: 'a.ac.jp', items: 3 }, { school: 'tid-b', label: 'b.ac.jp', items: 1 }] });
  assert.match(html, /<select[^>]*aria-label="学校"/);
  assert.ok(html.includes('a.ac.jp（3）'));
  assert.ok(!view().includes('<select'), 'not for others');
});

test('words: short, no vague or banned words', () => {
  const words = JSON.stringify(GALLERY_TEXT) + unpublishConfirmText('森') + adminRemoveConfirmText('森');
  assert.doesNotMatch(words, /棚|札|見本|いい感じ|素敵|AI/);
  assert.equal(GALLERY_TEXT.title, '学内ギャラリー');
  assert.equal(GALLERY_TEXT.same(3), '同じ1文 3件');
  assert.equal(unpublishConfirmText('森'), '「森」の公開をやめます。歩いた数も消えます。');
  assert.equal(adminRemoveConfirmText('森'), '「森」を管理者として消します。元に戻せません。');
});

test('the list state lives outside the page and survives a remount until reset', () => {
  resetGalleryState();
  assert.equal(getGalleryState().list, null);
  setGalleryState({ list: list(), scrollTop: 420 });
  assert.equal(getGalleryState().scrollTop, 420);
  assert.equal(getGalleryState().list.items[0].id, 'g1');
  resetGalleryState();
  assert.equal(getGalleryState().list, null);
  assert.equal(getGalleryState().scrollTop, 0);
});

test('#gallery opens the gallery from AppLauncher (like #guide)', () => {
  assert.equal(pageFromHash('#gallery'), 'gallery');
  assert.equal(pageFromHash('#guide'), 'guide');
  assert.equal(pageFromHash(''), null);
  assert.equal(pageFromHash('#lp-build'), null);
  const launcher = read('src/AppLauncher.jsx');
  assert.match(launcher, /pageFromHash\(/);
  assert.match(launcher, /<GalleryPage[^>]*cloud=\{galleryCloud\}/);
  assert.match(launcher, /onWalk=/);
  assert.match(launcher, /onTry=/);
});

test('ways in: top page nav 「ギャラリー」, toolbar 「学内ギャラリー」, App showGallery like showGuide', () => {
  assert.match(read('src/LandingPage.jsx'), /href="#gallery"[^\n]{0,120}>ギャラリー<\/a>/);
  assert.match(read('src/components/TopToolbar.jsx'), /onClick=\{run\(onOpenGallery\)\}>学内ギャラリー<\/button>/);
  const app = read('src/App.jsx');
  assert.match(app, /const \[showGallery, setShowGallery\] = useState\(false\)/);
  assert.match(app, /showGalleryRef\.current/);
  assert.match(app, /<GalleryPage[^>]*cloud=\{galleryCloud\}/);
});

test('saved stages show 「公開中」 and 「公開をやめる」 from the own gallery items', () => {
  const text = read('src/components/CloudStages.jsx');
  assert.match(text, /gallery\.list\(\{ mine: true \}\)/);
  assert.ok(text.includes('GALLERY_TEXT.published'));
  assert.ok(text.includes('GALLERY_TEXT.unpublish'));
  assert.match(text, /window\.confirm\(unpublishConfirmText\(/);
});

test('the page starts as 「読み込んでいます…」 with the back button', () => {
  const cloud = { isDesktop: false, thumbUrl: () => null };
  const html = render('default', { cloud, backLabel: 'トップへ戻る', onBack: noop, onWalk: noop, onTry: noop });
  assert.ok(html.includes('読み込んでいます…'));
  assert.match(html, /<button[^>]*>トップへ戻る<\/button>/);
});
