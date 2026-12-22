// (2026-12-15, ch.80) The my page window (spec 5-4), opened from the account menu on the top page and in the editor:
// who is signed in, the AI calls left, the person's own Gemini key (register / delete) and deleting the account.
// All the words come from src/core/accountPage.js; MyPageView only draws a state, MyPageDialog holds it.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createAccountPage, MY_PAGE_TEXT, keyRegisteredText, deleteConfirmText, keyMessage, myPageUsageText, pageMessage, loginLabel, linkMessage } from '../core/accountPage.js';
import { createAccountClient, loadGis, startMicrosoftLink } from '../core/account.js';
import { createAIProxy } from '../core/aiProxy.js';
import '../cloudStages.css';

const KEY_URL = 'https://aistudio.google.com/apikey';

// (ch.80) `held`: the picture the account button already shows (in the exe a data URL, as its CSP blocks remote
// pictures); used before the page's own
function Picture({ user, held }) {
  const [broken, setBroken] = useState(false);
  const src = held || user.picture;
  if (!src || broken) return null;
  return <img className="my-page-picture" src={src} alt="" width="48" height="48" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}

/**
 * (2026-12-22) Linked sign-ins: the list with 「外す」, and 「Googleをつなぐ」 (then Google's own button in `googleSlot`) /
 * 「Microsoftをつなぐ」. In the desktop app (canLink false) only the list and a line saying where to join one.
 */
function LoginsSection({ page, busy, canLink, microsoft, googleOpen, googleSlot, onLinkGoogle, onLinkMicrosoft, onUnlink, linkNote }) {
  const logins = Array.isArray(page.logins) ? page.logins : [];
  return <section className="my-page-section my-page-logins">
    <h3>{page.school ? MY_PAGE_TEXT.loginsHeadingSchool : MY_PAGE_TEXT.loginsHeading}</h3>
    <p className="cloud-note">{page.school ? MY_PAGE_TEXT.loginsExplainSchool : MY_PAGE_TEXT.loginsExplain}</p>
    {logins.length > 0 && <ul className="my-page-login-list">
      {logins.map(login => <li key={login.sub} className="my-page-key">
        <span>{loginLabel(login)}</span>
        <button type="button" className="tbtn" disabled={!!busy} onClick={() => onUnlink(login.sub)}>{MY_PAGE_TEXT.unlink}</button>
      </li>)}
    </ul>}
    {canLink
      ? <div className="cloud-buttons my-page-link-buttons">
        {googleOpen ? <div className="my-page-google" ref={googleSlot} /> : <button type="button" className="tbtn" disabled={!!busy} onClick={onLinkGoogle}>{MY_PAGE_TEXT.linkGoogle}</button>}
        {microsoft && <button type="button" className="tbtn" disabled={!!busy} onClick={onLinkMicrosoft}>{MY_PAGE_TEXT.linkMicrosoft}</button>}
      </div>
      : <p className="cloud-note">{MY_PAGE_TEXT.linkDesktop}</p>}
    {linkNote && <p className="cloud-message" role="alert">{linkNote}</p>}
  </section>;
}

