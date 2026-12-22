// (2026-12-12, ch.77) The account corner at the top right of the top page and the editor.
// Hidden until the server answers; signing in is optional and never blocks building.
// Web: "ログイン" opens a small panel that loads Google's script and shows Google's own button.
// Desktop: the panel's button opens the default browser; the desktop main process finishes the sign-in.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createAccountClient, initials, loadGis, startMicrosoftSignIn, takeSigninFlag } from '../core/account.js';
import { MY_PAGE_TEXT, linkMessage } from '../core/accountPage.js';
import { MyPageDialog } from './MyPage.jsx';
import '../account.css';

const PRIVACY_URL = 'https://level-studio.pages.dev/privacy';
const MESSAGES = {
  unavailable: '今はログインできません。時間をおいて試してください。',
  remembered: 'このPCではログインを覚えておけません。アプリを閉じるとログアウトします。',
  admin: 'このアカウントでログインするには、組織の管理者の承認が必要です。',
};
// (2026-12-22) what each end of the Microsoft sign-in says (ok: nothing; cancelled: the person chose to stop)
// (2026-12-22) linked / taken / same: joining a personal account on my page came back in this window
const FLAG_MESSAGES = { failed: MESSAGES.unavailable, admin: MESSAGES.admin, linked: 'つなぎました', taken: linkMessage('taken'), same: linkMessage('same') };

/** Microsoft's four-square mark, for the 「Microsoftでログイン」 button. */
const MicrosoftMark = () => <svg className="account-microsoft-mark" viewBox="0 0 21 21" width="18" height="18" aria-hidden="true">
  <rect x="1" y="1" width="9" height="9" fill="#f25022" /><rect x="11" y="1" width="9" height="9" fill="#7fba00" />
  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" /><rect x="11" y="11" width="9" height="9" fill="#ffb900" />
</svg>;

function Badge({ user }) {
  const [broken, setBroken] = useState(false);
  if (user.picture && !broken) return <img className="account-badge" src={user.picture} alt="" width="28" height="28" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className="account-badge account-badge-letter" aria-hidden="true">{initials(user.name, user.email)}</span>;
}

