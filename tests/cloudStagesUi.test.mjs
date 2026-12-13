// (2026-12-13, ch.78) The screens for saving stages to the account: the pure helpers in src/core/stageCloud.js
// and static checks on the components (the repo has no React render tests; see desktopAccountWiring.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepareCloudOpen, messageFor, usageText, deleteConfirmText, cloudSaveTarget } from '../src/core/stageCloud.js';

const read = file => fs.readFileSync(file, 'utf8');

test('openCloudStage rejects bad JSON without touching the workspace', () => {
  for (const bad of [null, 'text', 42, {}, { objects: 'no' }, { objects: [null] }]) {
    let result;
    assert.doesNotThrow(() => { result = prepareCloudOpen(bad); });
    assert.deepEqual(result, { ok: false, code: 'bad_stage' });
  }
  assert.equal(messageFor('bad_stage'), 'この作品は開けませんでした。');
  const project = { metadata: { game_mode: 'free' }, objects: [{ id: 'a', role: 'wall', type: 'box', pos: [0, 0, 0], size: [1, 1, 1], rot: [0, 0, 0] }] };
  const good = prepareCloudOpen(project);
  assert.equal(good.ok, true);
  assert.equal(good.project, project);
  assert.equal(good.objects.length, 1);
  assert.ok(Array.isArray(good.unknownRoles));
});

test('usage line, delete confirm and the save target', () => {
  assert.equal(usageText({ count: 3, bytes: 2 * 1048576 }), '使っている量：2MB / 20MB（3個 / 30個）');
  assert.equal(usageText({ count: 0, bytes: 0 }), '使っている量：0KB / 20MB（0個 / 30個）');
  assert.equal(deleteConfirmText('森の城'), '「森の城」を消します。元に戻せません。');
  const link = { documentId: 'd1', stageId: 's1', title: 't', updatedAt: 5, userId: 'u1' };
  assert.equal(cloudSaveTarget(link, 'd1', 'u1'), link);
  assert.equal(cloudSaveTarget(link, 'd2', 'u1'), null, 'a new or file-opened stage has a new documentId');
  assert.equal(cloudSaveTarget(link, 'd1', 'u2'), null, 'another account never overwrites');
  assert.equal(cloudSaveTarget(null, 'd1', 'u1'), null);
});

test('AccountButton shows the three items only when signed in and cloud is given', () => {
  const text = read('src/components/AccountButton.jsx');
  assert.match(text, /const signedIn = account\.status === 'signed_in';/);
  const block = text.match(/\{signedIn && cloud && <div className="account-cloud"[\s\S]*?<\/div>\}/);
  assert.ok(block, 'cloud items are guarded by signedIn && cloud');
  for (const label of ['サーバーに保存', '別の作品として保存', '保存した作品']) assert.ok(block[0].includes(label), label);
  assert.equal(text.split('サーバーに保存').length, 2, 'the items appear only inside the guarded block');
  assert.match(text, /onAccountChange\?\.\(account\)/);
  assert.match(text, /\[client, refreshKey\]/);
  assert.match(read('src/components/TopToolbar.jsx'), /<AccountButton variant="editor" cloud=\{cloud\}/);
});

