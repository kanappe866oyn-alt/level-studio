// The example sentences under the generator's input (src/diorama/examples.js): each, built without the AI in its
// mode, becomes the type and world it names and passes every check, so pressing an example never shows a stage that
// does not match its own words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIORAMA_EXAMPLES, examplesFor } from '../src/diorama/examples.js';
import { generateWorld } from '../src/diorama/join.js';

// what each example must become: layout, world, and anything else its words ask for
const EXPECT = {
  fps: [
    { layout: 'threelane', theme: 'canyon_dam' },
    { layout: 'docks', mood: 'night' },
    { layout: 'river', theme: 'jungle_ruins' },
    { layout: 'heist', theme: 'jungle_ruins' },
  ],
  free: [
    { layout: 'canal', theme: 'canal_city' },
    { layout: 'meadow', theme: 'grassland' },
    { joined: ['canal_city/harbor', 'jungle_ruins/forest', 'medieval_castle/hill'] },
    { layout: 'maze' },
  ],
  athletic: [
    { layout: 'factory', theme: 'toy_factory' },
    { layout: 'rooms', theme: 'haunted' },
    { theme: 'snow_fortress', module: 'ice' },
    { theme: 'volcano_forge', escape: true },
  ],
};

test('examples: four per mode, and one per mode when no mode is chosen', () => {
  for (const mode of ['fps', 'free', 'athletic']) assert.equal(examplesFor(mode).length, 4, mode);
  assert.deepEqual(examplesFor(null), [DIORAMA_EXAMPLES.fps[0], DIORAMA_EXAMPLES.free[0], DIORAMA_EXAMPLES.athletic[0]]);
  assert.deepEqual(examplesFor('auto'), examplesFor(null));
});

test('examples: each becomes the type and world it names and passes every check', () => {
  for (const [mode, list] of Object.entries(DIORAMA_EXAMPLES)) {
    list.forEach((text, i) => {
      const want = EXPECT[mode][i];
      const { report } = generateWorld({ text, mode });
      const label = `${mode} ${i}: ${text}`;
      assert.equal(report.mode, mode, label);
      assert.ok(report.checks.every(c => c.ok), `${label}: ${report.checks.filter(c => !c.ok).map(c => c.id).join(',')}`);
      if (want.layout) assert.equal(report.layout, want.layout, label);
      if (want.theme) assert.equal(report.themeId, want.theme, label);
      if (want.mood) assert.equal(report.mood, want.mood, label);
      if (want.joined) assert.deepEqual(report.joined.stages.map(s => `${s.themeId}/${s.layout}`), want.joined, label);
      if (want.module) assert.ok(report.course.modules.includes(want.module), label);
      if (want.escape) assert.ok(report.course.escape, label);
    });
  }
});
