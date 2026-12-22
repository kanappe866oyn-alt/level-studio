// (2026-12-22) 学内ギャラリー: the works of people at the same university, newest first, 24 at a time. A picture walks the
// work (onWalk), 「同じ1文 N件」 lists the works made from the same sentence, 「…」 has 「この1文で作ってみる」 (onTry) and,
// for own work, 「公開をやめる」 (an admin also gets 「管理者として消す」). The list itself is kept in galleryState.js, so
// coming back from a walk (Esc) shows the same list at the same place without reading it again.
// Opened from the top page (#gallery, nav 「ギャラリー」) and the editor (その他の操作 › 学内ギャラリー).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GALLERY_MESSAGES, galleryMessageFor } from '../core/galleryCloud.js';
import { GALLERY_TEXT as T, adminRemoveConfirmText, unpublishConfirmText } from './galleryText.js';
import { getGalleryState, resetGalleryState, setGalleryState, useGalleryState } from './galleryState.js';
import { PLAY_ONLY_TEXT } from './playOnly.js';
import './gallery.css';

const BASE = import.meta.env?.BASE_URL ?? '/';
// desktop app: the pictures come through the main process as data URLs; kept here so a remount does not fetch again
const desktopThumbs = new Map();
const pendingThumbs = new Set();
const thumbKey = item => `${item.id}:${item.updatedAt ?? ''}`;
const errorText = code => (code === 'not_school' ? GALLERY_MESSAGES.not_school : galleryMessageFor(code));

/** The 「…」 button and its menu. */
export function CardMenu({ item, admin, open, onToggle, onTry, onRemove, onAdminRemove }) {
  return <div className="gl-menu">
    <button type="button" className="gl-more" aria-label={T.more} aria-expanded={open} onClick={() => onToggle(item)}>…</button>
    {open && <div className="gl-menu-panel" role="group" aria-label={T.more}>
      <button type="button" onClick={() => onTry(item)}>{T.tryThis}</button>
      {item.mine && <button type="button" onClick={() => onRemove(item)}>{T.unpublish}</button>}
      {admin && !item.mine && <button type="button" className="gl-danger" onClick={() => onAdminRemove(item)}>{T.adminRemove}</button>}
    </div>}
  </div>;
}

/** One work. Pictures load when the card comes into view (desktop app only; the web uses the URL directly). */
function GalleryCard({ item, src, loadThumb, showSame, admin, menuOpen, onWalk, onOpenSame, menu }) {
  const card = useRef(null);
  useEffect(() => {
    if (src || !loadThumb) return undefined;
    const element = card.current;
    if (typeof IntersectionObserver !== 'function' || !element) { loadThumb(item); return undefined; }
    const watch = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { watch.disconnect(); loadThumb(item); }
    }, { rootMargin: '200px' });
    watch.observe(element);
    return () => watch.disconnect();
  }, [src, loadThumb, item]);
  return <li className={`gl-card ${menuOpen ? 'menu-open' : ''}`} ref={card}>
    <button type="button" className="gl-thumb" aria-label={T.walk(item.title)} onClick={() => onWalk(item)}>
      {src ? <img src={src} alt="" width="480" height="270" loading="lazy" decoding="async" /> : <span className="gl-thumb-empty" aria-hidden="true" />}
    </button>
    <p className="gl-sentence" title={item.sentence}>{item.sentence}</p>
    <div className="gl-meta">
      <span className="gl-name">{item.nickname ?? T.noName}</span>
      <span className="gl-walks" title={T.walksLabel(item.walks ?? 0)}>{T.walks(item.walks ?? 0)}</span>
      {showSame && item.sameCount > 0 && <button type="button" className="gl-same" onClick={() => onOpenSame(item)}>{T.same(item.sameCount)}</button>}
      <CardMenu item={item} admin={admin} open={menuOpen} {...menu} />
    </div>
  </li>;
}

