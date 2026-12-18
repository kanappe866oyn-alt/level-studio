// (2026-12-09, docs chapter 70, E) Compared with the stages made before: a small print of each stage (never the stage),
// a build like one made before made another way (another seed / press, an empty cell first), nothing changed when
// there is nothing to compare with, the prints kept in localStorage and removable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama, fidelityScore } from '../src/diorama/generate.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { stageFingerprint, stageSimilarity, stageCell, encodeSkeleton, decodeSkeleton, chooseNovel, noveltyLine, SAME_STAGE } from '../src/diorama/novelty.js';
import { readPrints, recordPrint, clearPrints, addPrint, MAX_PRINTS, STAGE_MEMORY_KEY } from '../src/core/stageMemory.js';

// (2026-12-10, docs chapter 71) the lakeside village keeps its lake now: its 「小さな」 is kept at the type's smallest
// (fidelity.js), and the other builds (assembled, larger, no lake) keep less of the request, so they are not taken.
// The forest village is the sentence that shows another way of building.
const TEXT = '森の中の小さな村を散歩する';
const memoryStorage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
const shape = r => r.objects.map(o => `${o.name}|${o.pos.map(v => v.toFixed(2)).join(',')}`).join(';');

test('the print is small, the same stage is 1, another mode is 0, the skeleton letters read back', () => {
  const r = generateDiorama({ text: TEXT, seed: 101 });
  const fp = stageFingerprint(r);
  assert.ok(JSON.stringify(fp).length < 1024, 'a print is under 1 KB');
  assert.equal(fp.skeleton.length, 144);
  assert.ok(!('objects' in fp) && !JSON.stringify(fp).includes(TEXT), 'no stage and no sentence in the print');
  assert.equal(stageSimilarity(fp, fp), 1);
  assert.equal(stageSimilarity(fp, { ...fp, mode: 'fps' }), 0);
  const grid = [0, 5, 11, 12, 21, 22, 31, 32, 41, 42, 111, 142, ...new Array(132).fill(0)];
  assert.deepEqual(decodeSkeleton(encodeSkeleton(grid)).grid, grid);
  assert.match(stageCell(fp), /^free\|f\d\|h\d\|b\d\|p.+\|c.$/);
});

test('nothing to compare with: the build is exactly the one made before (first build unchanged)', () => {
  const a = generateDiorama({ text: TEXT, seed: 202 });
  const b = generateNovel({ text: TEXT, seed: 202 }, []);
  assert.equal(shape(b.result), shape(a));
  assert.equal(b.result.report.seed, a.report.seed);
  assert.equal(b.result.report.novelty.changed, false);
  // prints of another mode are not compared
  const other = { fp: { ...b.fp, mode: 'fps' }, cell: 'fps' };
  assert.equal(shape(generateNovel({ text: TEXT, seed: 202 }, [other]).result), shape(a));
});

test('rounded colour bins are normalized: identity is exactly 1 and comparisons stay symmetric in 0..1',()=>{
  const print=(hue,grey=0)=>({mode:'free',skeleton:'b'.repeat(144),buildings:{n:0,at:0},look:{groups:{},hue,grey,light:0.5}});
  const bins=[
    [[0.34,0.34,0.33,0,0,0],0],
    [[0.33,0.33,0.33,0,0,0],0],
    [[0,0,0,0,0,0],0],
    [[0.33,0.33,0,0,0,0],0.35],
    [[0,0,0,0,0,1],0],
  ];
  for(let i=1;i<=100;i++) bins.push([Array.from({length:6},(_,j)=>((i*(j+3)*17)%101)/100),(i%17)/100]);
  for(const [h,g] of bins) {
    const a=print(h,g);
    assert.equal(stageSimilarity(a,JSON.parse(JSON.stringify(a))),1);
    for(const [hh,gg] of bins.slice(0,5)) {
      const b=print(hh,gg),ab=stageSimilarity(a,b),ba=stageSimilarity(b,a);
      assert.ok(ab>=0 && ab<=1,`${ab}`);assert.equal(ab,ba);
      assert.ok(stageSimilarity(a,b,{parts:true}).look<=1);
    }
  }
  assert.equal(stageSimilarity(print([0.34,0.34,0.33]),print([0.68,0.68,0.66])),1);
});

