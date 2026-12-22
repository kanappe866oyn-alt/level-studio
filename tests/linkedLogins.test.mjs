// (2026-12-22) Linked sign-ins (functions/_lib/logins.js, migrations/0007_user_logins.sql): a school account joins a
// personal Google / Microsoft account by its own action, and after graduation that account signs in as the same
// account (own works, school gallery, admin). Same email never links by itself; an account with data is never merged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { sha256Hex, sha256Base64Url } from '../functions/_lib/crypto.js';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { signInUser, linkLogin, listLogins, unlinkLogin, nothingSaved } from '../functions/_lib/logins.js';
import { handleGoogle, handleMe, handleDesktopCode, handleDesktopToken } from '../functions/_lib/handlers.js';
import { handleAccount, handleLinkGoogle, handleUnlink, handleDeleteAccount } from '../functions/_lib/account.js';
import { handleMicrosoftStart, handleMicrosoftLinkStart, handleMicrosoftCallback } from '../functions/_lib/microsoft.js';
import { schoolUser, isAdmin } from '../functions/_lib/gallery.js';
import { loginLabel, linkMessage, MY_PAGE_TEXT, createAccountPage } from '../src/core/accountPage.js';
import { startMicrosoftLink, takeSigninFlag } from '../src/core/account.js';
import { flagOf, TEXT } from '../public/signin-done.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const TID = '0a1b2c3d-1111-4222-8333-444455556666';
const MSA = '9188040d-6c67-4c5b-b112-36a304b66dad';
const CID = '11112222-3333-4444-5555-666677778888';
const b64url = value => Buffer.from(value).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwkG = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'g1' };
const jwkM = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'm1', issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0' };
const getKeys = async () => [jwkG, jwkM];

async function sign(kid, claims) {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}
const googleCredential = (claims = {}) => sign('g1', { aud: 'gid', iss: 'https://accounts.google.com', exp: NOW / 1000 + 600, sub: '1111', email: 'taro.home@gmail.com', email_verified: true, name: 'Taro', ...claims });
const msToken = (claims = {}) => {
  const tid = claims.tid ?? MSA;
  return sign('m1', { aud: CID, iss: `https://login.microsoftonline.com/${tid}/v2.0`, tid, sub: 'personal-sub', nonce: 'N', exp: NOW / 1000 + 600, name: 'Taro', preferred_username: 'taro@outlook.com', ...claims });
};

const SCHOOL_SUB = `microsoft:${TID}:school-sub`;
const ADMIN = { GALLERY_ADMINS: '' };

async function addUser(db, sub, email, name = 'N') {
  const user = await upsertUser(db, { sub, email, name }, NOW);
  const web = await createSession(db, user.id, 'web', NOW);
  return { user, token: web.token, cookie: `__Host-ls_session=${web.token}` };
}
async function setup() {
  const db = createTestDB();
  const env = { DB: db, GOOGLE_CLIENT_ID: 'gid', MICROSOFT_CLIENT_ID: CID, MICROSOFT_CLIENT_SECRET: 'the-secret', ...ADMIN };
  const school = await addUser(db, SCHOOL_SUB, 'taro@nagoya-bunri.ac.jp', '名大 太郎');
  return { db, env, school };
}
const req = (method, path, { body, cookie, bearer, origin = SITE } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (bearer) headers.authorization = bearer;
  if (origin && method !== 'GET') headers.origin = origin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`${SITE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
};
const count = (db, sql, ...args) => db.raw.prepare(sql).get(...args).n;
const seedStage = (db, userId, id) => db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('${id}','${userId}','t',1,0,1,1)`);
const sessionOf = res => res.headers.getSetCookie().map(c => /^__Host-ls_session=([A-Za-z0-9_-]{43});/.exec(c)?.[1]).find(Boolean);
const linkGoogle = (s, claims, extra = {}) => handleLinkGoogle({ request: req('POST', '/api/account/logins/google', { body: { credential: extra.credential ?? null }, cookie: extra.cookie ?? s.school.cookie, origin: extra.origin }), env: s.env }, { getKeys, now: NOW });
async function linkG(s, claims = {}, extra = {}) {
  return linkGoogle(s, claims, { ...extra, credential: await googleCredential(claims) });
}
const googleSignIn = async (s, claims = {}) => handleGoogle({ request: req('POST', '/api/auth/google', { body: { credential: await googleCredential(claims) } }), env: s.env }, { getKeys, now: NOW + 1000 });

