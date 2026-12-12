// (2026-12-12, ch.77) The account corner at the top right of the top page and the editor.
// Hidden until the server answers; signing in is optional and never blocks building.
// Web: "ログイン" opens a small panel that loads Google's script and shows Google's own button.
// Desktop: the panel's button opens the default browser; the desktop main process finishes the sign-in.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createAccountClient, initials, loadGis } from '../core/account.js';
import '../account.css';

const PRIVACY_URL = 'https://level-studio.pages.dev/privacy';
const MESSAGES = {
  unavailable: '今はログインできません。時間をおいて試してください。',
  remembered: 'このPCではログインを覚えておけません。アプリを閉じるとログアウトします。',
};

function Badge({ user }) {
  const [broken, setBroken] = useState(false);
  if (user.picture && !broken) return <img className="account-badge" src={user.picture} alt="" width="28" height="28" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return <span className="account-badge account-badge-letter" aria-hidden="true">{initials(user.name, user.email)}</span>;
}

export default function AccountButton({ variant = 'editor' }) {
  const client = useMemo(() => createAccountClient(), []);
  const [account, setAccount] = useState(null);
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [message, setMessage] = useState('');
  const wrapper = useRef(null), toggle = useRef(null), googleSlot = useRef(null);
  const panelId = useId();

  useEffect(() => {
    let live = true;
    client.me().then(state => { if (live) setAccount(state); });
    return () => { live = false; };
  }, [client]);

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
  const signOut = async () => { setAccount(await client.signOut()); setOpen(false); };
  const buttonClass = variant === 'landing' ? 'lp-button lp-button-small lp-button-ghost account-toggle' : 'tbtn account-toggle';
  const signedIn = account.status === 'signed_in';

  return <div className={`account account-${variant}`} ref={wrapper}>
    <button type="button" ref={toggle} className={buttonClass} aria-expanded={open} aria-controls={panelId} onClick={() => (open ? close() : setOpen(true))}
      aria-label={signedIn ? `アカウント: ${account.user.name || account.user.email}` : undefined}>
      {signedIn ? <><Badge user={account.user} /><span className="account-name">{account.user.name || account.user.email}</span></> : 'ログイン'}
    </button>
    {open && <div id={panelId} className="account-panel" role="dialog" aria-label={signedIn ? 'アカウント' : 'ログイン'}>
      {signedIn ? <>
        <p className="account-who"><strong>{account.user.name}</strong><span>{account.user.email}</span></p>
        {account.remembered === false && <p className="account-note">{MESSAGES.remembered}</p>}
        <button type="button" className="tbtn account-action" onClick={signOut}>ログアウト</button>
      </> : <>
        <p>Googleアカウントでログインすると、次の回から作品の保存やAIキーの登録が使えます。</p>
        {client.isDesktop
          ? (waiting
            ? <div className="account-waiting" role="status"><span>ブラウザでログインしています…</span><button type="button" className="tbtn" onClick={close}>やめる</button></div>
            : <button type="button" className="tbtn account-action" onClick={desktopSignIn}>ブラウザでログイン</button>)
          : <div className="account-google" ref={googleSlot} />}
        {message && <p className="account-note" role="alert">{message}</p>}
        <a className="account-privacy" href={client.isDesktop ? PRIVACY_URL : '/privacy'} target="_blank" rel="noopener noreferrer">保存する情報について</a>
      </>}
    </div>}
  </div>;
}
