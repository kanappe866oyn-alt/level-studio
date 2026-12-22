import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, safeStorage, session, shell } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_URL, CONTENT_POLICY, isAppURL, resolveBundleFile, safeExternalURL } from './bundlePaths.mjs';
import { createAccountFlow, isAllowedPictureUrl } from './accountFlow.mjs';
import { createStageFlow } from './stageFlow.mjs';
import { createGalleryFlow } from './galleryFlow.mjs';
import { createAIFlow } from './aiFlow.mjs';
import { createAccountPageFlow } from './accountPageFlow.mjs';
import { createAccountStore } from './accountStore.mjs';

// (2026-12-12, ch.77) Google sign-in server; LEVEL_STUDIO_SERVER points a dev build at wrangler pages dev.
const ACCOUNT_SERVER = (process.env.LEVEL_STUDIO_SERVER || 'https://level-studio.pages.dev').replace(/\/$/, '');
const PICTURE_LIMIT = 1024 * 1024;

async function fetchPicture(url) {
  if (!isAllowedPictureUrl(url)) return null;
  const response = await net.fetch(url, { signal: AbortSignal.timeout(15000) });   // (ch.78) never wait forever
  const type = response.headers.get('content-type') || '';
  if (!response.ok || !/^image\/(png|jpeg|webp|gif)$/.test(type.split(';')[0].trim())) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length <= PICTURE_LIMIT ? `data:${type.split(';')[0].trim()};base64,${bytes.toString('base64')}` : null;
}

// The page asks through desktop/preload.cjs; only the app's own page gets an answer.
function registerAccount(getWindow) {
  const flow = createAccountFlow({
    server: ACCOUNT_SERVER,
    openExternal: url => shell.openExternal(url),
    fetch: (url, init) => net.fetch(url, init),
    store: createAccountStore({ file: path.join(app.getPath('userData'), 'account.bin'), safeStorage }),
    fetchPicture,
    onSignedIn: () => { const win = getWindow(); if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } },
  });
  const handle = (channel, run) => ipcMain.handle(channel, event => (isAppURL(event.senderFrame?.url || '') ? run() : null));
  handle('account:me', () => flow.me());
  handle('account:sign-in', () => flow.signIn());
  handle('account:cancel', () => flow.cancel());
  handle('account:sign-out', () => flow.signOut());
  // (ch.78) saved stages: same guard, but the page's arguments are passed along
  const handleWith = (channel, run) => ipcMain.handle(channel, (event, ...args) => (isAppURL(event.senderFrame?.url || '') ? run(...args) : null));
  const stages = createStageFlow({ server: ACCOUNT_SERVER, fetch: (url, init) => net.fetch(url, init), token: flow.token });
  handleWith('stages:list', () => stages.list());
  handleWith('stages:save', request => stages.save({ id: request?.id, title: request?.title, base: request?.base, bytes: request?.bytes }));
  handleWith('stages:open', id => stages.open(id));
  handleWith('stages:rename', (id, title) => stages.rename(id, title));
  handleWith('stages:remove', id => stages.remove(id));
  // (2026-12-22) school gallery: same guard, same token
  const gallery = createGalleryFlow({ server: ACCOUNT_SERVER, fetch: (url, init) => net.fetch(url, init), token: flow.token });
  handleWith('gallery:list', request => gallery.list(request ?? {}));
  handleWith('gallery:open', id => gallery.open(id));
  handleWith('gallery:thumb', id => gallery.thumb(id));
  handleWith('gallery:publish', request => gallery.publish(request ?? {}));
  handleWith('gallery:remove', id => gallery.remove(id));
  handleWith('gallery:profile', () => gallery.profile());
  handleWith('gallery:set-profile', nickname => gallery.setProfile(nickname));
  handleWith('gallery:count', (kind, target) => gallery.count(kind, target));
  handleWith('gallery:schools', () => gallery.schools());
  // (2026-12-14, ch.79) AI proxy: the flow itself drops every field it does not know
  const ai = createAIFlow({ server: ACCOUNT_SERVER, fetch: (url, init) => net.fetch(url, init), token: flow.token });
  handleWith('ai:ask', request => ai.ask(request));
  handleWith('ai:usage', () => ai.usage());
  // (2026-12-15, ch.80) my page: a deleted account also drops the stored sign-in token, so the app shows signed out
  const accountPage = createAccountPageFlow({ server: ACCOUNT_SERVER, fetch: (url, init) => net.fetch(url, init), token: flow.token, onDeleted: () => flow.forget() });
  handleWith('account-page:get', () => accountPage.get());
  handleWith('account-page:set-key', key => accountPage.setKey(key));
  handleWith('account-page:delete-key', () => accountPage.deleteKey());
  handleWith('account-page:delete-account', confirm => accountPage.deleteAccount(confirm));
  handleWith('account-page:unlink', sub => accountPage.unlink(sub));
}