test('migration: user_logins exists, one row per sub, provider checked', async () => {
  const { db, school } = await setup();
  db.raw.prepare("INSERT INTO user_logins (sub, user_id, provider, email, linked_at) VALUES ('x', ?, 'google', '', 1)").run(school.user.id);
  assert.throws(() => db.raw.prepare("INSERT INTO user_logins (sub, user_id, provider, email, linked_at) VALUES ('x', ?, 'google', '', 1)").run(school.user.id));
  assert.throws(() => db.raw.prepare("INSERT INTO user_logins (sub, user_id, provider, email, linked_at) VALUES ('y', ?, 'apple', '', 1)").run(school.user.id));
});

test('linking requires being signed in, and (cookie) a request from this site', async () => {
  const s = await setup();
  const signedOut = await linkG(s, {}, { cookie: '' });
  assert.equal(signedOut.status, 401);
  const foreign = await linkG(s, {}, { origin: 'https://evil.example' });
  assert.equal(foreign.status, 403);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM user_logins'), 0);
  const start = await handleMicrosoftLinkStart({ request: req('POST', '/api/account/logins/microsoft', { body: { return: '/' } }), env: s.env }, { now: NOW });
  assert.equal(start.status, 401);
  const startForeign = await handleMicrosoftLinkStart({ request: req('POST', '/api/account/logins/microsoft', { body: {}, cookie: s.school.cookie, origin: 'https://evil.example' }), env: s.env }, { now: NOW });
  assert.equal(startForeign.status, 403);
  const startGet = await handleMicrosoftLinkStart({ request: req('GET', '/api/account/logins/microsoft', { cookie: s.school.cookie }), env: s.env }, { now: NOW });
  assert.equal(startGet.status, 403, 'a plain navigation (no Origin) cannot start a link');
});

test('linking Google stores the row; GET /api/account lists it with school: true', async () => {
  const s = await setup();
  const res = await linkG(s);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).logins, [{ sub: '1111', provider: 'google', email: 'taro.home@gmail.com', linkedAt: NOW }]);
  const page = await (await handleAccount({ request: req('GET', '/api/account', { cookie: s.school.cookie }), env: s.env }, { now: NOW })).json();
  assert.equal(page.school, true);
  assert.equal(page.main, 'microsoft');
  assert.equal(page.logins.length, 1);
  assert.equal(page.user.email, 'taro@nagoya-bunri.ac.jp');
  assert.equal((await linkG(s)).status, 200, 'linking again is fine');
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM user_logins'), 1);
});

test('after graduation: signing in with the linked Google is the same account — works, school gallery, admin', async () => {
  const s = await setup();
  seedStage(s.db, s.school.user.id, 'st1');
  await linkG(s);
  const res = await googleSignIn(s);
  assert.equal(res.status, 200);
  assert.equal((await res.clone().json()).user.id, s.school.user.id);
  const cookie = `__Host-ls_session=${sessionOf(res)}`;
  const me = await (await handleMe({ request: req('GET', '/api/auth/me', { cookie }), env: s.env })).json();
  assert.deepEqual(me.user, { id: s.school.user.id, email: 'taro@nagoya-bunri.ac.jp', name: '名大 太郎', picture: '' });
  // the main row is untouched (school sub + .ac.jp email), only last_login_at moved
  const row = s.db.raw.prepare('SELECT google_sub, email, last_login_at FROM users WHERE id = ?').get(s.school.user.id);
  assert.equal(row.google_sub, SCHOOL_SUB);
  assert.equal(row.email, 'taro@nagoya-bunri.ac.jp');
  assert.equal(row.last_login_at, NOW + 1000);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM users'), 1, 'no new account for the personal Google');
  const gallery = await schoolUser({ request: req('GET', '/api/gallery', { cookie }), env: s.env });
  assert.equal(gallery.school, TID);
  assert.equal(gallery.user.id, s.school.user.id);
  assert.ok(isAdmin({ GALLERY_ADMINS: s.school.user.id }, gallery.user.id));
  const page = await (await handleAccount({ request: req('GET', '/api/account', { cookie }), env: s.env }, { now: NOW })).json();
  assert.equal(page.stages, 1);
});