// (2026-12-13, ch.78) `cloud` = { save(asNew), openList() } adds the stage-saving items for a signed-in person (editor only).
// `onAccountChange` reports the state upward; a new `refreshKey` asks the server again (a stage call said signed_out).
// (2026-12-15, ch.80) 「マイページ」 opens MyPageDialog; `onAIKeyChange` is told when a key was registered or deleted.
export default function AccountButton({ variant = 'editor', cloud, onAccountChange, refreshKey = 0, onAIKeyChange, onOpenAISettings = null }) {
  const client = useMemo(() => createAccountClient(), []);
  const [account, setAccount] = useState(null);
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState('');
  const [myPage, setMyPage] = useState(false);
  // said next to the button after the account was deleted, or (2026-12-22) how a same-window Microsoft sign-in
  // ended (the browser had blocked the small window, so the page itself went and came back with ?signin=)
  const [notice, setNotice] = useState(() => (client.isDesktop ? '' : FLAG_MESSAGES[takeSigninFlag()?.flag] || ''));
  const [microsoft, setMicrosoft] = useState(false); // the server has the Microsoft sign-in set up
  const stopMicrosoft = useRef(null);
  const wrapper = useRef(null), toggle = useRef(null), googleSlot = useRef(null);
  const panelId = useId();

  useEffect(() => {
    let live = true;
    client.me().then(state => { if (live) setAccount(state); });
    return () => { live = false; };
  }, [client, refreshKey]);

  useEffect(() => { if (account) onAccountChange?.(account); }, [account, onAccountChange]);

  // (2026-12-22) ...and the ?signin= leaves the address, so a reload does not say it again
  useEffect(() => {
    const taken = client.isDesktop ? null : takeSigninFlag();
    if (taken) history.replaceState(history.state, '', taken.rest);
  }, [client]);
  useEffect(() => () => stopMicrosoft.current?.(), []);

  const close = () => {
    if (waiting) void client.cancel();
    setWaiting(false); setOpen(false); setMessage('');
  };

  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!wrapper.current?.contains(event.target)) close(); };
    const escape = event => { if (event.key === 'Escape') { event.stopPropagation(); close(); toggle.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape, true);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape, true); };
  });

  // Web: Google's own button, loaded only once the panel is open.
  useEffect(() => {
    if (!open || client.isDesktop || account?.status !== 'signed_out') return;
    let live = true;
    (async () => {
      const config = await client.config();
      if (!live) return;
      if (!config) { setMessage(MESSAGES.unavailable); return; }
      setMicrosoft(config.microsoft);
      try {
        const gis = await loadGis();
        if (!live || !googleSlot.current) return;
        gis.initialize({ client_id: config.googleClientId, callback: async ({ credential }) => {
          const state = await client.signInWithCredential(credential);
          if (state.status === 'signed_in') { setAccount(state); setOpen(false); setMessage(''); } else setMessage(MESSAGES.unavailable);
        } });
        gis.renderButton(googleSlot.current, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ja', shape: 'pill' });
      } catch { if (live) setMessage(MESSAGES.unavailable); }
    })();
    return () => { live = false; };
  }, [open, client, account?.status]);

  if (!account || !['signed_in', 'signed_out'].includes(account.status)) return null;

  const desktopSignIn = async () => {
    setWaiting(true); setMessage('');
    const state = await client.signIn();
    setWaiting(false);
    if (state.status === 'signed_in') { setAccount(state); setOpen(false); }
    else if (state.status !== 'cancelled') setMessage(MESSAGES.unavailable);
  };
  const microsoftSignIn = () => {
    setMessage('');
    stopMicrosoft.current?.();
    stopMicrosoft.current = startMicrosoftSignIn(async flag => {
      stopMicrosoft.current = null;
      if (flag !== 'ok') { if (FLAG_MESSAGES[flag]) setMessage(FLAG_MESSAGES[flag]); return; }
      const state = await client.me();
      if (state.status === 'signed_in') { setAccount(state); setOpen(false); setMessage(''); } else setMessage(MESSAGES.unavailable);
    });
  };
  const signOut = async () => { setAccount(await client.signOut()); setOpen(false); };
  const recheck = async () => setAccount(await client.me());
  const buttonClass = variant === 'landing' ? 'lp-button lp-button-small lp-button-ghost account-toggle' : 'tbtn account-toggle';
  const signedIn = account.status === 'signed_in';

  return <div className={`account account-${variant}`} ref={wrapper}>
    <button type="button" ref={toggle} className={buttonClass} aria-expanded={open} aria-controls={panelId} onClick={() => { setNotice(''); if (open) close(); else setOpen(true); }}
      aria-label={signedIn ? `アカウント: ${account.user.name || account.user.email}` : undefined}>
      {signedIn ? <><Badge user={account.user} /><span className="account-name">{account.user.name || account.user.email}</span></> : 'ログイン'}
    </button>
    {open && <div id={panelId} className="account-panel" role="dialog" aria-label={signedIn ? 'アカウント' : 'ログイン'}>
      {signedIn ? <>
        <p className="account-who"><strong>{account.user.name}</strong><span>{account.user.email}</span></p>
        {account.remembered === false && <p className="account-note">{MESSAGES.remembered}</p>}
        {signedIn && cloud && <div className="account-cloud" role="group" aria-label="サーバーの作品">
          <button type="button" className="tbtn account-action" onClick={() => { setOpen(false); cloud.save(false); }}>サーバーに保存</button>
          <button type="button" className="account-link" onClick={() => { setOpen(false); cloud.save(true); }}>別の作品として保存</button>
          <button type="button" className="tbtn account-action" onClick={() => { setOpen(false); cloud.openList(); }}>保存した作品</button>
        </div>}
        <button type="button" className="tbtn account-action" onClick={() => { setOpen(false); setMyPage(true); }}>{MY_PAGE_TEXT.open}</button>
        <button type="button" className="tbtn account-action" onClick={signOut}>ログアウト</button>
      </> : <>
        <p>ログインすると、次の回から作品の保存やAIキーの登録が使えます。</p>
        {client.isDesktop
          ? (waiting
            ? <div className="account-waiting" role="status"><span>ブラウザでログインしています…</span><button type="button" className="tbtn" onClick={close}>やめる</button></div>
            : <button type="button" className="tbtn account-action" onClick={desktopSignIn}>ブラウザでログイン</button>)
          : <>
            <div className="account-google" ref={googleSlot} />
            {microsoft && <button type="button" className="account-microsoft" onClick={microsoftSignIn}><MicrosoftMark />Microsoftでログイン</button>}
          </>}
        {message && <p className="account-note" role="alert">{message}</p>}
        <a className="account-privacy" href={client.isDesktop ? PRIVACY_URL : '/privacy'} target="_blank" rel="noopener noreferrer">保存する情報について</a>
      </>}
    </div>}
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {myPage && signedIn && <MyPageDialog picture={account.user.picture} onClose={() => { setMyPage(false); toggle.current?.focus(); }} onKeyChange={onAIKeyChange} onSignedOut={recheck} onOpenAISettings={onOpenAISettings}
      onDeleted={() => { setMyPage(false); setAccount({ status: 'signed_out' }); setNotice(MY_PAGE_TEXT.deleteDone); }} />}
  </div>;
}