/** One state of the window. page = GET /api/account body (null while loading or after a failure). */
export function MyPageView({ picture = '', page, usage, busy, message, keyDraft, onKeyDraft, keyNote, onRegister, onDeleteKey, dangerOpen, onOpenDanger, confirm, onConfirm, onDeleteAccount, onOpenAISettings = null, logins = null }) {
  const confirmId = useId();
  const key = page?.key || null;
  const canRegister = !!page?.keyReady && (!key || key.usable === false);
  return <>
    {busy && <p className="cloud-busy" role="status">{busy}</p>}
    {message && <p className="cloud-message" role="alert">{message}</p>}
    {page && <>
      <section className="my-page-who">
        <Picture user={page.user} held={picture} />
        <p><strong>{page.user.name}</strong><span>{page.user.email}</span></p>
      </section>
      {myPageUsageText(usage, !!key && key.usable !== false) && <p className="cloud-note">{myPageUsageText(usage, !!key && key.usable !== false)}</p>}

      <section className="my-page-section">
        <h3>{MY_PAGE_TEXT.keyHeading}</h3>
        {!page.keyReady && <p className="cloud-note">{MY_PAGE_TEXT.keyNotReady}</p>}
        {key && <div className="my-page-key">
          <span>{keyRegisteredText(key.last4, key.createdAt)}</span>
          <button type="button" className="tbtn" disabled={!!busy} onClick={onDeleteKey}>{MY_PAGE_TEXT.keyDelete}</button>
        </div>}
        {key?.usable === false && page.keyReady && <p className="cloud-message">{MY_PAGE_TEXT.keyUnusable}</p>}
        {canRegister && <form className="my-page-register" onSubmit={onRegister}>
          {!key && <p>{MY_PAGE_TEXT.keyExplain}</p>}
          <input type="password" aria-label={MY_PAGE_TEXT.keyPlaceholder} placeholder={MY_PAGE_TEXT.keyPlaceholder} value={keyDraft} autoComplete="off" spellCheck={false}
            disabled={!!busy} onChange={event => onKeyDraft(event.target.value)} />
          <div className="cloud-buttons">
            <a href={KEY_URL} target="_blank" rel="noopener noreferrer">{MY_PAGE_TEXT.keyGet}</a>
            <button type="submit" className="tbtn on" disabled={!!busy || !keyDraft.trim()}>{MY_PAGE_TEXT.keySubmit}</button>
          </div>
        </form>}
        {keyNote && <p className="cloud-message" role="alert">{keyNote}</p>}
        {/* (2026-12-18 final UI round) the one way into AI settings (local AI, model, a key for this browser only) */}
        {onOpenAISettings && <button type="button" className="tbtn" onClick={onOpenAISettings}>{MY_PAGE_TEXT.aiSettings}</button>}
      </section>

      {logins && <LoginsSection page={page} busy={busy} {...logins} />}

      <section className="my-page-section my-page-danger">
        <h3>{MY_PAGE_TEXT.dangerHeading}</h3>
        {dangerOpen
          ? <form onSubmit={onDeleteAccount}>
            <label htmlFor={confirmId}>{deleteConfirmText(page.stages)}</label>
            <input id={confirmId} type="text" value={confirm} autoComplete="off" disabled={!!busy} onChange={event => onConfirm(event.target.value)} />
            <div className="cloud-buttons">
              <button type="submit" className="tbtn my-page-delete" disabled={!!busy || confirm !== MY_PAGE_TEXT.deleteWord}>{MY_PAGE_TEXT.deleteButton}</button>
            </div>
          </form>
          : <button type="button" className="tbtn my-page-open-danger" disabled={!!busy} onClick={onOpenDanger}>{MY_PAGE_TEXT.deleteButton}</button>}
      </section>
    </>}
  </>;
}

/**
 * The window. picture: the picture the account button holds (shown first); onKeyChange: a key was registered or deleted (the editor asks its AI usage again);
 * onDeleted: the account is gone (the caller shows the signed-out state); onSignedOut: the server said signed out.
 */
