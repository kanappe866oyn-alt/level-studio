// (2026-12-22) The page's gallery client (src/core/galleryCloud.js) with stubbed fetch / desktop bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGalleryCloud, publishableProject, GALLERY_MESSAGES, galleryMessageFor, thumbSize } from '../src/core/galleryCloud.js';
import { pack } from '../src/core/stageCloud.js';

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('publishableProject drops logs, design_rationale, nature_plan and aiReview without touching the original', () => {
  const project = { objects: [{ id: 1 }], logs: [{ a: 1 }], aiReview: { x: 1 }, metadata: { design_rationale: 'r', nature_plan: 'n', keep: 'k', inputText: 's' } };
  const before = JSON.stringify(project);
  const copy = publishableProject(project);
  assert.equal(JSON.stringify(project), before);
  assert.equal('logs' in copy, false);
  assert.equal('aiReview' in copy, false);
  assert.deepEqual(copy.objects, [{ id: 1 }]);
  assert.deepEqual(copy.metadata, { keep: 'k', inputText: 's' });
  assert.notEqual(copy, project);
});

test('web publish: POST with three headers and base64 gzip, then PUT thumb without the data: prefix', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return init.method === 'POST' ? jsonResponse({ item: { id: 'g1', updatedAt: 5 } }) : jsonResponse({ ok: true });
  };
  const cloud = createGalleryCloud({ fetchImpl, desktop: null });
  const result = await cloud.publish({ stageId: 's1', title: 'たいとる', sentence: '森の城', fromItem: 'x9', project: { objects: [], logs: [1] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.deepEqual(result, { ok: true, item: { id: 'g1', updatedAt: 5 } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, '/api/gallery');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['X-Gallery-Stage'], 's1');
  assert.equal(calls[0].init.headers['X-Gallery-Title'], encodeURIComponent('たいとる'));
  assert.equal(calls[0].init.headers['X-Gallery-Sentence'], encodeURIComponent('森の城'));
  assert.equal(calls[0].init.headers['X-Gallery-From'], 'x9');
  assert.ok(calls[0].init.body.startsWith('H4sI'));
  assert.equal(calls[1].url, '/api/gallery/g1/thumb');
  assert.equal(calls[1].init.method, 'PUT');
  assert.equal(calls[1].init.body, '/9j/AAAA');
});

test('web publish: a failed POST does not PUT, a failed PUT is returned', async () => {
  const calls = [];
  const failing = createGalleryCloud({ fetchImpl: async (url, init) => { calls.push(init.method); return jsonResponse({ error: 'no_nickname' }, 409); }, desktop: null });
  const args = { stageId: 's', title: 't', sentence: 'x', project: { objects: [] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' };
  assert.deepEqual(await failing.publish(args), { ok: false, code: 'no_nickname' });
  assert.deepEqual(calls, ['POST']);
  const second = createGalleryCloud({ fetchImpl: async (url, init) => (init.method === 'POST' ? jsonResponse({ item: { id: 'g', updatedAt: 1 } }) : jsonResponse({ error: 'too_big' }, 413)), desktop: null });
  assert.deepEqual(await second.publish(args), { ok: false, code: 'too_big' });
});

test('web list: 403 is not_school, query is built, 401 is signed_out', async () => {
  const urls = [];
  const cloud = createGalleryCloud({ fetchImpl: async url => { urls.push(url); return jsonResponse({ error: 'not_school' }, 403); }, desktop: null });
  assert.deepEqual(await cloud.list({ cursor: 5, sentenceKey: 'abc', school: 'tid' }), { ok: false, code: 'not_school' });
  assert.equal(urls[0], '/api/gallery?cursor=5&sentence=abc&school=tid');
  assert.deepEqual(await createGalleryCloud({ fetchImpl: async () => jsonResponse({}, 401), desktop: null }).list(), { ok: false, code: 'signed_out' });
  const ok = await createGalleryCloud({ fetchImpl: async () => jsonResponse({ school: { label: 'a.ac.jp' }, admin: false, items: [], next: null }), desktop: null }).list();
  assert.deepEqual(ok, { ok: true, school: { label: 'a.ac.jp' }, admin: false, items: [], next: null });
});

test('web open: reads project, title and sentence; a broken body is bad_stage', async () => {
  const { bytes } = await pack({ objects: [], metadata: { a: 1 } });
  const text = bytes.toBase64 ? bytes.toBase64() : Buffer.from(bytes).toString('base64');
  const good = createGalleryCloud({ fetchImpl: async () => new Response(text, { headers: { 'X-Gallery-Title': encodeURIComponent('池'), 'X-Gallery-Sentence': encodeURIComponent('池の家'), 'X-Gallery-Updated': '7' } }), desktop: null });
  const opened = await good.open('g1');
  assert.equal(opened.ok, true);
  assert.deepEqual(opened.project, { objects: [], metadata: { a: 1 } });
  assert.equal(opened.title, '池');
  assert.equal(opened.sentence, '池の家');
  const broken = createGalleryCloud({ fetchImpl: async () => new Response('not gzip!!'), desktop: null });
  assert.deepEqual(await broken.open('g1'), { ok: false, code: 'bad_stage' });
});

test('thumbUrl carries the updatedAt version on the web', () => {
  const cloud = createGalleryCloud({ fetchImpl: async () => jsonResponse({}), desktop: null });
  assert.equal(cloud.isDesktop, false);
  assert.equal(cloud.thumbUrl({ id: 'a b', updatedAt: 99 }), '/api/gallery/a%20b/thumb?v=99');
});

test('web count and profile use the server paths', async () => {
  const calls = [];
  const cloud = createGalleryCloud({ fetchImpl: async (url, init) => { calls.push(`${init.method} ${url}`); return jsonResponse({ counted: true, nickname: 'ねこ' }); }, desktop: null });
  await cloud.count('walk', 'g1');
  await cloud.count('try', 'g1');
  await cloud.count('compare', 'key1');
  assert.deepEqual(await cloud.count('bogus', 'x'), { ok: false, code: 'bad_request' });
  await cloud.profile();
  assert.deepEqual(await cloud.setProfile('ねこ'), { ok: true, nickname: 'ねこ' });
  await cloud.remove('g1');
  assert.deepEqual(calls, ['POST /api/gallery/g1/walk', 'POST /api/gallery/g1/try', 'POST /api/gallery/sentence/key1/compare', 'GET /api/gallery/profile', 'PUT /api/gallery/profile', 'DELETE /api/gallery/g1']);
});

test('desktop: publish hands bytes and the thumb to the bridge, open unpacks, thumb is async', async () => {
  const seen = [];
  const { bytes } = await pack({ objects: [{ id: 1 }] });
  const desktop = {
    publish: async request => { seen.push(request); return { ok: true, item: { id: 'g1', updatedAt: 1 } }; },
    open: async () => ({ ok: true, bytes, title: 't', sentence: 's', updatedAt: 3 }),
    thumb: async id => ({ ok: true, dataUrl: `data:image/jpeg;base64,${id}` }),
    list: async () => ({ ok: true, items: [] }),
  };
  const cloud = createGalleryCloud({ desktop });
  assert.equal(cloud.isDesktop, true);
  const result = await cloud.publish({ stageId: 's', title: 't', sentence: 'x', project: { objects: [], logs: [1] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.equal(result.ok, true);
  assert.ok(seen[0].bytes instanceof Uint8Array);
  assert.equal(seen[0].thumbDataUrl, 'data:image/jpeg;base64,/9j/AAAA');
  assert.equal(seen[0].stageId, 's');
  const opened = await cloud.open('g1');
  assert.deepEqual(opened.project, { objects: [{ id: 1 }] });
  assert.equal(opened.sentence, 's');
  assert.deepEqual(await cloud.thumb('abc'), { ok: true, dataUrl: 'data:image/jpeg;base64,abc' });
  assert.equal(cloud.thumbUrl({ id: 'a', updatedAt: 1 }), null);
  const broken = createGalleryCloud({ desktop: { ...desktop, open: async () => ({ ok: true, bytes: new Uint8Array([1, 2, 3]) }) } });
  assert.deepEqual(await broken.open('g1'), { ok: false, code: 'bad_stage' });
  const thrown = createGalleryCloud({ desktop: { list: async () => { throw new Error('x'); } } });
  assert.deepEqual(await thrown.list(), { ok: false, code: 'network' });
});

test('messages are short and cover the named codes', () => {
  assert.equal(GALLERY_MESSAGES.not_school, '大学のアカウント（Microsoft）でログインすると、同じ大学の作品が見られます。');
  assert.equal(GALLERY_MESSAGES.too_many, '公開できるのは10作品までです。');
  assert.equal(GALLERY_MESSAGES.not_found, 'この作品は公開をやめたか、消されました。');
  for (const code of ['no_nickname', 'too_big']) assert.ok(GALLERY_MESSAGES[code].length > 0, code);
  assert.equal(GALLERY_MESSAGES.other, 'うまくいきませんでした。もう一度試してください。');
  assert.equal(galleryMessageFor('server_full'), 'ギャラリーがいっぱいです。管理者に知らせてください。');
  assert.equal(galleryMessageFor('network'), 'つながりませんでした。もう一度試してください。');
  assert.equal(galleryMessageFor('timeout'), 'つながりませんでした。もう一度試してください。');
  assert.equal(galleryMessageFor('bad_sentence'), '1文は1〜200文字で、改行や見えない文字なしにしてください。');
  assert.equal(galleryMessageFor('http_500'), GALLERY_MESSAGES.other);
  assert.equal(galleryMessageFor('toString'), GALLERY_MESSAGES.other);
});

test('thumbSize crops the middle of the source to 16:9 at 480x270', () => {
  assert.deepEqual(thumbSize(1920, 1080), { width: 480, height: 270, sx: 0, sy: 0, sw: 1920, sh: 1080 });
  assert.deepEqual(thumbSize(1000, 1000), { width: 480, height: 270, sx: 0, sy: 218.75, sw: 1000, sh: 562.5 });
  const wide = thumbSize(2000, 500);
  assert.equal(wide.sh, 500);
  assert.ok(Math.abs(wide.sw / wide.sh - 16 / 9) < 1e-9 && Math.abs(wide.sx - (2000 - wide.sw) / 2) < 1e-9 && wide.sy === 0);
});

test('list({ mine }) asks for own items; schools() reads the admin list (web and desktop)', async () => {
  const urls = [];
  const web = createGalleryCloud({ fetchImpl: async url => { urls.push(url); return jsonResponse({ schools: [{ school: 't', label: 'a.ac.jp', items: 2 }], items: [] }); }, desktop: null });
  await web.list({ mine: true });
  assert.deepEqual(await web.schools(), { ok: true, schools: [{ school: 't', label: 'a.ac.jp', items: 2 }] });
  assert.deepEqual(urls, ['/api/gallery?mine=1', '/api/gallery/schools']);
  const asked = [];
  const desktop = createGalleryCloud({ desktop: { list: async q => { asked.push(q); return { ok: true, items: [] }; }, schools: async () => ({ ok: true, schools: [] }) } });
  await desktop.list({ mine: true });
  assert.deepEqual(asked, [{ mine: true }]);
  assert.deepEqual(await desktop.schools(), { ok: true, schools: [] });
});

// ---- (2026-12-22) polish round ----

test('a title-only publish sends X-Gallery-No-Sentence: 1 and no From (web and desktop)', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push(init); return init.method === 'POST' ? jsonResponse({ item: { id: 'g1', updatedAt: 5 } }) : jsonResponse({ ok: true, updatedAt: 6 }); };
  const web = createGalleryCloud({ fetchImpl, desktop: null });
  await web.publish({ stageId: 's1', title: 't', sentence: 't', fromItem: 'x9', noSentence: true, project: { objects: [] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.equal(calls[0].headers['X-Gallery-No-Sentence'], '1');
  assert.equal('X-Gallery-From' in calls[0].headers, false);
  await web.publish({ stageId: 's1', title: 't', sentence: '森', project: { objects: [] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.equal('X-Gallery-No-Sentence' in calls[2].headers, false);
  const sent = [];
  const desktop = createGalleryCloud({ desktop: { publish: async request => { sent.push(request); return { ok: true, item: { id: 'g' } }; } } });
  await desktop.publish({ stageId: 's1', title: 't', sentence: 't', fromItem: 'x9', noSentence: true, project: { objects: [] }, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.equal(sent[0].noSentence, true);
  assert.equal('fromItem' in sent[0], false);
});

test('the list cursor travels as given (createdAt:id)', async () => {
  const urls = [];
  const cloud = createGalleryCloud({ fetchImpl: async url => { urls.push(url); return jsonResponse({ items: [], next: null }); }, desktop: null });
  await cloud.list({ cursor: '1766400000000:ab-1' });
  assert.equal(urls[0], `/api/gallery?cursor=${encodeURIComponent('1766400000000:ab-1')}`);
});

test('publishableProject drops metadata.galleryOrigin; bad_title has its own line', () => {
  const copy = publishableProject({ objects: [], metadata: { galleryOrigin: { itemId: 'g', sentence: 's' }, keep: 1 } });
  assert.deepEqual(copy.metadata, { keep: 1 });
  assert.equal(galleryMessageFor('bad_title'), GALLERY_MESSAGES.bad_title);
  assert.ok(GALLERY_MESSAGES.bad_title.includes('題名'));
});
