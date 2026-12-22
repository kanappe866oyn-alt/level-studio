// (2026-12-13, ch.77) Run before publishing the sign-in: `node tools/check_sign_in_ready.mjs`.
// While wrangler.toml exists, Cloudflare Pages takes the D1 binding and GOOGLE_CLIENT_ID from it (the
// dashboard values are ignored), so placeholders there would break or blank the live sign-in.
// Also checks the contact address: set, the same in both places, and not the git author's own mail.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// The check cannot see Cloudflare's secrets, so it only reminds.
export const SECRET_REMINDER = 'reminder: set USER_KEY_SECRET (Production) before publishing the my page, then check with: npx wrangler pages secret list --project-name level-studio (steps: docs/マイページの準備手順_2026-12-15.md)';
// (2026-12-22) shown when wrangler.toml has a Microsoft client id: without the secret the button stays hidden
export const MICROSOFT_REMINDER = 'reminder: MICROSOFT_CLIENT_ID is set; the button shows only once MICROSOFT_CLIENT_SECRET (Production) is a Pages secret too (steps: docs/Microsoftログインの準備手順_2026-12-22.md)';

export function readinessProblems({ toml, code, page, personal = [], stagesMigration = true, aiMigration = true, userKeysMigration = true }) {
  const problems = [];
  if (!stagesMigration) problems.push('migrations/0002_stages.sql is missing (account stage saving needs it)');
  // (2026-12-14, ch.79) The AI proxy counts calls in D1, keeps its key only as a Pages secret, and the privacy page must tell people their text goes to Google.
  if (!aiMigration) problems.push('migrations/0003_ai_usage.sql is missing (the AI proxy counts calls in it; apply it to the remote D1 before publishing)');
  // (2026-12-15, ch.80) The my page keeps each person's Gemini key encrypted in D1; the encryption secret is a Pages secret only.
  if (!userKeysMigration) problems.push('migrations/0004_user_keys.sql is missing (the my page stores registered keys in it; apply it to the remote D1 before publishing)');
  if (toml.includes('USER_KEY_SECRET')) problems.push('wrangler.toml: USER_KEY_SECRET must not be here; it is a Pages secret (Production only)');
  if (!page.includes('マイページ')) problems.push('public/privacy.html does not mention the my page (registered key, account deletion); rewrite it for ch.80');
  // (2026-12-22) Microsoft sign-in: the client id is public (wrangler.toml), the client secret a Pages secret only
  if (toml.includes('MICROSOFT_CLIENT_SECRET')) problems.push('wrangler.toml: MICROSOFT_CLIENT_SECRET must not be here; it is a Pages secret (Production only)');
  const microsoftId = /MICROSOFT_CLIENT_ID\s*=\s*"([^"]*)"/.exec(toml)?.[1] ?? '';
  if (microsoftId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(microsoftId)) problems.push('wrangler.toml: MICROSOFT_CLIENT_ID is not an Application (client) ID (a GUID)');
  if (microsoftId && !page.includes('Microsoft')) problems.push('public/privacy.html does not mention the Microsoft sign-in');
  // (2026-12-22) School gallery admins: users.id values (UUIDs), comma separated; empty = nobody
  const admins = (/GALLERY_ADMINS\s*=\s*"([^"]*)"/.exec(toml)?.[1] ?? '').split(',').map(id => id.trim()).filter(Boolean);
  if (admins.some(id => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) problems.push('wrangler.toml: GALLERY_ADMINS must be users.id values (UUIDs) separated by commas, or empty');
  if (toml.includes('GEMINI_PROXY_KEY')) problems.push('wrangler.toml: GEMINI_PROXY_KEY must not be here; it is a Pages secret (Production only)');
  if (page.includes('AIのキーは、今もサーバーに送っていません')) problems.push('public/privacy.html still says the AI key is never sent to the server; rewrite it for the AI proxy');
  const databaseId = /database_id\s*=\s*"([^"]*)"/.exec(toml)?.[1] ?? '';
  const clientId = /GOOGLE_CLIENT_ID\s*=\s*"([^"]*)"/.exec(toml)?.[1] ?? '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(databaseId) || /^[0-]+$/.test(databaseId)) problems.push('wrangler.toml: database_id is still the placeholder; put in the real D1 id');
  if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)) problems.push('wrangler.toml: GOOGLE_CLIENT_ID is empty or not a Google OAuth client id');
  const inCode = /CONTACT_EMAIL\s*=\s*'([^']*)'/.exec(code)?.[1] ?? '';
  const inPage = /data-contact="([^"]*)"/.exec(page)?.[1] ?? '';
  const mailto = /id="contact"[^>]*href="mailto:([^"]*)"/.exec(page)?.[1] ?? '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(inCode)) problems.push('src/core/contact.js: CONTACT_EMAIL is empty or not an address');
  else if (inPage !== inCode || mailto !== inCode) problems.push('public/privacy.html: data-contact and mailto must equal CONTACT_EMAIL');
  if (page.includes('>準備中</a>')) problems.push('public/privacy.html still says 準備中');
  if (inCode && personal.map(mail => mail.toLowerCase()).includes(inCode.toLowerCase())) problems.push('CONTACT_EMAIL is the git author address; use the LEVEL STUDIO-only address');
  return problems;
}

function gitEmails() {
  return ['--global', '--local'].map(scope => { try { return execFileSync('git', ['config', scope, 'user.email'], { encoding: 'utf8' }).trim(); } catch { return ''; } }).filter(Boolean);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const problems = readinessProblems({
    toml: fs.readFileSync('wrangler.toml', 'utf8'),
    code: fs.readFileSync('src/core/contact.js', 'utf8'),
    page: fs.readFileSync('public/privacy.html', 'utf8'),
    personal: gitEmails(),
    stagesMigration: fs.existsSync('migrations/0002_stages.sql'),
    aiMigration: fs.existsSync('migrations/0003_ai_usage.sql'),
    userKeysMigration: fs.existsSync('migrations/0004_user_keys.sql'),
  });
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('sign-in settings ok');
  console.log(SECRET_REMINDER);
  if (/MICROSOFT_CLIENT_ID\s*=\s*"[^"]+"/.test(fs.readFileSync('wrangler.toml', 'utf8'))) console.log(MICROSOFT_REMINDER);
}