export function MyPageDialog({ picture, onClose, onKeyChange, onDeleted, onSignedOut, onOpenAISettings = null }) {
  const client = useMemo(() => createAccountPage(), []);
  const aiProxy = useMemo(() => createAIProxy(), []);
  const titleId = useId();
  const dialog = useRef(null);
  const live = useRef(true);
  const [page, setPage] = useState(null);
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(MY_PAGE_TEXT.loading);
  const [message, setMessage] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [keyNote, setKeyNote] = useState('');
  const [dangerOpen, setDangerOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  // (2026-12-22) linked sign-ins
  const account = useMemo(() => createAccountClient(), []);
  const [config, setConfig] = useState(null);
  const [googleOpen, setGoogleOpen] = useState(false);
  const [linkNote, setLinkNote] = useState('');
  const googleSlot = useRef(null);
  const stopMicrosoft = useRef(null);

  useEffect(() => {
    live.current = true;
    const element = dialog.current;
    element.showModal();
    return () => { live.current = false; element.close(); };
  }, []);

  const signedOut = useCallback(code => { if (code === 'signed_out') onSignedOut?.(); }, [onSignedOut]);

  useEffect(() => {
    if (!client.canLink) return undefined;
    let alive = true;
    account.config().then(found => { if (alive) setConfig(found); });
    return () => { alive = false; stopMicrosoft.current?.(); };
  }, [client, account]);

  // the account and the calls left, asked together (on opening and after every change)
  const fetchPage = useCallback(() => Promise.all([client.get(), aiProxy.usage()]), [client, aiProxy]);
  const show = useCallback(([result, calls]) => {
    if (!live.current) return;
    setBusy('');
    if (calls?.ok) setUsage(calls);
    if (result.ok) { setPage(result); setMessage(''); } else { setMessage(pageMessage(result.code, MY_PAGE_TEXT.loadFailed)); signedOut(result.code); }
  }, [signedOut]);
  useEffect(() => { fetchPage().then(show); }, [fetchPage, show]);
  const load = async () => show(await fetchPage());

  const register = async event => {
    event.preventDefault();
    const key = keyDraft.trim();
    if (!key) return;
    setKeyNote(''); setBusy(MY_PAGE_TEXT.checking);
    const result = await client.setKey(key);
    if (!live.current) return;
    if (result.ok) { setKeyDraft(''); onKeyChange?.(); await load(); return; }
    setBusy('');
    setKeyNote(result.code === 'signed_out' ? MY_PAGE_TEXT.signedOut : keyMessage(result.code));
    signedOut(result.code);
  };
  const deleteKey = async () => {
    setKeyNote(''); setBusy(MY_PAGE_TEXT.deleting);
    const result = await client.deleteKey();
    if (!live.current) return;
    if (result.ok) { onKeyChange?.(); await load(); return; }
    setBusy('');
    setKeyNote(pageMessage(result.code, MY_PAGE_TEXT.deleteFailed));
    signedOut(result.code);
  };
  const deleteAccount = async event => {
    event.preventDefault();
    if (confirm !== MY_PAGE_TEXT.deleteWord) return;
    setMessage(''); setBusy(MY_PAGE_TEXT.deleting);
    const result = await client.deleteAccount(MY_PAGE_TEXT.deleteWord);
    if (!live.current) return;
    setBusy('');
    if (result.ok) { onDeleted?.(); return; }
    setMessage(pageMessage(result.code, MY_PAGE_TEXT.deleteFailed));
    signedOut(result.code);
  };

  const linked = async (code, logins) => {
    if (!live.current) return;
    setLinkNote(linkMessage(code));
    signedOut(code);
    if (logins) setPage(current => (current ? { ...current, logins } : current));
    else if (code === 'linked') await load();
  };
  // Google's own button appears after 「Googleをつなぐ」 (Google lets only its button hand out the account)
  useEffect(() => {
    if (!googleOpen || !config?.googleClientId) return undefined;
    let alive = true;
    loadGis().then(gis => {
      if (!alive || !googleSlot.current) return;
      gis.initialize({ client_id: config.googleClientId, callback: async ({ credential }) => {
        setLinkNote(''); setBusy(MY_PAGE_TEXT.linking);
        const result = await client.linkGoogle(credential);
        if (!live.current) return;
        setBusy(''); setGoogleOpen(false);
        await linked(result.ok ? 'linked' : result.code, result.ok ? result.logins : null);
      } });
      gis.renderButton(googleSlot.current, { theme: 'outline', size: 'medium', text: 'continue_with', locale: 'ja', shape: 'pill' });
    }).catch(() => { if (alive) { setGoogleOpen(false); setLinkNote(linkMessage('failed')); } });
    return () => { alive = false; };
  }, [googleOpen, config, client]); // eslint-disable-line react-hooks/exhaustive-deps
  const linkGoogle = () => { setLinkNote(''); if (config?.googleClientId) setGoogleOpen(true); else setLinkNote(linkMessage('failed')); };
  const linkMicrosoft = () => {
    setLinkNote('');
    stopMicrosoft.current?.();
    stopMicrosoft.current = startMicrosoftLink(path => client.startMicrosoftLink(path), flag => { stopMicrosoft.current = null; void linked(flag, null); });
  };
  const unlink = async sub => {
    setLinkNote(''); setBusy(MY_PAGE_TEXT.deleting);
    const result = await client.unlink(sub);
    if (!live.current) return;
    setBusy('');
    if (result.ok) setPage(current => (current ? { ...current, logins: result.logins } : current));
    else { setLinkNote(pageMessage(result.code, MY_PAGE_TEXT.deleteFailed)); signedOut(result.code); }
  };

  // Escape closes, except while a call is running (closing then would hide its answer)
  const close = () => { if (!busy || busy === MY_PAGE_TEXT.loading) onClose(); };
  return <dialog ref={dialog} className="cloud-dialog my-page" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }}>
    <header><h2 id={titleId}>{MY_PAGE_TEXT.open}</h2><button type="button" className="tbtn" onClick={close}>閉じる</button></header>
    <MyPageView picture={picture} page={page} usage={usage} busy={busy} message={message} keyDraft={keyDraft} onKeyDraft={setKeyDraft} keyNote={keyNote}
      onRegister={register} onDeleteKey={deleteKey} dangerOpen={dangerOpen} onOpenDanger={() => { setDangerOpen(true); setConfirm(''); }}
      confirm={confirm} onConfirm={setConfirm} onDeleteAccount={deleteAccount} onOpenAISettings={onOpenAISettings ? () => { onClose(); onOpenAISettings(); } : null}
      logins={{ canLink: client.canLink, microsoft: !!config?.microsoft, googleOpen, googleSlot, onLinkGoogle: linkGoogle, onLinkMicrosoft: linkMicrosoft, onUnlink: unlink, linkNote }} />
  </dialog>;
}