function Cards({ items, showSame, admin, menuFor, thumbFor, loadThumb, onWalk, onOpenSame, menu }) {
  return <ul className="gl-grid">{items.map(item => <GalleryCard key={item.id} item={item} src={thumbFor(item)} loadThumb={loadThumb} showSame={showSame} admin={admin}
    menuOpen={menuFor === item.id} onWalk={onWalk} onOpenSame={onOpenSame} menu={menu} />)}</ul>;
}

/** The page drawn from its state (no server calls here). list: { status, code, school, admin, items, next };
 * sentence: null | { key, text, status, items, next }. */
export function GalleryView({ list, sentence, schools, school, message, opening = false, backLabel, rootRef, sentinelRef, menuFor = null, loadingMore = false,
  thumbFor, loadThumb = null, onBack, onWalk, onTry, onOpenSame, onAll, onRemove, onAdminRemove, onPickSchool, onRetry, onToggleMenu = () => {} }) {
  const admin = !!list?.admin;
  const failed = list?.status === 'error';
  const menu = { onToggle: onToggleMenu, onTry, onRemove, onAdminRemove };
  const shown = sentence ?? list;
  const loading = !list || list.status === 'loading' || sentence?.status === 'loading';
  return <div className="gl" ref={rootRef} tabIndex={-1} role="document" aria-labelledby="gl-title">
    <header className="gl-header">
      <div className="gl-wrap gl-header-row">
        <div className="gl-heading">
          <img src={`${BASE}brand/logo-mark-128.webp`} alt="" width="28" height="28" />
          <h1 id="gl-title">{T.title}</h1>
          {!failed && list?.school?.label && <span className="gl-school">{list.school.label}</span>}
          {!failed && admin && schools && <select className="gl-pick" aria-label={T.school} value={school} onChange={event => onPickSchool(event.target.value)}>
            <option value="">{T.ownSchool}</option>
            {schools.map(s => <option key={s.school} value={s.school}>{T.schoolOption(s)}</option>)}
          </select>}
        </div>
        <button type="button" className="gl-back" onClick={onBack}>{backLabel}</button>
      </div>
    </header>
    <main className="gl-wrap gl-main">
      {message && <p className="gl-message" role="alert">{message}</p>}
      {opening && <p className="gl-state gl-state-small" role="status">{PLAY_ONLY_TEXT.opening}</p>}
      {failed ? <div className="gl-state">
        <p>{errorText(list.code)}</p>
        {list.code !== 'not_school' && <button type="button" className="gl-back" onClick={onRetry}>{T.retry}</button>}
      </div> : <>
        {sentence && <div className="gl-sentence-head">
          <button type="button" className="gl-all" onClick={onAll}>{T.all}</button>
          <p className="gl-kicker">{T.sameHeading}</p>
          <h2>{sentence.text}</h2>
        </div>}
        {loading && !shown?.items?.length && <p className="gl-state" role="status">{T.loading}</p>}
        {!loading && !sentence && list.items.length === 0 && <p className="gl-state">{T.empty}</p>}
        {shown?.items?.length > 0 && <Cards items={shown.items} showSame={!sentence} admin={admin} menuFor={menuFor} thumbFor={thumbFor} loadThumb={loadThumb}
          onWalk={onWalk} onOpenSame={onOpenSame} menu={menu} />}
        {shown?.next && <div className="gl-sentinel" ref={sentinelRef} aria-hidden="true" />}
        {loadingMore && <p className="gl-state gl-state-small" role="status">{T.loading}</p>}
      </>}
    </main>
  </div>;
}

const dropItem = (state, id, key) => {
  const without = part => (part?.items ? { ...part, items: part.items.filter(i => i.id !== id).map(i => (i.sentenceKey === key ? { ...i, sameCount: Math.max(0, (i.sameCount ?? 0) - 1) } : i)) } : part);
  return { list: without(state.list), sentence: without(state.sentence) };
};