protocol.registerSchemesAsPrivileged([{ scheme: 'levelstudio', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

export async function startDesktop({ bundleRoot = path.join(app.getAppPath(), 'dist'), userData, show = true, downloadDirectory } = {}) {
  app.setName('LevelStudio');
  if (userData) app.setPath('userData', userData);
  await app.whenReady();
  protocol.handle('levelstudio', async request => {
    const file = await resolveBundleFile(bundleRoot, request.url, request.method);
    if (!file) return new Response('Not found', { status: 404 });
    const response = await net.fetch(pathToFileURL(file).href);
    const headers = new Headers(response.headers);
    headers.set('Content-Security-Policy', CONTENT_POLICY);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers });
  });
  const ses = session.defaultSession;
  const permitted = (contents, permission) => !!contents && isAppURL(contents.getURL()) && ['pointerLock', 'fullscreen'].includes(permission);
  ses.setPermissionRequestHandler((contents, permission, callback) => callback(permitted(contents, permission)));
  ses.setPermissionCheckHandler((contents, permission) => permitted(contents, permission));
  ses.on('will-download', (_event, item) => {
    if (downloadDirectory) item.setSavePath(path.join(downloadDirectory, path.basename(item.getFilename())));
    else item.setSaveDialogOptions({ title: 'ステージを書き出す', defaultPath: path.join(app.getPath('documents'), path.basename(item.getFilename())) });
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'ファイル', submenu: [{ role: 'quit', label: '終了' }] },
    { label: '編集', submenu: [{ role: 'undo', label: '元に戻す' }, { role: 'redo', label: 'やり直す' }, { type: 'separator' }, { role: 'cut', label: '切り取り' }, { role: 'copy', label: 'コピー' }, { role: 'paste', label: '貼り付け' }, { role: 'selectAll', label: 'すべて選択' }] },
    { label: '表示', submenu: [{ role: 'resetZoom', label: '標準の表示倍率' }, { role: 'zoomIn', label: '拡大' }, { role: 'zoomOut', label: '縮小' }, { role: 'togglefullscreen', label: '全画面表示' }] },
  ]));
  const createWindow = async () => {
    const win = new BrowserWindow({ width: 1440, height: 940, minWidth: 1024, minHeight: 720, show, backgroundColor: '#000000', title: 'LEVEL STUDIO デスクトップ',
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, webviewTag: false, preload: path.join(import.meta.dirname, 'preload.cjs') } });
    win.webContents.on('page-title-updated', event => { event.preventDefault(); win.setTitle('LEVEL STUDIO デスクトップ'); });
    win.webContents.on('will-navigate', (event, url) => { if (!isAppURL(url)) event.preventDefault(); });
    win.webContents.on('will-redirect', (event, url) => { if (!isAppURL(url)) event.preventDefault(); });
    win.webContents.setWindowOpenHandler(({ url }) => { const safe = safeExternalURL(url); if (safe) void shell.openExternal(safe); return { action: 'deny' }; });
    await win.loadURL(APP_URL);
    return win;
  };
  let win = null;
  registerAccount(() => win ?? BrowserWindow.getAllWindows()[0]);
  win = await createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow().catch(error => dialog.showErrorBox('起動できませんでした', error.message)); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  return win;
}