test('LandingPage renders CloudStages only for a signed-in account', () => {
  const text = read('src/LandingPage.jsx');
  assert.match(text, /\{account\?\.status === 'signed_in' && cloudStages && <CloudStages/);
  assert.equal(text.split('<CloudStages').length, 2);
  assert.ok(text.indexOf('lp-recovery-title') < text.indexOf('<CloudStages'), 'the section sits under 保存した作業を再開');
  assert.match(text, /<AccountButton variant="landing" onAccountChange=\{onAccountChange\}/);
});

test('the file save and the cloud save both use buildProjectFile()', () => {
  const text = read('src/App.jsx');
  assert.match(text, /const buildProjectFile = \(\) =>/);
  const fileSave = text.slice(text.indexOf('const handleSaveProject'), text.indexOf('const canLeaveWorkspace'));
  assert.match(fileSave, /JSON\.stringify\(buildProjectFile\(\), null, 2\)/);
  assert.match(text, /stageCloud\.save\(\{[^}]*project: buildProjectFile\(\)/);
  assert.match(text, /base: 'force'/);
  assert.match(text, /window\.confirm\(messageFor\('newer_on_server'\)\)/);
  const fileLoad = text.slice(text.indexOf('const handleLoadProject'), text.indexOf('const handleDownloadCSV'));
  assert.match(fileLoad, /openProjectData\(JSON\.parse\(target\.result\)\)/);
  const cloudOpen = text.slice(text.indexOf('const openCloudStage'), text.indexOf('const openCloudStage') + 1200);
  assert.ok(cloudOpen.indexOf('canLeaveWorkspace()') < cloudOpen.indexOf('stageCloud.open('), 'asks before replacing the work');
  assert.ok(cloudOpen.indexOf('prepareCloudOpen(') < cloudOpen.indexOf('openProjectData('), 'checks before touching the workspace');
  assert.match(cloudOpen, /setIsEditorStarted\(true\)/);
});

test('delete goes through window.confirm with the exact copy; busy words are shown', () => {
  const text = read('src/components/CloudStages.jsx');
  assert.match(text, /window\.confirm\(deleteConfirmText\(stage\.title\)\)/);
  assert.match(text, /usageText\(/);
  assert.ok(text.includes('読み込んでいます…'));
  assert.ok(text.includes('保存しています…'));
  assert.match(text, /import '\.\.\/cloudStages\.css'/);
  assert.match(read('src/core/stageCloud.js'), /'「' \+ title \+ '」を消します。元に戻せません。'|`「\$\{title\}」を消します。元に戻せません。`/);
});

// review fixes (Task 4 review)
test('renaming or deleting the linked stage updates the link', () => {
  const list = read('src/components/CloudStages.jsx');
  assert.match(list, /onRenamed\?\.\(renaming\.id, result\?\.stage\?\.title \?\? title\)/);
  assert.match(list, /onDeleted\?\.\(stage\.id\)/);
  const app = read('src/App.jsx');
  assert.match(app, /const renamedCloudStage = \(id, title\) => setCloudLink\(link => \(link\?\.stageId === id \? \{ \.\.\.link, title \} : link\)\)/);
  assert.match(app, /const deletedCloudStage = id => setCloudLink\(link => \(link\?\.stageId === id \? null : link\)\)/);
  assert.match(app, /<CloudStagesDialog[^>]*onRenamed=\{renamedCloudStage\} onDeleted=\{deletedCloudStage\}/);
  assert.match(app, /onRenamedCloudStage=\{renamedCloudStage\} onDeletedCloudStage=\{deletedCloudStage\}/);
  assert.match(read('src/LandingPage.jsx'), /<CloudStages[^>]*onRenamed=\{onRenamedCloudStage\} onDeleted=\{onDeletedCloudStage\}/);
  assert.match(list, /export function CloudStagesDialog\(\{[^}]*onRenamed, onDeleted/);
});

test('the save window keeps the choice made when it opened and cannot close while saving', () => {
  const app = read('src/App.jsx');
  assert.match(app, /setCloudSave\(\{ asNew, target: asNew \? null : cloudSaveTarget\(cloudLink, documentId, account\?\.user\?\.id\) \}\)/);
  assert.doesNotMatch(app, /const cloudTarget =/);
  assert.match(app, /overwriting=\{cloudSave\.target\?\.title \|\| null\}/);
  const list = read('src/components/CloudStages.jsx');
  const save = list.slice(list.indexOf('export function CloudSaveDialog'));
  assert.match(save, /useModal\(\(\) => \{ if \(!busy\) onClose\(\); \}\)/);
  assert.match(save, /<button type="button" className="tbtn" disabled=\{busy\} onClick=\{onClose\}>やめる<\/button>/);
  assert.match(list, /onCancel: event => \{ event\.preventDefault\(\); onClose\(\); \}/);
});

test('an open account panel or options menu lifts the toolbar above the play buttons row (z-index 32)', () => {
  const css = fs.readFileSync('src/account.css', 'utf8');
  const rule = /\.app \.toolbar:has\(\.account-panel, \.toolbar-options-panel\)\s*\{\s*z-index:\s*(\d+)/.exec(css);
  assert.ok(rule, 'the lifting rule is missing');
  assert.ok(Number(rule[1]) > 32);
});

test('the first top page (AppLauncher) also knows the account and can open a saved stage', () => {
  const launcher = read('src/AppLauncher.jsx');
  // the landing a fresh visit sees must get the account and the stage client, like the editor's own top page
  assert.match(launcher, /<LandingPage[\s\S]*account=\{account\}[\s\S]*onAccountChange=\{setAccount\}/);
  assert.match(launcher, /cloudStages=\{stageCloud\}/);
  assert.match(launcher, /onOpenCloudStage=\{openCloudStage\}/);
  assert.match(launcher, /onSignedOut=\{refreshAccount\}/);
  // a stage is read and checked before the editor starts, and handed over whole
  assert.match(launcher, /stageCloud\.open\(stage\.id\)[\s\S]*prepareCloudOpen\(/);
  assert.match(launcher, /initialCloudStage=\{launch\.cloudStage\}/);
  const app = read('src/App.jsx');
  assert.match(app, /initialCloudStage = null/);
  // the editor opens it once, with a fresh documentId, and links it so 「サーバーに保存」 overwrites that stage
  assert.match(app, /initialCloudStageRef = useRef\(initialCloudStage\)[\s\S]*openProjectData\(request\.project, \{ id \}\)[\s\S]*setCloudLink\(\{ documentId: id, stageId: request\.stageId/);
});

test('the top page section styles its own buttons (the editor theme.css is not loaded on a fresh top page)', () => {
  const css = read('src/cloudStages.css');
  const rule = /\.cloud-landing \.tbtn\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, 'no .cloud-landing .tbtn rule');
  assert.match(rule[1], /background:\s*transparent/);
  assert.match(rule[1], /border:/);
  assert.match(rule[1], /cursor:\s*pointer/);
});

// final fix wave
test('the top page list shows nothing (no heading, no loading line) until the first list answer', () => {
  const list = read('src/components/CloudStages.jsx');
  assert.match(list, /if \(variant === 'landing' && !list\) return null;/);
  assert.doesNotMatch(list, /failed && !list/);
  // the editor's window keeps its loading line from the start
  assert.match(list, /const \[busy, setBusy\] = useState\('読み込んでいます…'\);/);
});

test('a null answer (a sender the desktop app does not know) is a plain failure, never a crash', () => {
  const list = read('src/components/CloudStages.jsx');
  assert.doesNotMatch(list, /\bresult\.(ok|code|stage)\b/, 'every read of result goes through ?.');
  assert.match(list, /const fail = useCallback\(result => \{[\s\S]*?const code = result\?\.code;/);
  for (const call of ['cloud.list()', 'cloud.rename(', 'cloud.remove(']) assert.ok(list.includes(call), call);
  assert.equal(list.match(/if \(result\?\.ok\)/g)?.length, 4, 'load, rename, remove and the save window');
});

test('the privacy page says a stage is deleted by you or on your request', () => {
  const page = read('public/privacy.html');
  assert.ok(page.includes('保存した作品は、あなたが消すか、あなたから消してほしいと連絡があったときだけ消します。'));
  assert.ok(!page.includes('あなたの操作でだけ消せます'));
  assert.ok(!page.includes('あなたが消すまで残ります'), 'the keep-period line must not say only you can delete');
  assert.ok(page.includes('levelstudioai@gmail.com'));
});
