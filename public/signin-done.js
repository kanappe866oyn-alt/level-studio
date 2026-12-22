// (2026-12-22) Where the small Microsoft sign-in window ends (/api/auth/microsoft?return=/signin-done). It tells the
// LEVEL STUDIO page that opened it how the sign-in ended (BroadcastChannel, same site only) and closes itself.
export const SIGN_IN_CHANNEL = 'level-studio-sign-in';
const FLAGS = ['ok', 'failed', 'admin', 'cancelled', 'linked', 'taken', 'same'];

export const TEXT = {
  ok: 'ログインしました。このウィンドウを閉じてください。',
  cancelled: 'ログインをやめました。このウィンドウを閉じてください。',
  admin: 'このアカウントでログインするには、組織の管理者の承認が必要です。このウィンドウを閉じてください。',
  failed: 'ログインできませんでした。このウィンドウを閉じて、やり直してください。',
  // (2026-12-22) joining a personal account on my page
  linked: 'つなぎました。このウィンドウを閉じてください。',
  taken: 'このアカウントは別のLEVEL STUDIOアカウントで使われているため、つなげません。このウィンドウを閉じてください。',
  same: 'いまログインしているアカウントです。このウィンドウを閉じてください。',
};

export const flagOf = search => {
  const flag = new URLSearchParams(search).get('signin');
  return FLAGS.includes(flag) ? flag : 'failed';
};

if (typeof document !== 'undefined') {
  const flag = flagOf(location.search);
  try {
    const channel = new BroadcastChannel(SIGN_IN_CHANNEL);
    channel.postMessage({ signin: flag });
    channel.close();
  } catch { /* an old browser: the text below is all there is */ }
  document.getElementById('signin-done').textContent = TEXT[flag];
  setTimeout(() => window.close(), 300);
}
