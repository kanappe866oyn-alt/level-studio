// (2026-12-13, ch.77) Run before publishing the sign-in: `node tools/check_sign_in_ready.mjs`.
// While wrangler.toml exists, Cloudflare Pages takes the D1 binding and GOOGLE_CLIENT_ID from it (the
// dashboard values are ignored), so placeholders there would break or blank the live sign-in.
// Also checks the contact address: set, the same in both places, and not the git author's own mail.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function readinessProblems({ toml, code, page, personal = [], stagesMigration = true }) {
  const problems = [];
  if (!stagesMigration) problems.push('migrations/0002_stages.sql is missing (account stage saving needs it)');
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
  });
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('sign-in settings ok');
}
