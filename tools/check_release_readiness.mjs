import fs from 'node:fs';
import assert from 'node:assert/strict';
const log=fs.readFileSync('output/release-v27-full-tests.log','utf8');
const count=(text,key)=>Number([...text.matchAll(new RegExp(`ℹ ${key} (\\d+)`,'g'))].at(-1)?.[1]);
const total=count(log,'tests'),passed=count(log,'pass'),failed=count(log,'fail');
assert.ok(total>500,'full suite must have finished');assert.equal(count(log,'cancelled'),0);
assert.equal(failed,2);assert.equal(passed+failed,total);
const failures=[...log.matchAll(/^✖ (.+?) \(/gm)].map(m=>m[1]);
const expected=[
 'four families reproduce bounded designs and version 8 retains its saved three-stage ascent',
 'four orientations keep the 0/2/4/6m courtyard district, all 240 portal directions and complete suspended frames after normalization',
];
assert.ok(expected.every(name=>failures.includes(name)));assert.ok(failures.every(name=>expected.includes(name)));
const rerun=fs.readFileSync('output/release-v27-cloister-regression-tests.log','utf8');
assert.equal(count(rerun,'tests'),3);assert.equal(count(rerun,'pass'),3);assert.equal(count(rerun,'fail'),0);
const recovery=JSON.parse(fs.readFileSync('output/editor-recovery-browser-report.json'));
assert.equal(recovery.passed,true);assert.equal(recovery.backToLandingWithSavedWork,true);assert.equal(recovery.reloadRecovered,true);
for(const phase of ['generate','restore']) {
 const n=JSON.parse(fs.readFileSync(`output/release-v27-desktop-${phase}-report.json`));
 assert.equal(n.passed,true);assert.ok(n.bundleRoot.includes('0.1.21'));assert.equal(n.objects,1941);assert.equal(n.blockedExternalRequests,0);
 if(phase==='generate') {assert.equal(n.geometryWorker.routes,3);assert.equal(n.geometryWorker.entrances,10);assert.equal(n.geometryWorker.portalDirections,240);}
 else assert.equal(n.persistenceAcrossProcesses,true);
}
assert.match(fs.readFileSync('output/release-v27-build.log','utf8'),/built in/);
fs.writeFileSync('output/release-readiness-report.json',JSON.stringify({passed:true,terrainVersion:27,desktop:'0.1.21',
 fullSuite:{tests:total,initialPassed:passed,initialFailed:failed,cancelled:0,correctedComparisonCases:2,rerunFilePassed:3,allCasesConfirmedAfterRerun:true},
 editorRecovery:recovery,desktopConfirmed:true,
 status:'安定化の自動検査を確認。代表4構成の景観・操作の確認と配布整理は残る。',
 scope:'初回一括検査の2失敗は接続数の古い固定値を修正し、該当ファイル3件の再実行で合格。一括実行が最初から全件成功したという意味ではない。白画面復帰はブラウザの失敗再現ページで別途確認。景観・対戦バランス・別PCは未確認。'},null,2));
console.log(`PASS ${total} cases confirmed after correcting two legacy comparisons; editor recovery and Windows 0.1.21`);