test('signing in with a linked Microsoft (personal) account, and the desktop code path, reach the same account', async () => {
  const s = await setup();
  // link through the real start → callback flow
  const start = await handleMicrosoftLinkStart({ request: req('POST', '/api/account/logins/microsoft', { body: { return: '/signin-done' }, cookie: s.school.cookie }), env: s.env }, { now: NOW });
  assert.equal(start.status, 200);
  const { url } = await start.json();
  const flowValue = /__Host-ls_ms=([^;]*)/.exec(start.headers.get('set-cookie'))[1];
  const flow = JSON.parse(Buffer.from(flowValue, 'base64url').toString());
  assert.deepEqual(flow.link, { user: s.school.user.id, session: await sha256Hex(s.school.token) });
  assert.equal(new URL(url).searchParams.get('state'), flow.state);
  const fetchImpl = async () => new Response(JSON.stringify({ id_token: await msToken({ nonce: flow.nonce }) }));
  const cookie = `${s.school.cookie}; __Host-ls_ms=${flowValue}`;
  const back = await handleMicrosoftCallback({ request: req('GET', `/api/auth/microsoft/callback?code=c&state=${flow.state}`, { cookie }), env: s.env }, { getKeys, fetchImpl, now: NOW });
  assert.equal(back.headers.get('location'), `${SITE}/signin-done?signin=linked`);
  assert.ok(!back.headers.getSetCookie().some(c => c.startsWith('__Host-ls_session=')), 'linking does not change who is signed in');
  assert.deepEqual((await listLogins(s.db, s.school.user.id)).map(l => [l.sub, l.provider, l.email]), [[`microsoft:${MSA}:personal-sub`, 'microsoft', 'taro@outlook.com']]);

  // later: a plain Microsoft sign-in with the personal account
  const signIn = await handleMicrosoftStart({ request: req('GET', '/api/auth/microsoft?return=/'), env: s.env }, { now: NOW });
  const flow2Value = /__Host-ls_ms=([^;]*)/.exec(signIn.headers.get('set-cookie'))[1];
  const flow2 = JSON.parse(Buffer.from(flow2Value, 'base64url').toString());
  const fetch2 = async () => new Response(JSON.stringify({ id_token: await msToken({ nonce: flow2.nonce }) }));
  const res = await handleMicrosoftCallback({ request: req('GET', `/api/auth/microsoft/callback?code=c&state=${flow2.state}`, { cookie: `__Host-ls_ms=${flow2Value}` }), env: s.env }, { getKeys, fetchImpl: fetch2, now: NOW });
  assert.equal(res.headers.get('location'), `${SITE}/?signin=ok`);
  const web = `__Host-ls_session=${sessionOf(res)}`;
  assert.equal((await schoolUser({ request: req('GET', '/api/gallery', { cookie: web }), env: s.env })).school, TID);

  // the desktop app: /desktop-login (signed in as above) asks for a code, the app trades it
  const verifier = 'v'.repeat(43);
  const code = await (await handleDesktopCode({ request: req('POST', '/api/auth/desktop/code', { body: { challenge: await sha256Base64Url(verifier) }, cookie: web }), env: s.env }, { now: NOW })).json();
  const desktop = await (await handleDesktopToken({ request: req('POST', '/api/auth/desktop/token', { body: { code: code.code, verifier } }), env: s.env }, { now: NOW })).json();
  assert.equal(desktop.user.id, s.school.user.id);
  assert.equal((await schoolUser({ request: req('GET', '/api/gallery', { bearer: `Bearer ${desktop.token}` }), env: s.env })).school, TID);
});

