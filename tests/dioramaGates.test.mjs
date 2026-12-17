// Stage 7 (2026-11-16): every type records its ways in and out in the same shape (report.gates, src/diorama/gates.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { checkGates } from '../tools/diorama_gates_eval.mjs';

test('every type: three worlds for existing types and seed 7 for outdoor additions; entrance and exit dimensions', () => {
  for (const [mode, types] of Object.entries(LAYOUTS)) for (const layout of Object.keys(types)) for (const [themeId, seed] of (types[layout].outdoor||types[layout].final ? [['canal_city', 7]] : [['canal_city', 7], ['haunted', 3], ['snow_fortress', 12]])) {
    const r = generateDiorama({ text: '', mode, layout, themeId, seed });
    assert.deepEqual(checkGates(r), [], `${mode}/${layout}/${themeId}`);
    const g = r.report.gates;
    if (mode === 'fps') { assert.deepEqual(g.entrances.map(x => x.id), ['spawn_a', 'spawn_b']); assert.ok(Math.sign(g.entrances[0].p[0]) !== Math.sign(g.entrances[1].p[0]), `${layout}: spawns on both sides`); }
    else { assert.deepEqual(g.entrances.map(x => x.id), ['start']); assert.deepEqual(g.exits.map(x => x.id), ['goal']); }
  }
});

test('the record follows a mirrored, an enlarged and a pressed build', () => {
  for (const req of [{ text: '運河の街を散歩する', variant: { mirror: true } }, { text: '15分くらい歩いて回れる大きな町' }, { text: '3本の道で拠点を取り合う撃ち合い', vary: 1 }, { text: '10分くらい遊べる長いアスレチック' }]) {
    const r = generateDiorama(req);
    assert.deepEqual(checkGates(r), [], req.text);
  }
});
