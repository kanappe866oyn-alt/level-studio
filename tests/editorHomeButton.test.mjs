// (2026-12-13, ch.78) The owner asked for a plain way back to the top page from the editor: the LEVEL STUDIO logo in
// the toolbar is that button (the 「トップへ」 entry in 「その他の操作」 stays too). Static checks, like the other UI tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(file, 'utf8');

test('the toolbar logo is a button that goes back to the top page, keeping the work', () => {
  const toolbar = read('src/components/TopToolbar.jsx');
  assert.match(toolbar, /<button type="button" className="studio-brand"[^>]*aria-label="トップページへ戻る"[^>]*onClick=\{\(\) => setIsEditorStarted\(false\)\}/);
  assert.doesNotMatch(toolbar, /<div className="studio-brand">/);
  // the menu entry is still there for people who look in the menu
  assert.match(toolbar, /setIsEditorStarted\(false\)\)\}>トップへ<\/button>/);
});

test('the logo button looks like the logo, shows it can be pressed, and stays on narrow screens', () => {
  const theme = read('src/theme.css');
  assert.match(theme, /button\.studio-brand \{[^}]*background: none;[^}]*border: 0;[^}]*cursor: pointer;/);
  assert.match(theme, /button\.studio-brand:hover/);
  assert.match(theme, /button\.studio-brand:focus-visible/);
  // under 1100px only the words hide; the mark stays so the way back is always visible
  assert.match(theme, /@media \(max-width: 1100px\) \{ \.studio-brand \.studio-word \{ display: none; \}/);
});

// (2026-12-17, after publishing) the play keys line is capped at 360px but kept the old one-line rule (nowrap): with the
// shooting, target and car keys it ran out of its box to the right in a wide window. The capped box wraps its words.
test('play keys line wraps inside its capped box', () => {
  const theme = read('src/theme.css');
  const rule = theme.match(/\.app \.play-hint \{([^}]*)\}/)?.[1] || '';
  assert.match(rule, /max-width:/);
  assert.match(rule, /white-space: normal;/);
});
