// Codex collection helper; the three imported model makers are Claude's reviewed code.
import {copyFile,readFile,writeFile} from 'node:fs/promises';
import './parts/timber_market_stall/claude-generated.mjs';
import './parts/stone_courtyard_fountain/claude-generated.mjs';
import './parts/curved_public_shelter/claude-generated.mjs';
const ids=["timber_market_stall","stone_courtyard_fountain","curved_public_shelter"],models=[];
for(const id of ids){const folder=new URL('./parts/'+id+'/',import.meta.url);const m=JSON.parse(await readFile(new URL('manifest.json',folder),'utf8'));models.push(...m.models);await copyFile(new URL(id+'.glb',folder),new URL('./'+id+'.glb',import.meta.url));}
await writeFile(new URL('./manifest.json',import.meta.url),JSON.stringify({models},null,2));
