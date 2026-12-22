// (2026-12-13, ch.78) Stages saved to the account: the list (open / rename / delete, with the usage line) used in the
// editor's 「保存した作品」 window and on the top page, and the small 「サーバーに保存」 window that asks for the name.
// Every failure is shown in plain words (messageFor) and never touches the work in progress.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { checkTitle, deleteConfirmText, formatBytes, formatSavedAt, messageFor, usageText, STAGE_LIMITS } from '../core/stageCloud.js';
import { galleryMessageFor } from '../core/galleryCloud.js';
import { GALLERY_TEXT, unpublishConfirmText } from '../gallery/galleryText.js';
import { SHARE_TEXT, shareMessageFor, shareUrl } from '../core/shareCloud.js';
import '../cloudStages.css';

const QUIET = new Set(['cancelled']);

/** The list. variant 'landing' is a whole section (children = its heading) and shows nothing, heading too, until the
 * first list answer arrives, so an unreachable server never flashes a heading or 「読み込んでいます…」. */
// onRenamed(id, title) / onDeleted(id) tell App, so the link to the stage this work came from stays right.
// (2026-12-22) gallery (optional, the school gallery client): a stage published there shows 「公開中」 and 「公開をやめる」.
// (2026-12-22, ch.94) shares (optional, the share-link client, web only): 「共有リンクを作る」, then 「共有中」 with copy and stop.
export default function CloudStages({ cloud, gallery = null, shares = null, onOpen, onSignedOut, onRenamed, onDeleted, variant = 'dialog', className = '', labelledBy, children }) {
  const [list, setList] = useState(null); // { stages, usage } once loaded
  const [busy, setBusy] = useState('読み込んでいます…');
  const [message, setMessage] = useState('');
  const [renaming, setRenaming] = useState(null); // { id, title }
  const [published, setPublished] = useState(() => new Map()); // stageId -> own gallery item
  // the own-items call answered: a school account (only then the hint 「エディタで開くと学内に公開できます」 shows)
  const [canPublish, setCanPublish] = useState(false);
  const [links, setLinks] = useState(() => new Map()); // stageId -> own share link
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  // result may be null (the desktop app answers null to a sender it does not know): the generic message then
  const fail = useCallback(result => {
    if (!live.current) return;
    const code = result?.code;
    if (code === 'signed_out') onSignedOut?.();
    if (!QUIET.has(code)) setMessage(messageFor(code));
  }, [onSignedOut]);

  const load = useCallback(async () => {
    setBusy('読み込んでいます…');
    const result = await cloud.list();
    if (!live.current) return;
    setBusy('');
    if (result?.ok) setList({ stages: result.stages ?? [], usage: result.usage ?? { count: 0, bytes: 0 } });
    else fail(result);
  }, [cloud, fail]);
  // own gallery items (at most 10, one page); anyone outside a school simply sees no marks
  const loadPublished = useCallback(async () => {
    if (!gallery) return;
    const result = await gallery.list({ mine: true });
    if (!live.current || !result?.ok) return;
    setCanPublish(true);
    setPublished(new Map((result.items ?? []).filter(item => item.mine && item.stageId).map(item => [item.stageId, item])));
  }, [gallery]);
  const loadLinks = useCallback(async () => {
    if (!shares?.canMake) return;
    const result = await shares.list();
    if (!live.current || !result?.ok) return;
    setLinks(new Map((result.links ?? []).map(link => [link.stageId, link])));
  }, [shares]);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) { void load(); void loadPublished(); void loadLinks(); } });
    return () => { cancelled = true; };
  }, [load, loadPublished, loadLinks]);

  const open = async stage => {
    setMessage(''); setBusy('読み込んでいます…');
    const result = await onOpen(stage);
    if (!live.current) return;
    setBusy('');
    if (!result?.ok) fail(result);
  };
  const rename = async event => {
    event.preventDefault();
    const title = checkTitle(renaming.title);
    if (!title) { setMessage(messageFor('bad_title')); return; }
    setMessage(''); setBusy('保存しています…');
    const result = await cloud.rename(renaming.id, title);
    if (!live.current) return;
    setBusy('');
    if (result?.ok) { onRenamed?.(renaming.id, result?.stage?.title ?? title); setRenaming(null); await load(); } else fail(result);
  };
  const remove = async stage => {
    if (!window.confirm(deleteConfirmText(stage.title))) return;
    setMessage(''); setBusy('消しています…');
    const result = await cloud.remove(stage.id);
    if (!live.current) return;
    setBusy('');
    if (result?.ok) { onDeleted?.(stage.id); await load(); void loadLinks(); } else fail(result);
  };

  const unpublish = async (stage, item) => {
    if (!window.confirm(unpublishConfirmText(item.title))) return;
    setMessage(''); setBusy('消しています…');
    const result = await gallery.remove(item.id);
    if (!live.current) return;
    setBusy('');
    if (!result?.ok && result?.code !== 'not_found') { setMessage(galleryMessageFor(result?.code)); return; }
    await loadPublished();
  };

  const copyLink = async link => {
    const url = shareUrl(link.id);
    try { await navigator.clipboard.writeText(url); if (live.current) setMessage(`${SHARE_TEXT.copied}：${url}`); }
    catch { window.prompt(SHARE_TEXT.copy, url); }
  };
  const makeLink = async stage => {
    if (!window.confirm(SHARE_TEXT.confirm)) return;
    setMessage(''); setBusy(SHARE_TEXT.making);
    const opened = await cloud.open(stage.id);
    const result = opened?.ok ? await shares.make({ stageId: stage.id, title: stage.title, project: opened.project }) : opened;
    if (!live.current) return;
    setBusy('');
    if (!result?.ok) { if (result?.code === 'signed_out') onSignedOut?.(); setMessage(shareMessageFor(result?.code)); return; }
    await loadLinks();
    await copyLink(result.link);
  };
  const stopLink = async (stage, link) => {
    if (!window.confirm(SHARE_TEXT.stopConfirm(stage.title))) return;
    setMessage(''); setBusy('止めています…');
    const result = await shares.stop(link.id);
    if (!live.current) return;
    setBusy('');
    if (!result?.ok && result?.code !== 'not_found') { setMessage(shareMessageFor(result?.code)); return; }
    await loadLinks();
  };

  // the top page shows nothing until the first list answer, and nothing at all when the server cannot be reached
  if (variant === 'landing' && !list) return null;

  const stages = list?.stages ?? [];
  const Frame = variant === 'landing' ? 'section' : 'div';
  // the list's class is cloud-in-dialog, not cloud-dialog: that one is the window itself (width, padding, border), and
  // giving it to the list too made the window scroll sideways
  return <Frame className={`cloud-stages ${variant === 'landing' ? 'cloud-landing' : 'cloud-in-dialog'} ${className}`.trim()} aria-labelledby={labelledBy} aria-busy={busy ? 'true' : 'false'}>
    {children}
    {list && <p className="cloud-usage">{usageText(list.usage)}</p>}
    {busy && <p className="cloud-busy" role="status">{busy}</p>}
    {message && <p className="cloud-message" role="alert">{message}</p>}
    {list && !stages.length && <p className="cloud-empty">まだ保存した作品はありません。エディタ右上のアカウントから「サーバーに保存」で残せます。</p>}
    {stages.length > 0 && <ul className="cloud-list">{stages.map(stage => <li key={stage.id} className="cloud-item">
      {renaming?.id === stage.id
        ? <form className="cloud-rename" onSubmit={rename}>
          <input type="text" aria-label="新しい名前" value={renaming.title} maxLength={STAGE_LIMITS.title * 2} autoFocus
            onChange={event => setRenaming({ id: stage.id, title: event.target.value })} />
          <button type="submit" className="tbtn" disabled={!!busy}>決定</button>
          <button type="button" className="tbtn" onClick={() => setRenaming(null)}>やめる</button>
        </form>
        : <CloudStageInfo stage={stage} isPublished={published.has(stage.id)} canPublish={canPublish} isShared={links.has(stage.id)} />}
      {renaming?.id !== stage.id && <div className="cloud-actions">
        <button type="button" className="tbtn cloud-open" disabled={!!busy} onClick={() => open(stage)}>開く</button>
        <button type="button" className="tbtn" disabled={!!busy} onClick={() => { setMessage(''); setRenaming({ id: stage.id, title: stage.title }); }}>名前を変える</button>
        {published.has(stage.id) && <button type="button" className="tbtn" disabled={!!busy} onClick={() => unpublish(stage, published.get(stage.id))}>{GALLERY_TEXT.unpublish}</button>}
        {shares?.canMake && (links.has(stage.id)
          ? <><button type="button" className="tbtn" disabled={!!busy} onClick={() => copyLink(links.get(stage.id))}>{SHARE_TEXT.copy}</button>
            <button type="button" className="tbtn" disabled={!!busy} onClick={() => stopLink(stage, links.get(stage.id))}>{SHARE_TEXT.stop}</button></>
          : <button type="button" className="tbtn" disabled={!!busy} onClick={() => makeLink(stage)}>{SHARE_TEXT.make}</button>)}
        <button type="button" className="tbtn" disabled={!!busy} onClick={() => remove(stage)}>消す</button>
      </div>}
    </li>)}</ul>}
  </Frame>;
}