test('the Microsoft link callback refuses when another session is signed in by then, or none', async () => {
  const s = await setup();
  const other = await addUser(s.db, '2222', 'other@gmail.com');
  const start = await handleMicrosoftLinkStart({ request: req('POST', '/api/account/logins/microsoft', { body: {}, cookie: s.school.cookie }), env: s.env }, { now: NOW });
  const flowValue = /__Host-ls_ms=([^;]*)/.exec(start.headers.get('set-cookie'))[1];
  const flow = JSON.parse(Buffer.from(flowValue, 'base64url').toString());
  const fetchImpl = async () => new Response(JSON.stringify({ id_token: await msToken({ nonce: flow.nonce }) }));
  for (const session of [other.cookie, '']) {
    const cookie = [session, `__Host-ls_ms=${flowValue}`].filter(Boolean).join('; ');
    const res = await handleMicrosoftCallback({ request: req('GET', `/api/auth/microsoft/callback?code=c&state=${flow.state}`, { cookie }), env: s.env }, { getKeys, fetchImpl, now: NOW });
    assert.equal(res.headers.get('location'), `${SITE}/?signin=failed`);
  }
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM user_logins'), 0);
});

test('the same email does not link by itself: Google with the school address is its own account', async () => {
  const s = await setup();
  const res = await googleSignIn(s, { sub: '3333', email: 'taro@nagoya-bunri.ac.jp' });
  const user = (await res.json()).user;
  assert.notEqual(user.id, s.school.user.id);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM user_logins'), 0);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM users'), 2);
});

test('a personal account that already has its own saved works is refused (never merged); an empty one is folded in', async () => {
  const s = await setup();
  // has a saved work → taken
  const busy = await addUser(s.db, '4444', 'busy@gmail.com');
  seedStage(s.db, busy.user.id, 'mine');
  const refused = await linkG(s, { sub: '4444', email: 'busy@gmail.com' });
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), { error: 'taken' });
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM users WHERE id = ?', busy.user.id), 1);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM stages WHERE user_id = ?', busy.user.id), 1);
  // a nickname, a Gemini key or a gallery work count too
  const nick = await addUser(s.db, '5555', 'nick@gmail.com');
  s.db.raw.prepare('INSERT INTO gallery_profiles (user_id, nickname, updated_at) VALUES (?, ?, 1)').run(nick.user.id, 'n');
  assert.equal(await nothingSaved(s.db, nick.user.id), false);
  assert.equal(await linkLogin(s.db, s.school.user.id, { sub: '5555', email: '' }, NOW), 'taken');
  // nothing saved → that empty account and its sessions go, and the sub is linked
  const empty = await addUser(s.db, '6666', 'empty@gmail.com');
  s.db.raw.prepare("INSERT INTO ai_user_usage (day, user_id, calls) VALUES ('2026-12-22', ?, 3)").run(empty.user.id);
  const ok = await linkG(s, { sub: '6666', email: 'empty@gmail.com' });
  assert.equal(ok.status, 200);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM users WHERE id = ?', empty.user.id), 0);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', empty.user.id), 0);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM ai_user_usage WHERE user_id = ?', empty.user.id), 0);
  assert.equal((await (await googleSignIn(s, { sub: '6666', email: 'empty@gmail.com' })).json()).user.id, s.school.user.id);
  // linked to another account already → taken; the account's own main sign-in → same
  const third = await addUser(s.db, `microsoft:${TID}:third`, 'third@nagoya-bunri.ac.jp');
  assert.equal(await linkLogin(s.db, third.user.id, { sub: '6666', email: '' }, NOW), 'taken');
  assert.equal(await linkLogin(s.db, s.school.user.id, { sub: SCHOOL_SUB, email: '' }, NOW), 'main');
  const same = await linkG(s, { sub: '1111' }, {});
  assert.equal(same.status, 200);
  assert.deepEqual(await (await handleLinkGoogle({ request: req('POST', '/api/account/logins/google', { body: { credential: await googleCredential({ sub: '1111' }) }, cookie: third.cookie }), env: s.env }, { getKeys, now: NOW })).json(), { error: 'taken' });
});

