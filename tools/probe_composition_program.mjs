// Probe a functional space plan before committing a new generation stage.
// Credentials and provider error bodies are never printed or written.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {loadEnv} from 'vite';
import {GoogleGenerativeAI} from '@google/generative-ai';
import {requestNatureJSON} from '../src/core/natureAIRequest.js';
import {generationThinking} from '../src/core/generationThinking.js';
import {compositionUnitPlanContext} from '../src/core/compositionUnitPlan.js';
import {COMPOSITION_PROGRAM_SCHEMA,inspectCompositionProgram} from '../src/core/compositionProgram.js';
const root='output/composition-program';await mkdir(root,{recursive:true});
const sceneCase=JSON.parse(await readFile('eval/case.development-shared-studio.json','utf8'));
const source=JSON.parse(await readFile('output/requested-town/units-studio-compact/1-design.json','utf8'));
const context=compositionUnitPlanContext({...sceneCase,brief:source.brief,stage:source.stage});
const schema=COMPOSITION_PROGRAM_SCHEMA,repair=process.argv.includes('--repair'),suffix=repair?'-repaired':process.argv.includes('--world-axes')?'-world':'';
const prompt=`3D空間の「用途に割り当てる実寸の使用領域」だけを設計する。家具の個別位置や部材はまだ出さない。次の段階で別のAIが実寸の一組を作り、アプリがその組を領域内に入るだけ反復する。JSONのみ。
${context.prompt.split('【場所を先に設計する】')[0]}
この出力ではunitsやmembersは書かずregionsを書く。地面の位置と実寸は保持する。各regionは実際の床の内側の矩形。position=[世界X,床の高さ,世界Z]、widthは世界X方向の幅、depthは世界Z方向の奥行m。yawは家具の一組を向ける方向であり、領域の幅・奥行を回転させない。
主用途をまず床へ割り当て、通路と他用途を分ける。複数の作業席や設備帯など同じ行為を繰り返す領域はusage=populate。これは一つの机の場所ではなく、その機能に今回使う床の範囲である。実物の一組（机+椅子+機器等）がその範囲へ入るだけ繰り返される。gap_width/depthは実物の一組の外縁間に残す通路や作業余白。min_assembliesはこの領域へ割り当てる完成した組の最低数。人数が未指定なら設計仮定として選び、ユーザーが指定した数と説明しない。
噴水・一つの休憩場所・唯一の設備などはusage=one_place。region全体で一つの用途の組を作り、その幅と奥行きへ必要な部材を構成する。歩く帯や明示の余白はusage=openで何も置かない。入口から各使用領域の境界へつなぎ、家具の領域や壁を貫通させて帯を伸ばさない。one_place/openのgapは0、min_assembliesはone_place=1、open=0。
同じ床高の使用領域は互いに重ねず、壁の厚みと入口も空ける。地域の名前・用途・evidenceは元の要求に対応させる。evidenceは元の要求から連続した箇所をそのまま引用。確保する動線と利用領域の面積を実寸で計算してallocation_reasonで説明し、空いている床を使われている面積として水増ししない。特定の部屋テンプレート、決まった席数、決まった3エリア等にはしない。`;
let input=prompt;
if(repair){const previous=JSON.parse(await readFile(`${root}/program.json`,'utf8')),issues=inspectCompositionProgram(previous,source.stage,sceneCase.request);await writeFile(`${root}/report.validation.json`,JSON.stringify({passed:!issues.length,issues},null,2));input+=`\n直前の領域案:${JSON.stringify(previous)}\n実寸で見つかった問題:${issues.join('\n')}\n床と用途を保持して領域案全体を修正する。`;}
await writeFile(`${root}/request${suffix}.txt`,input);
const key=loadEnv('development',process.cwd(),'VITE_').VITE_GEMINI_API_KEY;
if(!key)throw Error('NO_KEY');
const modelName='gemini-3.5-flash-lite',ai=new GoogleGenerativeAI(key),model=ai.getGenerativeModel({model:modelName,generationConfig:{...generationThinking(modelName),temperature:.35,maxOutputTokens:6144,responseMimeType:'application/json',responseSchema:schema}});
try{
 const result=await requestNatureJSON({model,parts:[{text:input}],signal:AbortSignal.timeout(110000),step:'drafting'}),issues=inspectCompositionProgram(result,source.stage,sceneCase.request);
 await writeFile(`${root}/program${suffix}.json`,JSON.stringify(result,null,2));
 await writeFile(`${root}/report${suffix}.json`,JSON.stringify({passed:!issues.length,model:modelName,liveCalls:1,regions:result.regions.length,issues,date:new Date().toISOString()}));
 console.log(JSON.stringify({passed:!issues.length,issues,regions:result.regions.map(r=>({id:r.id,usage:r.usage,area:r.width*r.depth,min:r.min_assemblies}))}));
}catch(error){const report={passed:false,code:error.code||error.status||error.name,liveCalls:1};await writeFile(`${root}/report${suffix}.json`,JSON.stringify(report));console.log(JSON.stringify(report));}
