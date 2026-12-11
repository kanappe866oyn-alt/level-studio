import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAFT_STORAGE_KEY, MAX_DRAFTS, createDraftSnapshot, readDrafts, saveDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';

const project = {
  metadata: { game_mode: 'free', theme: '庭園', generator: 'gemini', design_rationale: { overall_intent: '散歩', key_decisions: [], tradeoffs: [] } },
  objects: [{ id: 'ground', name: '地面', type: 'box', role: 'ground', size: [40, 1, 40], pos: [0, -0.5, 0], rot: [0, 0, 0], material: 0 }],
  logs: { participantId: 'User_01', aiGenerateCount: 0, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] },
  aiReview: null,
};
const editor = { inputText: '木を追加', dummyPos: [1, 0, 2], showDummy: true, isPartialEdit: true };
const draft = (id = 'draft1') => ({ id, savedAt: '2026-10-11T03:00:00.000Z', ...createDraftSnapshot(project, editor) });
const memoryStorage = () => {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};

test('drafts round-trip geometry, prompt, play start and design rationale', () => {
  const storage = memoryStorage();
  saveDraft(storage, draft());
  assert.deepEqual(readDrafts(storage).drafts[0], draft());
  assert.equal(readDrafts(storage).error, '');
});

test('updates keep the same recovery entry; opening different scenes retains five entries', () => {
  const storage = memoryStorage();
  for (let i = 0; i < 6; i++) saveDraft(storage, draft(`draft${i}`));
  assert.equal(readDrafts(storage).drafts.length, MAX_DRAFTS);
  assert.deepEqual(readDrafts(storage).drafts.map(item => item.id), ['draft5', 'draft4', 'draft3', 'draft2', 'draft1']);
  const updated = draft('draft3');
  updated.editor.inputText = '修正';
  updated.project.objects = [];
  saveDraft(storage, updated);
  assert.equal(readDrafts(storage).drafts.length, MAX_DRAFTS);
  assert.deepEqual(readDrafts(storage).drafts[0], updated);
});

test('credentials and images never enter the persisted snapshot', () => {
  const snapshot = createDraftSnapshot({ ...project, apiKey: 'secret-project', metadata: { ...project.metadata, apiKey: 'secret-meta' }, objects: [{ ...project.objects[0], apiKey: 'secret-object' }] }, { ...editor, apiKey: 'secret-editor', imagePreview: 'secret-image', imageFile: {} });
  const serialized = JSON.stringify(snapshot);
  assert.doesNotMatch(serialized, /secret|apiKey|imagePreview|imageFile/);
});

test('quota failures keep the previous saved work unchanged', () => {
  const storage = memoryStorage();
  saveDraft(storage, draft());
  const previous = storage.getItem(DRAFT_STORAGE_KEY);
  storage.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
  assert.throws(() => saveDraft(storage, draft('new')), { name: 'QuotaExceededError' });
  assert.equal(storage.getItem(DRAFT_STORAGE_KEY), previous);
});

test('unavailable and corrupt storage is reported and never replaced', () => {
  assert.ok(readDrafts({ getItem() { throw new Error('blocked'); } }).error);
  for (const raw of ['{broken', JSON.stringify({ version: 2, drafts: [] }), JSON.stringify({ version: 1, drafts: [{ ...draft(), editor: {} }] })]) {
    const storage = memoryStorage();
    storage.setItem(DRAFT_STORAGE_KEY, raw);
    assert.ok(readDrafts(storage).error);
    assert.throws(() => saveDraft(storage, draft('new')));
    assert.equal(storage.getItem(DRAFT_STORAGE_KEY), raw);
  }
});

test('invalid edits are not persisted over the last valid version', () => {
  const storage = memoryStorage();
  saveDraft(storage, draft());
  const invalid = draft();
  invalid.project.objects[0] = { ...invalid.project.objects[0], size: [0, 1, 1] };
  assert.throws(() => saveDraft(storage, invalid));
  assert.deepEqual(readDrafts(storage).drafts[0], draft());
});

test('embedded custom assets survive recovery and are excluded from AI prompts', () => {
  const storage = memoryStorage();
  const custom = draft();
  custom.project.objects[0].customModelUrl = 'data:model/gltf-binary;base64,Z2xURg==';
  saveDraft(storage, custom);
  assert.equal(readDrafts(storage).drafts[0].project.objects[0].customModelUrl, custom.project.objects[0].customModelUrl);
  assert.doesNotMatch(serializeSceneForAI(custom.project.objects), /data:|base64|customModelUrl/);
  custom.project.objects[0].customModelUrl = 'blob:temporary';
  assert.throws(() => saveDraft(storage, custom), /復元できません/);
});


test('five large works compress losslessly within quota and the newest remains editable', () => {
  const storage = memoryStorage(), write = storage.setItem;
  storage.setItem = (key, value) => { if(value.length > 200000) throw new DOMException('full','QuotaExceededError'); write(key,value); };
  saveDraft(storage,draft('legacy'));
  assert.equal(JSON.parse(storage.getItem(DRAFT_STORAGE_KEY)).version,1);
  for(let i=0;i<5;i++){const d=draft('large'+i);d.editor.inputText='入口と階段の設計条件。'.repeat(30000)+i;saveDraft(storage,d);}
  const raw=storage.getItem(DRAFT_STORAGE_KEY);assert.equal(JSON.parse(raw).version,2);assert.ok(raw.length<200000);
  const restored=readDrafts(storage);assert.equal(restored.error,'');assert.equal(restored.drafts.length,5);
  for(let i=0;i<5;i++){const expected=draft('large'+i);expected.editor.inputText='入口と階段の設計条件。'.repeat(30000)+i;assert.deepEqual(restored.drafts[4-i],expected);}
  const updated=restored.drafts[2];updated.editor.inputText+='修正';saveDraft(storage,updated);assert.deepEqual(readDrafts(storage).drafts[0],updated);
});
test('corrupt compressed storage is reported without replacing the original data', () => {
  const storage=memoryStorage(),raw=JSON.stringify({version:2,encoding:'gzip-base64',data:'not gzip'});storage.setItem(DRAFT_STORAGE_KEY,raw);
  assert.ok(readDrafts(storage).error);assert.throws(()=>saveDraft(storage,draft()));assert.equal(storage.getItem(DRAFT_STORAGE_KEY),raw);
});
