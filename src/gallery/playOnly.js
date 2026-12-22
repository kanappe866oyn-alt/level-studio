// (2026-12-22) School gallery: the rules of walking a work in one click (the play-only editor), 「この1文で作ってみる」
// and 「学内に公開」. The editor (App.jsx) and the top page (AppLauncher.jsx) use these; nothing here draws.
// - play-only: the editor opens the gallery copy with its panels and toolbar hidden, never writes the autosave (the
//   person's own work stays as it was) and starts walking at once. Esc goes back to the gallery at the same place.
// - 「この1文で作ってみる」: the editor remembers the original work (tryOrigin); a work published later is linked to it only
//   when the sentence actually used is the same (originForPublish), so a sentence changed before building is not.
import { GALLERY_MESSAGES } from '../core/galleryCloud.js';
import { normalizeSentence, galleryOriginFrom } from '../core/gallerySentence.js';

export { galleryOriginFrom };
import { prepareCloudOpen } from '../core/stageCloud.js';
import { getGalleryState, setGalleryState } from './galleryState.js';

export const PLAY_ONLY_TEXT = {
  back: 'Esc でギャラリーへ',
  backLocked: 'Esc 2回でギャラリーへ',
  backButton: 'ギャラリーへ戻る',
  tryThis: 'この1文で作ってみる',
  edit: 'エディタで開く',
  start: 'クリックで歩く',
  opening: '作品を開いています…',
  loading: '読み込み中…',
  stopped: '歩けませんでした。',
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
  stripped: '見えない文字を外して公開します。',
};

export const publishConfirmText = nickname => `この作品を、同じ大学の人が見られるようにします。ニックネーム『${nickname}』で出ます。`;

const SENTENCE_MAX = 200;
const TITLE_MAX = 60;
const NICKNAME_MAX = 20;
// control characters and line breaks become a space; invisible format characters (U+202E, U+200B) go (the server refuses them)
const plainText = text => String(text ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\p{Cf}+/gu, '').trim();
const hasHidden = text => /\p{Cf}/u.test(String(text ?? ''));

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

/** The original the editor remembers after an event.
 * - 'open' (another work is opened: a file, a saved stage, a draft, a gallery copy): the link that work's file kept
 *   (metadata.galleryOrigin, a gallery copy never has one), else none.
 * - 'generate': the origin of the build 「この1文で作ってみる」 started (galleryTry); a plain rebuild of the same sentence
 *   (a new seed, another type or world on the result card) keeps the current one; another sentence forgets it. */
export function galleryOriginAfter(event, galleryTry = null, { current = null, text = '', metadata = null } = {}) {
  if (event === 'open') return galleryOriginFrom(metadata);
  if (event !== 'generate') return null;
  if (galleryTry?.itemId) return galleryTry;
  return originForPublish(current, text) ? current : null;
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
 * Line breaks become spaces and it is cut at 200 characters (the server's rule). stripped: invisible characters were taken
 * out of what is sent (the confirm step says so; nothing else is changed). */
export function publishSentence({ inputText, promptHistory, title }) {
  const source = plainText(inputText) ? inputText : plainText(promptHistory?.[0]) ? promptHistory[0] : '';
  const typed = plainText(source);
  const text = typed || plainText(title);
  return { sentence: [...text].slice(0, SENTENCE_MAX).join('').trim(), hasSentence: !!typed, stripped: hasHidden(typed ? source : title) };
}

/** The title a work is published with: the same cleaning as the sentence (the server refuses invisible characters),
 * 1-60 characters. → { title, stripped } */
export function publishTitle(raw) {
  return { title: [...plainText(raw)].slice(0, TITLE_MAX).join('').trim(), stripped: hasHidden(raw) };
}

/** The gallery's line for a work that could not be opened. */
export function walkFailureMessage(code) {
  if (code === 'bad_stage' || code === 'too_big' || code === 'bad_response') return GALLERY_MESSAGES.bad_stage;
  if (code === 'not_found' || code === 'signed_out' || code === 'network') return GALLERY_MESSAGES[code];
  if (code === 'timeout') return GALLERY_MESSAGES.network;
  return GALLERY_MESSAGES.other;
}

/** How long a gallery copy may take to open before the gallery says it could not connect. */
export const OPEN_TIMEOUT_MS = 60000;

/** Reads a gallery copy for walking. → { item, project, title, sentence } (the walk is counted), or null after leaving the
 * reason in the gallery's kept state (the list and its place are not touched, so the gallery shows the same list).
 * Also null, with nothing counted, when the person left the gallery while it was opening (the kept state was reset).
 * `opening` is cleared on every way out; after OPEN_TIMEOUT_MS it gives up with the network line. */
export async function openForWalk(cloud, item, { timeoutMs = OPEN_TIMEOUT_MS } = {}) {
  setGalleryState({ opening: item.id, notice: null });
  let timer = null;
  let result;
  try {
    const late = new Promise(resolve => { timer = setTimeout(() => resolve({ ok: false, code: 'timeout' }), timeoutMs); });
    result = await Promise.race([Promise.resolve().then(() => cloud.open(item.id)), late]);
  } catch { result = { ok: false, code: 'network' }; } finally { clearTimeout(timer); }
  // left the gallery meanwhile (or another work took over): no walk, nothing counted, no line for a page that is gone
  if (getGalleryState().opening !== item.id) return null;
  let prepared;
  try { prepared = result?.ok ? prepareCloudOpen(result.project) : result; } catch { prepared = { ok: false, code: 'bad_stage' }; }
  if (!prepared?.ok) {
    setGalleryState({ opening: null, notice: walkFailureMessage(prepared?.code) });
    return null;
  }
  setGalleryState({ opening: null });
  void cloud.count('walk', item.id);
  return { item, project: prepared.project, title: result.title || item.title, sentence: result.sentence || item.sentence || '' };
}

/** A walk that stopped by itself this soon after it started (a start check failed) goes back with 「歩けませんでした。」. */
export const EARLY_STOP_MS = 2000;
export const stoppedEarly = (startedAt, now = Date.now()) => Number.isFinite(startedAt) && now - startedAt < EARLY_STOP_MS;

/** Whether a gallery work offers 「この1文で作ってみる」 / 「同じ1文」: it must have a sentence of its own. */
export const hasOwnSentence = item => !!item?.sentence && item.hasSentence !== false;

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
