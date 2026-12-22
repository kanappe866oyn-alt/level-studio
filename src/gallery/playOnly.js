// (2026-12-22) School gallery: the rules of walking a work in one click (the play-only editor), 「この1文で作ってみる」
// and 「学内に公開」. The editor (App.jsx) and the top page (AppLauncher.jsx) use these; nothing here draws.
// - play-only: the editor opens the gallery copy with its panels and toolbar hidden, never writes the autosave (the
//   person's own work stays as it was) and starts walking at once. Esc goes back to the gallery at the same place.
// - 「この1文で作ってみる」: the editor remembers the original work (tryOrigin); a work published later is linked to it only
//   when the sentence actually used is the same (originForPublish), so a sentence changed before building is not.
import { GALLERY_MESSAGES } from '../core/galleryCloud.js';
import { normalizeSentence } from '../core/gallerySentence.js';
import { prepareCloudOpen } from '../core/stageCloud.js';
import { setGalleryState } from './galleryState.js';

export const PLAY_ONLY_TEXT = {
  back: 'Esc でギャラリーへ',
  backLocked: 'Esc 2回でギャラリーへ',
  backButton: 'ギャラリーへ戻る',
  tryThis: 'この1文で作ってみる',
  edit: 'エディタで開く',
  start: 'クリックで歩く',
  opening: '作品を開いています…',
  label: 'ギャラリーの作品',
};

export const PUBLISH_TEXT = {
  menu: '学内に公開',
  title: '学内に公開',
  saveFirst: '先に保存してください。',
  saveWhere: 'アカウントのメニューの「サーバーに保存」で保存してから、もう一度押してください。',
  loading: '読み込んでいます…',
  nicknameLead: '作品と一緒に出る名前を決めてください（1〜20文字）。あとで変えられます。',
  nickname: 'ニックネーム',
  badNickname: 'ニックネームは1〜20文字で、改行や見えない文字なしにしてください。',
  setNickname: '決める',
  changeNickname: 'ニックネームを変える',
  publish: '公開する',
  cancel: 'やめる',
  close: '閉じる',
  busy: '公開しています…',
  done: '公開しました。',
  noPicture: '絵を撮れませんでした。もう一度試してください。',
};

export const publishConfirmText = nickname => `この作品を、同じ大学の人が見られるようにします。ニックネーム『${nickname}』で出ます。`;

const SENTENCE_MAX = 200;
const NICKNAME_MAX = 20;
// control characters and line breaks become a space; invisible format characters (U+202E, U+200B) go (the server refuses them)
const plainText = text => String(text ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\p{Cf}+/gu, '').trim();

/** The editor's flags for a gallery work (play-only) or the usual editor. */
export function playOnlyFlags(initialGallery) {
  const on = !!initialGallery;
  return { hideChrome: on, autosave: !on, startPlaying: on };
}

/** The corner line of the play-only editor. While the view is locked the first Esc only frees the mouse. */
export function playOnlyHint({ isLocked, isPlaying }) {
  if (isLocked) return PLAY_ONLY_TEXT.backLocked;
  return `${isPlaying ? `${PLAY_ONLY_TEXT.start} ・ ` : ''}${PLAY_ONLY_TEXT.back}`;
}

/** The original the editor remembers after an event: 'open' (another work is opened: a file, a saved stage, a gallery
 * copy) forgets it; 'generate' keeps only the origin of the build 「この1文で作ってみる」 started (galleryTry), else none. */
export function galleryOriginAfter(event, galleryTry = null) {
  return event === 'generate' && galleryTry?.itemId ? galleryTry : null;
}

/** The original work the editor remembers after 「この1文で作ってみる」. */
export const tryOrigin = item => ({ itemId: item.id, sentenceKey: item.sentenceKey ?? null, sentence: item.sentence ?? '' });

/** The original's id when the sentence used is the same one (NFKC + trimmed), else null. */
export function originForPublish(origin, currentSentence) {
  if (!origin?.itemId) return null;
  const now = normalizeSentence(currentSentence);
  return now && now === normalizeSentence(origin.sentence) ? origin.itemId : null;
}

/** The sentence a work is published with: the editor's sentence, else the first one typed, else its title (hasSentence false).
 * Line breaks become spaces and it is cut at 200 characters (the server's rule). */
export function publishSentence({ inputText, promptHistory, title }) {
  const typed = plainText(inputText) || plainText(promptHistory?.[0]);
  const text = typed || plainText(title);
  return { sentence: [...text].slice(0, SENTENCE_MAX).join('').trim(), hasSentence: !!typed };
}

/** The gallery's line for a work that could not be opened. */
export function walkFailureMessage(code) {
  if (code === 'bad_stage' || code === 'too_big' || code === 'bad_response') return GALLERY_MESSAGES.bad_stage;
  if (code === 'not_found' || code === 'signed_out' || code === 'network') return GALLERY_MESSAGES[code];
  if (code === 'timeout') return GALLERY_MESSAGES.network;
  return GALLERY_MESSAGES.other;
}

/** Reads a gallery copy for walking. → { item, project, title, sentence } (the walk is counted), or null after leaving the
 * reason in the gallery's kept state (the list and its place are not touched, so the gallery shows the same list). */
export async function openForWalk(cloud, item) {
  setGalleryState({ opening: item.id, notice: null });
  let result;
  try { result = await cloud.open(item.id); } catch { result = { ok: false, code: 'network' }; }
  const prepared = result?.ok ? prepareCloudOpen(result.project) : result;
  if (!prepared?.ok) {
    setGalleryState({ opening: null, notice: walkFailureMessage(prepared?.code) });
    return null;
  }
  setGalleryState({ opening: null });
  void cloud.count('walk', item.id);
  return { item, project: prepared.project, title: result.title || item.title, sentence: result.sentence || item.sentence || '' };
}

/** Whether the open work can be published: it must be a stage saved to this person's account with no edits since.
 * `currentEntry` is the editor's history entry now; the link keeps the entry it was saved or opened at. */
export function publishBlocker({ cloudLink, documentId, userId, currentEntry }) {
  const linked = cloudLink && cloudLink.documentId === documentId && userId && cloudLink.userId === userId;
  if (!linked || cloudLink.entry !== currentEntry) return { ok: false, code: 'save_first' };
  return { ok: true, stageId: cloudLink.stageId };
}

/** The trimmed nickname (1-20 characters, no control, format characters or line breaks), or null (the server's rule). */
export function checkNickname(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.trim();
  const length = Array.from(name).length;
  if (length < 1 || length > NICKNAME_MAX || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)) return null;
  return name;
}