/** A saved stage's name, 「公開中」 when it is in the school gallery, else (school accounts only) the hint how to publish it. */
export function CloudStageInfo({ stage, isPublished, canPublish, isShared = false }) {
  return <div className="cloud-info">
    <strong>{stage.title}{isPublished && <span className="cloud-published">{GALLERY_TEXT.published}</span>}{isShared && <span className="cloud-published">{SHARE_TEXT.sharing}</span>}</strong>
    <span>{formatSavedAt(stage.updatedAt)}・{formatBytes(stage.bytes)}</span>
    {canPublish && !isPublished && <span className="cloud-hint">{GALLERY_TEXT.publishHint}</span>}
  </div>;
}

function useModal(onClose) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return { ref: dialog, onCancel: event => { event.preventDefault(); onClose(); } };
}

/** The editor's 「保存した作品」 window. */
export function CloudStagesDialog({ cloud, gallery = null, shares = null, onOpen, onSignedOut, onRenamed, onDeleted, onClose }) {
  const modal = useModal(onClose);
  const titleId = useId();
  return <dialog {...modal} className="cloud-dialog" aria-labelledby={titleId}>
    <header><h2 id={titleId}>保存した作品</h2><button type="button" className="tbtn" onClick={onClose}>閉じる</button></header>
    <CloudStages cloud={cloud} gallery={gallery} shares={shares} onOpen={onOpen} onSignedOut={onSignedOut} onRenamed={onRenamed} onDeleted={onDeleted} variant="dialog" />
  </dialog>;
}