test('a build like one made before is made another way, keeping the checks and what the request kept', () => {
  const first = generateNovel({ text: TEXT, seed: 303 }, []);
  const archive = addPrint([], { fp: first.fp, cell: first.cell });
  const again = generateNovel({ text: TEXT, seed: 303 }, archive, { limitMs: 1e9 });
  const n = again.result.report.novelty;
  assert.ok(n.before >= SAME_STAGE, 'the same request and seed is "the same stage again"');
  assert.equal(n.changed, true);
  assert.ok(n.after < n.before);
  assert.notEqual(shape(again.result), shape(first.result));
  assert.ok(again.result.report.checks.every(c => c.ok));
  assert.ok(fidelityScore(again.result.report) >= fidelityScore(first.result.report));
  // the seed and press number it was made with rebuild exactly that stage (a saved stage, opened again)
  assert.equal(shape(generateDiorama({ text: TEXT, ...again.made })), shape(again.result));
  assert.match(noveltyLine(n), /^前に作ったステージと似ていたので、組み方を変えました/);
});

test('a press of 「別の配置で作る」 is compared too', () => {
  const first = generateDiorama({ text: TEXT, seed: 404 });
  const press = { text: TEXT, seed: 405, vary: 1, keepMet: fidelityScore(first.report), firstLayout: first.report.layout, firstStage: { objects: first.objects, plan: first.plan } };
  const p1 = generateNovel(press, []);
  const archive = addPrint([], { fp: p1.fp, cell: p1.cell });
  const p2 = generateNovel(press, archive, { limitMs: 1e9 });
  assert.equal(p2.result.report.novelty.changed, true);
  assert.ok(p2.result.report.checks.every(c => c.ok));
  assert.ok(fidelityScore(p2.result.report) >= fidelityScore(p1.result.report));
});

test('a build unlike every print is kept as it is, without other builds', () => {
  const a = generateDiorama({ text: TEXT, seed: 505 });
  const far = { ...stageFingerprint(a), skeleton: 'B'.repeat(144), buildings: { n: 40, at: 511 }, look: { groups: { building: 50 }, hue: [0, 0, 0, 0, 1, 0], grey: 0, light: 0.1 } };
  const b = generateNovel({ text: TEXT, seed: 505 }, [{ fp: far, cell: stageCell(far) }]);
  assert.equal(b.result.report.novelty.changed, false);
  assert.equal(b.result.report.novelty.tries, undefined);
  assert.equal(shape(b.result), shape(a));
});

test('the choice: only builds that pass and keep the request, an empty cell first, then the least alike', () => {
  const c = (cell, sim, ok = true, score = 1) => ({ cell, near: { sim }, ok, score });
  const first = c('A', 0.9);
  const archive = [{ cell: 'A' }, { cell: 'B' }];
  assert.equal(chooseNovel([first, c('B', 0.2), c('C', 0.6)], archive).cell, 'C');
  assert.equal(chooseNovel([first, c('C', 0.6, false), c('B', 0.5)], archive).cell, 'B');
  assert.equal(chooseNovel([first, c('C', 0.1, true, 0.5)], archive), first);
});

test('the prints are kept small, newest first, at most MAX_PRINTS; bad data and a broken storage are ignored; they can be cleared', () => {
  const s = memoryStorage();
  const fp = stageFingerprint(generateDiorama({ text: TEXT, seed: 606 }));
  assert.deepEqual(readPrints(s), []);
  for (let i = 0; i < MAX_PRINTS + 5; i++) assert.equal(recordPrint({ fp, cell: `c${i}` }, s), true);
  const kept = readPrints(s);
  assert.equal(kept.length, MAX_PRINTS);
  assert.equal(kept[0].cell, `c${MAX_PRINTS + 4}`);
  assert.ok(s.getItem(STAGE_MEMORY_KEY).length < MAX_PRINTS * 700, 'a few dozen KB at most');
  s.setItem(STAGE_MEMORY_KEY, '{not json');
  assert.deepEqual(readPrints(s), []);
  const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('no'); } };
  assert.deepEqual(readPrints(broken), []);
  assert.equal(recordPrint({ fp, cell: 'x' }, broken), false);
  recordPrint({ fp, cell: 'x' }, s);
  assert.equal(clearPrints(s), true);
  assert.deepEqual(readPrints(s), []);
});