test('an account with linked sign-ins of its own is not empty either', async () => {
  const s = await setup();
  const other = await addUser(s.db, '7777', 'o@gmail.com');
  assert.equal(await linkLogin(s.db, other.user.id, { sub: '8888', email: '' }, NOW), 'linked');
  assert.equal(await linkLogin(s.db, s.school.user.id, { sub: '7777', email: '' }, NOW), 'taken');
});

test('unlink: only this account\'s linked ones; the sub then signs in as its own new account', async () => {
  const s = await setup();
  await linkG(s);
  const other = await addUser(s.db, '9999', 'x@gmail.com');
  const notMine = await handleUnlink({ request: req('DELETE', '/api/account/logins', { body: { sub: '1111' }, cookie: other.cookie }), env: s.env }, { now: NOW });
  assert.equal(notMine.status, 404);
  const main = await handleUnlink({ request: req('DELETE', '/api/account/logins', { body: { sub: SCHOOL_SUB }, cookie: s.school.cookie }), env: s.env }, { now: NOW });
  assert.equal(main.status, 404, 'the main sign-in cannot be removed');
  assert.equal((await handleUnlink({ request: req('DELETE', '/api/account/logins', { body: { sub: '1111' }, cookie: s.school.cookie, origin: 'https://evil.example' }), env: s.env }, { now: NOW })).status, 403);
  assert.equal((await handleUnlink({ request: req('DELETE', '/api/account/logins', { body: { sub: '1111' } }), env: s.env }, { now: NOW })).status, 401);
  const res = await handleUnlink({ request: req('DELETE', '/api/account/logins', { body: { sub: '1111' }, cookie: s.school.cookie }), env: s.env }, { now: NOW });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).logins, []);
  assert.equal(await unlinkLogin(s.db, s.school.user.id, '1111'), false);
  assert.notEqual((await (await googleSignIn(s)).json()).user.id, s.school.user.id);
});

test('signInUser keeps the main row and updates the linked email only', async () => {
  const s = await setup();
  await linkLogin(s.db, s.school.user.id, { sub: '1111', email: 'old@gmail.com' }, NOW);
  const user = await signInUser(s.db, { sub: '1111', email: 'new@gmail.com', name: 'X', picture: 'p' }, NOW + 5);
  assert.deepEqual(user, { id: s.school.user.id, email: 'taro@nagoya-bunri.ac.jp', name: '名大 太郎', picture: '' });
  assert.equal((await listLogins(s.db, s.school.user.id))[0].email, 'new@gmail.com');
});

test('account delete clears user_logins explicitly (with FK enforcement off too)', async () => {
  const s = await setup();
  await linkG(s);
  s.db.raw.exec('PRAGMA foreign_keys = OFF');
  const res = await handleDeleteAccount({ request: req('DELETE', '/api/account', { body: { confirm: '削除' }, cookie: s.school.cookie }), env: s.env }, { now: NOW });
  assert.equal(res.status, 200);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM user_logins'), 0);
  assert.equal(count(s.db, 'SELECT COUNT(*) AS n FROM users'), 0);
});