/** The 「サーバーに保存」 window: the name (editable), then onSave(title) -> { ok } | { ok:false, code }. */
export function CloudSaveDialog({ initialTitle, overwriting, onSave, onSignedOut, onClose }) {
  const titleId = useId();
  const [title, setTitle] = useState(initialTitle);
  const [busy, setBusy] = useState(false);
  // Escape does nothing while saving: closing then would let a second save start alongside this one
  const modal = useModal(() => { if (!busy) onClose(); });
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const submit = async event => {
    event.preventDefault();
    const clean = checkTitle(title);
    if (!clean) { setMessage(messageFor('bad_title')); return; }
    setBusy(true); setMessage('');
    const result = await onSave(clean);
    setBusy(false);
    if (result?.ok) { setDone(true); return; }
    if (result?.code === 'signed_out') onSignedOut?.();
    if (!QUIET.has(result?.code)) setMessage(messageFor(result?.code));
  };
  return <dialog {...modal} className="cloud-dialog cloud-save" aria-labelledby={titleId}>
    <header><h2 id={titleId}>{overwriting ? 'サーバーに保存（上書き）' : 'サーバーに保存'}</h2></header>
    {done ? <>
      <p role="status">サーバーに保存しました。</p>
      <div className="cloud-buttons"><button type="button" className="tbtn" onClick={onClose} autoFocus>閉じる</button></div>
    </> : <form onSubmit={submit}>
      <label className="cloud-field">作品の名前<input type="text" value={title} maxLength={STAGE_LIMITS.title * 2} disabled={busy} autoFocus onChange={event => setTitle(event.target.value)} /></label>
      {overwriting && <p className="cloud-note">サーバーの「{overwriting}」を、今の作品で上書きします。</p>}
      {busy && <p className="cloud-busy" role="status">保存しています…</p>}
      {message && <p className="cloud-message" role="alert">{message}</p>}
      <div className="cloud-buttons">
        <button type="submit" className="tbtn on" disabled={busy}>保存する</button>
        <button type="button" className="tbtn" disabled={busy} onClick={onClose}>やめる</button>
      </div>
    </form>}
  </dialog>;
}
