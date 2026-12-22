// (2026-12-22) Research numbers of the school gallery as CSV (no nicknames, emails or user ids).
// Usage: node tools/gallery_stats.mjs [--local] [--out output/gallery-stats-YYYY-MM-DD.csv]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const CSV_HEADER = ['school_label', 'sentence', 'items', 'walks', 'tries', 'published_from_tries', 'compare_opens'];

/** One row per school and sentence mark. labelOf(school) is the school's name (its most common email domain). */
export function statsRows(itemsRows, sentencesRows, labelOf) {
  const groups = new Map();
  const group = (school, key) => {
    const id = `${school}\u0000${key}`;
    if (!groups.has(id)) groups.set(id, { school, sentence: '', items: 0, walks: 0, tries: 0, published_from_tries: 0, compare_opens: 0 });
    return groups.get(id);
  };
  for (const row of itemsRows) {
    const g = group(row.school, row.sentence_key);
    if (!g.sentence) g.sentence = row.sentence;
    g.items += 1;
    g.walks += row.walks;
    g.tries += row.tries;
    if (row.from_item) g.published_from_tries += 1;
  }
  for (const row of sentencesRows) group(row.school, row.sentence_key).compare_opens += row.compare_opens;
  return [...groups.values()].map(({ school, ...rest }) => ({ school_label: labelOf(school) ?? '', ...rest }));
}

// a text cell that starts with = + - @ tab or CR is read as a formula by spreadsheets: a quote in front keeps it text
const field = value => {
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
export const toCsv = rows => [CSV_HEADER.join(','), ...rows.map(row => CSV_HEADER.map(name => field(row[name])).join(','))].join('\n') + '\n';

/** The results of wrangler's --json output: the first line starting with '[' or '{' from which the rest parses (wrangler
 * may print notes before it). Throws a clear error when there is no JSON at all. */
export function parseWranglerJson(out) {
  const text = String(out ?? '');
  const lines = text.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    if (!/^\s*[[{]/.test(lines[n])) continue;
    let parsed;
    try { parsed = JSON.parse(lines.slice(n).join('\n')); } catch { continue; }
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (first?.error) throw new Error(`wrangler: ${first.error.text ?? JSON.stringify(first.error)}`);
    if (!Array.isArray(first?.results)) throw new Error('wrangler printed JSON without results');
    return first.results;
  }
  throw new Error(`wrangler printed no JSON (is it signed in, and does the database exist?):\n${text.slice(0, 500)}`);
}

/** Runs wrangler's own script with node (no shell, so the SQL reaches wrangler unchanged on Windows too). */
function query(sql, local) {
  const wranglerDir = path.dirname(createRequire(import.meta.url).resolve('wrangler/package.json'));
  const oneLine = sql.replace(/\s+/g, ' ').trim();
  const args = [path.join(wranglerDir, 'bin', 'wrangler.js'), 'd1', 'execute', 'level-studio', local ? '--local' : '--remote', '--json', '--command', oneLine];
  const out = execFileSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return parseWranglerJson(out);
}

function main() {
  const argv = process.argv.slice(2);
  const local = argv.includes('--local');
  const outIndex = argv.indexOf('--out');
  const file = outIndex >= 0 ? argv[outIndex + 1] : `output/gallery-stats-${new Date().toISOString().slice(0, 10)}.csv`;
  const items = query("SELECT school, sentence_key, sentence, walks, tries, from_item FROM gallery_items WHERE thumb <> ''", local);
  const sentences = query('SELECT school, sentence_key, compare_opens FROM gallery_sentences', local);
  const labels = new Map();
  for (const school of new Set([...items, ...sentences].map(row => row.school))) {
    // the same range as the server (functions/_lib/gallery.js schoolLabel): no LIKE wildcards from the school id
    const safe = school.replaceAll("'", "''");
    const [top] = query(`SELECT lower(substr(email, instr(email, '@') + 1)) AS domain, COUNT(*) AS n FROM users
      WHERE google_sub >= 'microsoft:${safe}:' AND google_sub < 'microsoft:${safe};' AND lower(email) LIKE '%.ac.jp' GROUP BY domain ORDER BY n DESC, domain LIMIT 1`, local);
    labels.set(school, top?.domain ?? '');
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, toCsv(statsRows(items, sentences, school => labels.get(school))));
  console.log(`wrote ${file}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