test('my page words and the client', async () => {
  assert.equal(MY_PAGE_TEXT.loginsHeadingSchool, '卒業するとき');
  assert.equal(loginLabel({ provider: 'google', email: 'a@gmail.com' }), 'Google（a@gmail.com）');
  assert.equal(loginLabel({ provider: 'microsoft', email: '' }), 'Microsoft');
  assert.equal(linkMessage('linked'), '');
  assert.equal(linkMessage('cancelled'), '');
  assert.match(linkMessage('taken'), /つなげません/);
  assert.equal(linkMessage('weird'), '今はつなげません。時間をおいて試してください');
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, method: init.method, body: init.body }); return new Response(JSON.stringify({ logins: [] }), { status: 200 }); };
  const client = createAccountPage({ fetchImpl, desktop: null });
  assert.equal(client.canLink, true);
  await client.linkGoogle('cred');
  await client.startMicrosoftLink('/signin-done');
  await client.unlink('1111');
  assert.deepEqual(calls.map(c => [c.url, c.method, JSON.parse(c.body)]), [
    ['/api/account/logins/google', 'POST', { credential: 'cred' }],
    ['/api/account/logins/microsoft', 'POST', { return: '/signin-done' }],
    ['/api/account/logins', 'DELETE', { sub: '1111' }],
  ]);
  const desktop = createAccountPage({ desktop: { unlink: async sub => ({ ok: true, logins: [], sub }) } });
  assert.equal(desktop.canLink, false);
  assert.deepEqual(await desktop.unlink('1111'), { ok: true, logins: [], sub: '1111' });
  assert.equal(flagOf('?signin=linked'), 'linked');
  assert.match(TEXT.taken, /つなげません/);
  assert.equal(takeSigninFlag({ href: `${SITE}/?signin=taken` }).flag, 'taken');
});

test('startMicrosoftLink: opens the window at the click, then sends it to the answered address; a failed start closes it', async () => {
  class Channel { constructor() { Channel.last = this; } close() { this.closed = true; } }
  const popup = { location: { href: '' }, close() { this.closed = true; } };
  const win = { open: () => popup, location: { pathname: '/editor', search: '', hash: '', assign() { assert.fail('no same-window'); } } };
  let asked = null;
  const flags = [];
  startMicrosoftLink(async path => { asked = path; return { ok: true, url: 'https://login.microsoftonline.com/x' }; }, flag => flags.push(flag), { win, Channel });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(asked, '/signin-done');
  assert.equal(popup.location.href, 'https://login.microsoftonline.com/x');
  Channel.last.onmessage({ data: { signin: 'linked' } });
  assert.deepEqual(flags, ['linked']);

  const popup2 = { location: { href: '' }, close() { this.closed = true; } };
  startMicrosoftLink(async () => ({ ok: false, code: 'signed_out' }), flag => flags.push(flag), { win: { ...win, open: () => popup2 }, Channel });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(popup2.closed, true);
  assert.deepEqual(flags, ['linked', 'signed_out']);

  // blocked window → the page itself goes, coming back to where it was
  let went = '';
  startMicrosoftLink(async path => { asked = path; return { ok: true, url: 'https://ms/y' }; }, () => assert.fail('no flag'), { win: { ...win, open: () => null, location: { ...win.location, assign: url => { went = url; } } }, Channel });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(asked, '/editor');
  assert.equal(went, 'https://ms/y');
});

test('desktop: 「外す」 goes through the main process with the Bearer token and only the sub', async () => {
  const { createAccountPageFlow } = await import('../desktop/accountPageFlow.mjs');
  const seen = [];
  const flow = createAccountPageFlow({ server: SITE, token: async () => 'tok', fetch: async (url, init) => { seen.push({ url, init }); return new Response(JSON.stringify({ logins: [] })); } });
  assert.deepEqual(await flow.unlink('1111'), { ok: true, logins: [] });
  assert.equal(seen[0].url, `${SITE}/api/account/logins`);
  assert.equal(seen[0].init.method, 'DELETE');
  assert.equal(seen[0].init.headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(seen[0].init.body), { sub: '1111' });
  assert.deepEqual(await flow.unlink(''), { ok: false, code: 'bad_request' });
});