export default function GalleryPage({ cloud, backLabel = T.back, onBack, onWalk, onTry, initialSentenceKey = null }) {
  const [kept, setKept] = useGalleryState();
  // a line left by a walk that could not open (kept state: notice) shows until the next message
  const [ownMessage, setOwnMessage] = useState('');
  const setMessage = useCallback(text => { setOwnMessage(text); if (getGalleryState().notice) setGalleryState({ notice: null }); }, []);
  const message = ownMessage || kept.notice || '';
  const [menuFor, setMenuFor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [, setThumbTick] = useState(0);
  const root = useRef(null), sentinel = useRef(null), live = useRef(true), more = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const loadList = useCallback(async school => {
    setKept({ list: { status: 'loading', items: null, next: null }, sentence: null, scrollTop: 0, listScrollTop: 0 });
    const result = await cloud.list(school ? { school } : {});
    if (!live.current) return;
    if (!result?.ok) {
      // never signed in and a lapsed sign-in both need a university sign-in first
      setKept({ list: { status: 'error', code: result?.code === 'signed_out' ? 'not_school' : result?.code, items: [], next: null } });
      return;
    }
    setKept({ list: { status: 'ready', school: result.school ?? null, admin: !!result.admin, items: result.items ?? [], next: result.next ?? null } });
    if (result.admin && !getGalleryState().schools && cloud.schools) {
      const answer = await cloud.schools();
      if (live.current && answer?.ok) setKept({ schools: answer.schools });
    }
  }, [cloud, setKept]);

  const openSentence = useCallback(async (key, text) => {
    const now = getGalleryState();
    setKept({ sentence: { key, text, status: 'loading', items: null, next: null }, listScrollTop: root.current?.scrollTop ?? now.scrollTop });
    if (root.current) root.current.scrollTop = 0;
    void cloud.count('compare', key);
    const result = await cloud.list({ sentenceKey: key, ...(now.school ? { school: now.school } : {}) });
    if (!live.current || getGalleryState().sentence?.key !== key) return;
    if (!result?.ok) { setMessage(galleryMessageFor(result?.code)); setKept({ sentence: null }); return; }
    const items = result.items ?? [];
    setKept({ sentence: { key, text: text || items[0]?.sentence || '', status: 'ready', items, next: result.next ?? null } });
  }, [cloud, setKept, setMessage]);

  // first open: read the list (and the same-sentence view when asked); a return from a walk keeps what is there
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const now = getGalleryState();
      if (!now.list) void loadList(now.school).then(() => { if (initialSentenceKey && live.current) void openSentence(initialSentenceKey, ''); });
      else if (initialSentenceKey && now.sentence?.key !== initialSentenceKey) void openSentence(initialSentenceKey, '');
    });
    return () => { cancelled = true; };
  }, [loadList, openSentence, initialSentenceKey]);

  // back at the same place; the place is remembered when the page closes
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return undefined;
    element.scrollTop = getGalleryState().scrollTop;
    element.focus({ preventScroll: true });
    return () => { setKept({ scrollTop: element.scrollTop }); };
  }, [setKept]);

  const loadMore = useCallback(async () => {
    const now = getGalleryState();
    const part = now.sentence ?? now.list;
    if (more.current || !part?.next || part.status !== 'ready') return;
    more.current = true; setLoadingMore(true);
    const query = { cursor: part.next, ...(now.sentence ? { sentenceKey: now.sentence.key } : {}), ...(now.school ? { school: now.school } : {}) };
    const result = await cloud.list(query);
    more.current = false;
    if (!live.current) return;
    setLoadingMore(false);
    if (!result?.ok) { setMessage(galleryMessageFor(result?.code)); return; }
    const field = now.sentence ? 'sentence' : 'list';
    setKept(state => {
      const current = state[field];
      if (!current || (field === 'sentence' && current.key !== now.sentence.key)) return {};
      const seen = new Set(current.items.map(i => i.id));
      return { [field]: { ...current, items: [...current.items, ...(result.items ?? []).filter(i => !seen.has(i.id))], next: result.next ?? null } };
    });
  }, [cloud, setKept, setMessage]);

  // the next 24 when the bottom comes into view
  const shown = kept.sentence ?? kept.list;
  const hasNext = !!shown?.next;
  useEffect(() => {
    const element = sentinel.current;
    if (!hasNext || !element || typeof IntersectionObserver !== 'function') return undefined;
    const watch = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) void loadMore(); }, { root: root.current, rootMargin: '400px' });
    watch.observe(element);
    return () => watch.disconnect();
  }, [hasNext, loadMore, shown?.items?.length]);

  const back = useCallback(() => { resetGalleryState(); onBack?.(); }, [onBack]);
  // Escape: closes the 「…」 menu, else goes back (as on the how-to page); not while a dialog is open
  useEffect(() => {
    const key = event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (menuFor) { setMenuFor(null); return; }
      if (document.querySelector('dialog[open]')) return;
      back();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [back, menuFor]);
  useEffect(() => {
    if (!menuFor) return undefined;
    const outside = event => { if (!event.target.closest?.('.gl-menu')) setMenuFor(null); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menuFor]);

  const thumbFor = item => (cloud.isDesktop ? desktopThumbs.get(thumbKey(item)) ?? null : cloud.thumbUrl(item));
  const loadThumb = useCallback(async item => {
    const key = thumbKey(item);
    if (desktopThumbs.has(key) || pendingThumbs.has(key)) return;
    pendingThumbs.add(key);
    const result = await cloud.thumb(item.id);
    pendingThumbs.delete(key);
    if (result?.ok && typeof result.dataUrl === 'string') { desktopThumbs.set(key, result.dataUrl); if (live.current) setThumbTick(n => n + 1); }
  }, [cloud]);

  const takeDown = async (item, confirmText) => {
    setMenuFor(null);
    if (!window.confirm(confirmText(item.title))) return;
    setMessage('');
    const result = await cloud.remove(item.id);
    if (!live.current) return;
    if (result?.ok || result?.code === 'not_found') setKept(state => dropItem(state, item.id, item.sentenceKey));
    if (!result?.ok) setMessage(galleryMessageFor(result?.code));
  };
  const walk = item => {
    if (getGalleryState().opening) return; // one work at a time
    setMenuFor(null); setMessage(''); setKept({ scrollTop: root.current?.scrollTop ?? 0 }); onWalk?.(item);
  };
  const tryThis = item => { setMenuFor(null); setKept({ scrollTop: root.current?.scrollTop ?? 0 }); onTry?.(item); };
  const all = () => {
    const to = getGalleryState().listScrollTop ?? 0;
    setKept({ sentence: null });
    requestAnimationFrame(() => { if (root.current) root.current.scrollTop = to; });
  };
  const pickSchool = school => { setMessage(''); setKept({ school }); void loadList(school); };

  return <GalleryView list={kept.list} sentence={kept.sentence} schools={kept.schools} school={kept.school} message={message} opening={!!kept.opening} backLabel={backLabel}
    rootRef={root} sentinelRef={sentinel} menuFor={menuFor} loadingMore={loadingMore} thumbFor={thumbFor} loadThumb={cloud.isDesktop ? loadThumb : null}
    onBack={back} onWalk={walk} onTry={tryThis} onOpenSame={item => { setMenuFor(null); setMessage(''); void openSentence(item.sentenceKey, item.sentence); }} onAll={all}
    onRemove={item => takeDown(item, unpublishConfirmText)} onAdminRemove={item => takeDown(item, adminRemoveConfirmText)}
    onPickSchool={pickSchool} onRetry={() => { setMessage(''); void loadList(getGalleryState().school); }}
    onToggleMenu={item => setMenuFor(id => (id === item.id ? null : item.id))} />;
}
