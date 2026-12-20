// (2026-12-20) Pictures of the editor for the how-to page (src/guide), with where each button is.
// Needs a dev server that is already running (BASE, default http://localhost:5173).
//   npx electron tools/guide_shots.mjs            -> public/guide/*.webp and output/guide-shots/rects.json
// The account is an example made here (API answers are mocked inside this window only), so the signed-in menu and
// the my page can be pictured without signing in. Calls to the Gemini API are blocked: stages are read locally.
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, net, session } from 'electron';

const base = process.env.BASE || 'http://localhost:5173';
const outPictures = path.resolve(process.env.OUT || 'public/guide');
const outRects = path.resolve('output/guide-shots');
fs.mkdirSync(outPictures, { recursive: true });
fs.mkdirSync(outRects, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MODELS = process.env.MODELS || 'output/guide-shots/models';
const W = 1280, H = 720, ZOOM = 0.8;

const now = Date.now();
const EXAMPLE_USER = { name: 'あなたの名前', email: 'you@example.com', picture: null };
const MOCK = {
  'GET /api/auth/me': { user: EXAMPLE_USER },
  'GET /api/account': { user: EXAMPLE_USER, key: null, keyReady: true, stages: 2 },
  'GET /api/ai/usage': { ready: true, used: 3, limit: 20, resetAt: now + 6 * 3600e3 },
  'GET /api/stages': { stages: [
    { id: 'example-1', title: '湖の時計塔の町', bytes: 812000, createdAt: now - 864e5, updatedAt: now - 3600e3 },
    { id: 'example-2', title: '砂漠のバザール', bytes: 640000, createdAt: now - 2 * 864e5, updatedAt: now - 864e5 },
  ], usage: { count: 2, bytes: 1452000 }, limits: { count: 20, bytes: 50e6 } },
};

// in-page helpers: find an element (by selector, optionally by its text) and give its box; click it
const HELPERS = `(() => {
  const find = (sel, text) => [...document.querySelectorAll(sel)].find(e => (!text || e.textContent.includes(text)) && e.getBoundingClientRect().width > 0);
  window.__rect = (sel, text) => { const e = find(sel, text); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
  window.__click = (sel, text) => { const e = find(sel, text); if (!e) return false; e.click(); return true; };
  window.__type = (sel, value) => { const e = find(sel); const set = Object.getOwnPropertyDescriptor(e.constructor.prototype, 'value').set; set.call(e, value); e.dispatchEvent(new Event('input', { bubbles: true })); return true; };
  window.__pick = (sel, value) => { const e = find(sel); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(e, value); e.dispatchEvent(new Event('change', { bubbles: true })); return true; };
  window.__wait = async (sel, text, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (find(sel, text)) return true; await new Promise(r => setTimeout(r, 250)); } return false; };
})()`;

// each picture: where to start, what to do, which boxes to measure ({ name: [selector, text?] })
const SHOTS = [
  { name: 'before', url: '/', steps: [
    `__click('.lp-button', 'エディタを開く')`, `__wait('.dg-input')`, `__wait('.scene-action', 'GLB出力')`, 2500,
  ], rects: {
    input: ['.dg-input'], modes: ['.dg-modes'], examples: ['.dg-examples'], go: ['.dg-go'], ai: ['.ai-settings-summary'],
    dummy: ['.checkline', '人型モデル'], research: ['.ls-research'], parts: ['#hierarchy-panel .h-list'], history: ['.ls-history'],
    brand: ['.studio-brand'], focus: ['.focus-toggle'], save: ['.toolbar .tbtn', '保存'], options: ['.toolbar-options > .tbtn'],
    autosave: ['.autosave-status'], account: ['.account-toggle'], play: ['.play-btn'], glb: ['.scene-action', 'GLB'], inspector: ['#inspector-panel'], clear: ['.ls-clear'],
    leftToggle: ['.sidebar-toggle.left'], rightToggle: ['.sidebar-toggle.right'],
  } },
  { name: 'after', url: '/?diorama=free-lake-canal_city-731', steps: [`__wait('.diorama-report')`, 6000], rects: {
    mode: ['.dr-mode'], title: ['.diorama-report h3'], story: ['.dr-story'], checks: ['.dr-score', '自動検査'], fidelity: ['.dr-fid-tab'],
    overview: ['.dr-head-actions .tbtn', '全景'], close: ['.dr-head-actions .tbtn', '閉じる'], current: ['.dg-current'], short: ['.dg-short'],
    variation: ['.dg-variation'], open: ['.dg-open'], parts: ['#hierarchy-panel .h-list'], editbar: ['.diorama-editbar'],
  } },
  { name: 'after-open', url: '/?diorama=free-lake-canal_city-731', steps: [`__wait('.dg-open')`, 5000, `__click('.dg-open')`, 1200], rects: {
    input: ['.dg-input'], modes: ['.dg-modes'], go: ['.dg-go'], variation: ['.dg-variation'], fold: ['.dg-fold'],
    rebuild: ['.dr-rebuild'], layout: ['.dr-layout'], theme: ['.dr-theme'], rebuildGo: ['.dr-rebuild-go'], checks: ['.dr-score', '自動検査'], fidelity: ['.dr-fid-tab'],
  } },
  { name: 'edit', url: '/', steps: [
    `__click('.lp-button', 'エディタを開く')`, `__wait('.dg-input')`, 1500,
    `__type('.dg-input', '2階建ての学校の中を歩いて、教室と図書室をめぐる')`, 300, `__click('.dg-go')`, `__wait('.diorama-report', '', 120000)`, 6000,
    `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('#hierarchy-panel .h-item', '教室')`, 1500, `__click('.diorama-editbar .tbtn', '複製')`, 4000,
  ], rects: {
    parts: ['#hierarchy-panel .h-list'], history: ['.ls-history'], target: ['.deb-target'], move: ['.diorama-editbar .tbtn', '動かす'], turn: ['.diorama-editbar .tbtn', '回す'],
    duplicate: ['.diorama-editbar .tbtn', '複製'], reroll: ['.diorama-editbar .tbtn', 'この部品を作り直す'], remove: ['.diorama-editbar .tbtn', '消す'],
    add: ['.deb-add'], floors: ['.deb-floors'], model: ['.diorama-editbar .tbtn', '自分のモデル'], ask: ['.deb-ask'], inspector: ['#inspector-panel .insp'], clear: ['.ls-clear'],
    reopen: ['.diorama-report-open'], note: ['.deb-note'],
  } },
  { name: 'model', url: '/?diorama=free-lake-canal_city-731', steps: [
    `__wait('.h-item')`, 5000, `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('#hierarchy-panel .h-item', '湖の島の主役')`, 1500,
    `__click('.diorama-editbar .tbtn', '自分のモデル')`, 1000, `__click('.deb-model-intro .tbtn', 'わかった')`, 300,
    { upload: ['.deb-model-file input:not([webkitdirectory])', `${MODELS}/my_tree.glb`] }, `__wait('.deb-model .tbtn', 'モデル一覧に入れる')`, 800,
    `__click('.deb-model .tbtn', 'モデル一覧に入れる')`, 1500,
    { upload: ['.deb-model-file input:not([webkitdirectory])', `${MODELS}/my_rock.glb`] }, `__wait('.deb-model-info', 'my_rock')`, 1500,
  ], rects: {
    editbar: ['.diorama-editbar'], modelButton: ['.diorama-editbar .tbtn', '自分のモデル'], panel: ['.deb-model'], files: ['.deb-model-row'], info: ['.deb-model-info', 'my_rock'], kind: ['.deb-model label', '種類'], height: ['.deb-model label', '高さ'],
    place: ['.deb-model .tbtn', 'ステージに置く'], look: ['.deb-model .tbtn', '選んだ部品の見た目にする'], shelfAdd: ['.deb-model .tbtn', 'モデル一覧に入れる'],
    shelf: ['.deb-shelf'], shelfTag: ['.deb-shelf-item select'], shelfPick: ['.deb-shelf-item .tbtn', '選ぶ'], shelfAll: ['.deb-shelf-item .tbtn.primary'], shelfRemove: ['.deb-shelf-item .tbtn', '一覧から外す'],
    howto: ['.deb-model-head .tbtn', '使い方'], close: ['.deb-model-head .tbtn', '✕'],
  } },
  { name: 'play', url: '/?diorama=fps-bomb2-desert_bazaar-202', steps: [`__wait('.play-btn')`, 7000, `__click('.play-btn')`, 6000], rects: {
    hint: ['.play-hint'], lock: ['.play-lock-hint'], progress: ['.play-progress'], targets: ['.play-targets'], sound: ['.target-sound-toggle'], stop: ['.play-btn'], crosshair: ['.crosshair'],
  } },
  { name: 'save', url: '/?diorama=free-lake-canal_city-731', steps: [
    `__wait('.diorama-report')`, 5000, `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('.toolbar-options > .tbtn')`, 800,
    // the frame-time check is only in the dev build: users never see it
    `document.querySelectorAll('.toolbar-options-panel .tbtn').forEach(b => b.textContent.includes('表示速度') && b.remove())`, 300,
  ], rects: {
    save: ['.toolbar > .tbtn', '保存'], options: ['.toolbar-options > .tbtn'], panel: ['.toolbar-options-panel'], openFile: ['.toolbar-options-panel .tbtn', '保存したファイルを開く'],
    guide: ['.toolbar-options-panel .tbtn', '操作ガイド'], top: ['.toolbar-options-panel .tbtn', 'トップへ'], grid: ['.toolbar-options-panel .tbtn', '補助線'],
    quality: ['.render-quality-control'], cover: ['.toolbar-options-panel .tbtn', '足元の草'], autosave: ['.autosave-status'], glb: ['.scene-action', 'GLB'], account: ['.account-toggle'],
  } },
  { name: 'account', url: '/?diorama=free-lake-canal_city-731', steps: [
    `__wait('.account-toggle')`, 5000, `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('.account-toggle')`, 800,
  ], rects: {
    toggle: ['.account-toggle'], panel: ['.account-panel'], who: ['.account-who'], cloudSave: ['.account-panel .tbtn', 'サーバーに保存'], saveNew: ['.account-link', '別の作品として保存'],
    list: ['.account-panel .tbtn', '保存した作品'], myPage: ['.account-panel .tbtn', 'マイページ'], signOut: ['.account-panel .tbtn', 'ログアウト'],
  } },
  { name: 'mypage', url: '/?diorama=free-lake-canal_city-731', steps: [
    `__wait('.account-toggle')`, 5000, `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('.account-toggle')`, 600, `__click('.account-panel .tbtn', 'マイページ')`, 2500,
  ], rects: {
    dialog: ['dialog.my-page'], who: ['.my-page-who'], usage: ['dialog.my-page .cloud-note'], key: ['.my-page-section', '自分のGeminiキー'], aiSettings: ['dialog.my-page .tbtn', 'AI設定'],
    danger: ['.my-page-danger'], close: ['dialog.my-page header .tbtn'],
  } },
  { name: 'cloudlist', url: '/?diorama=free-lake-canal_city-731', steps: [
    `__wait('.account-toggle')`, 5000, `__click('.diorama-report .tbtn', '閉じる')`, 500, `__click('.account-toggle')`, 600, `__click('.account-panel .tbtn', '保存した作品')`, 2500,
  ], rects: { dialog: ['dialog.cloud-dialog'], open: ['dialog.cloud-dialog .tbtn', '開く'], rename: ['dialog.cloud-dialog .tbtn', '名前を変える'], remove: ['dialog.cloud-dialog .tbtn', '消す'] } },
];

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const result = {};
  const errors = [];
  for (const shot of SHOTS) {
    if (only && !only.includes(shot.name)) continue;
    const ses = session.fromPartition(`guide-${shot.name}-${Date.now()}`); // fresh storage: no saved drafts
    ses.webRequest.onBeforeRequest({ urls: ['https://generativelanguage.googleapis.com/*'] }, (_d, done) => done({ cancel: true }));
    ses.protocol.handle('http', async request => {
      const url = new URL(request.url);
      const mock = MOCK[`${request.method} ${url.pathname}`];
      if (mock) return new Response(JSON.stringify(mock), { headers: { 'Content-Type': 'application/json' } });
      if (url.pathname.startsWith('/api/')) return new Response('{"error":"not_found"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    });
    const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, session: ses } });
    win.webContents.on('render-process-gone', (_e, d) => { console.error(`${shot.name}: page gone (${d.reason})`); app.exit(1); });
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(`${shot.name}: ${message.slice(0, 200)}`); });
    // the screen is only about 1280x720: zoom out so the page lays out as a 1600-wide window
    win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(ZOOM));
    try { await win.loadURL(base + shot.url); } catch { await sleep(1000); await win.loadURL(base + shot.url); }
    await win.webContents.executeJavaScript(HELPERS);
    for (const step of shot.steps) {
      if (typeof step === 'number') await sleep(step);
      else if (step.upload) {
        // set a file on a file input, as a person choosing it would (DevTools protocol)
        const dbg = win.webContents.debugger;
        if (!dbg.isAttached()) dbg.attach('1.3');
        const { root } = await dbg.sendCommand('DOM.getDocument', { depth: -1 });
        const { nodeId } = await dbg.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector: step.upload[0] });
        await dbg.sendCommand('DOM.setFileInputFiles', { nodeId, files: [path.resolve(step.upload[1])] });
      }
      else {
        if (process.env.VERBOSE) console.log(shot.name, step.slice(0, 80));
        const ok = await win.webContents.executeJavaScript(step);
        if (ok === false) errors.push(`${shot.name}: step failed ${step}`);
        await win.webContents.executeJavaScript(HELPERS); // a navigation inside the page would drop them
      }
    }
    const rects = {};
    for (const [key, [sel, text]] of Object.entries(shot.rects)) rects[key] = await win.webContents.executeJavaScript(`__rect(${JSON.stringify(sel)}, ${JSON.stringify(text || '')})`);
    const view = await win.webContents.executeJavaScript('[innerWidth, innerHeight]');
    const image = await win.webContents.capturePage();
    const size = image.getSize();
    fs.writeFileSync(path.join(outRects, `${shot.name}.png`), image.toPNG());
    result[shot.name] = { size, view, rects };
    win.destroy();
  }
  const file = path.join(outRects, 'rects.json');
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  fs.writeFileSync(file, JSON.stringify({ ...old, ...result }, null, 1));
  console.log(JSON.stringify({ out: outRects, errors }, null, 1));
  app.quit();
});
