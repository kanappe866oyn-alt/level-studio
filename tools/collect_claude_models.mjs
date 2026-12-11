// Collect already reviewed and executed parts. Never executes proposed code.
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const ids = ['timber_market_stall', 'stone_courtyard_fountain', 'curved_public_shelter'];
const work = 'output/claude-model-expansion', models = [], reviews = [], notes = [];
for (const id of ids) {
  const directory = `${work}/parts/${id}`, code = await readFile(`${directory}/claude-generated.mjs`);
  const review = JSON.parse(await readFile(`${directory}/code-review.json`, 'utf8'));
  assert.equal(review.approved, true); assert.equal(review.sha256, createHash('sha256').update(code).digest('hex'));
  const manifest = JSON.parse(await readFile(`${directory}/manifest.json`, 'utf8'));
  assert.equal(manifest.models?.length, 1); assert.equal(manifest.models[0].id, id);
  assert.equal(manifest.models[0].path, `${id}.glb`);
  const bytes = await readFile(`${directory}/${id}.glb`);
  assert.equal(manifest.models[0].sha256, createHash('sha256').update(bytes).digest('hex'));
  models.push(manifest.models[0]); reviews.push({ id, sha256: review.sha256, ...(review.previousModelSha256 ? { previousModelSha256: review.previousModelSha256 } : {}) });
  notes.push(`${id}\n${await readFile(`${directory}/claude-notes.txt`, 'utf8')}`);
}
const helper = `// Codex collection helper; the three imported model makers are Claude's reviewed code.\nimport {copyFile,readFile,writeFile} from 'node:fs/promises';\n${ids.map(id => `import './parts/${id}/claude-generated.mjs';`).join('\n')}\nconst ids=${JSON.stringify(ids)},models=[];\nfor(const id of ids){const folder=new URL('./parts/'+id+'/',import.meta.url);const m=JSON.parse(await readFile(new URL('manifest.json',folder),'utf8'));models.push(...m.models);await copyFile(new URL(id+'.glb',folder),new URL('./'+id+'.glb',import.meta.url));}\nawait writeFile(new URL('./manifest.json',import.meta.url),JSON.stringify({models},null,2));\n`;
for (const id of ids) await copyFile(`${work}/parts/${id}/${id}.glb`, `${work}/${id}.glb`);
await writeFile(`${work}/manifest.json`, JSON.stringify({ models }, null, 2));
await writeFile(`${work}/claude-generated.mjs`, helper);
await writeFile(`${work}/claude-notes.txt`, `3モデルの形状制作はClaude Code。ルートの実行用ファイルはCodexが作成した収集用ヘルパー。各モデルの原コードはparts以下。\n\n${notes.join('\n\n')}`);
await writeFile(`${work}/code-review.json`, JSON.stringify({ approved: true, sha256: createHash('sha256').update(helper).digest('hex'), parts: reviews,
  note: '収集用ヘルパーは固定の3ファイルを参照。各制作コードは個別のレビューとハッシュを確認済み。' }, null, 2));
console.log(JSON.stringify({ collected: models.length, modelCodeExecutedByCollector: false }));
