// Real model requests through the same prompts, schema, validation and assembly as the editor.
// No stored stage is substituted. Credentials and provider error bodies are never saved.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { loadEnv } from 'vite';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { buildGenerationPrompt } from '../src/core/generationPrompt.js';
import { readRequestFeelings, FEELINGS_SCHEMA } from '../src/core/requestFeelings.js';
import { getModeSchemas } from '../src/core/generationSchemas.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { compositionProgramSchema } from '../src/core/compositionProgram.js';
import { compositionUnitSchema,compositionUnitRepairSchema,compositionAnchorSchema,compositionDetailSchema,mergeCompositionUnitRepair } from '../src/core/compositionUnitPlan.js';
import { generateFaithfulStage, GENERATION_BRIEF_SCHEMA, generationReviewSchemaForIds } from '../src/core/generationFidelity.js';
import { COMPOSITION_FINISH_SCHEMA } from '../src/core/compositionFinishing.js';
import { STAGE_SHELL_SCHEMA } from '../src/core/stageShell.js';
import { validateObjects } from '../src/core/rules.js';
import { generationThinking } from '../src/core/generationThinking.js';
import { requestNatureJSON } from '../src/core/natureAIRequest.js';
import { createAIRequestBudget } from '../src/core/aiRequestBudget.js';
import { DEFAULT_CLOUD_MODEL, MODEL_PROFILES } from '../src/core/modelProfiles.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { generationImageParts } from '../src/core/generationImageParts.js';

const label = process.argv.find(a => a.startsWith('--run='))?.slice(6) || 'before';
if (!/^[a-z0-9_-]+$/.test(label)) throw Error('Invalid run name');
const root = `output/requested-town/${label}`;
const live = process.argv.includes('--live');
const resume = process.argv.find(a => a.startsWith('--resume='))?.slice(9);
if (resume && !/^[a-z0-9_-]+$/.test(resume)) throw Error('Invalid resume name');
const resumeResponse = process.argv.find(a => a.startsWith('--response='))?.slice(11) || '1-design.json';
if (!/^\d+-design\.json$/.test(resumeResponse)) throw Error('Invalid response name');
const resumeStage = process.argv.find(a => a.startsWith('--resume-stage='))?.slice(15);
if (resumeStage && (!resume || !/^[a-z0-9_-]+\/\d+-repair\.json$/.test(resumeStage))) throw Error('Invalid stage response');
const resumeDevelopment=process.argv.find(a=>a.startsWith('--resume-development='))?.slice(21);
if(resumeDevelopment&&(!resume||!/^[a-z0-9_-]+\/\d+-develop\.json$/.test(resumeDevelopment)))throw Error('Invalid development response');
const resumeUnits=process.argv.find(a=>a.startsWith('--resume-units='))?.slice(15);
if(resumeUnits&&(!resume||!/^[a-z0-9_-]+\/\d+-units\.json$/.test(resumeUnits)))throw Error('Invalid units response');
const resumeProgram=process.argv.find(a=>a.startsWith('--resume-program='))?.slice(17);
if(resumeProgram&&(!resume||!/^[a-z0-9_-]+\/\d+-program\.json$/.test(resumeProgram)))throw Error('Invalid program response');
const resumePlan=process.argv.find(a=>a.startsWith('--resume-plan='))?.slice(14);
if(resumePlan&&(!resume||resumeUnits||!/^[a-z0-9_-]+\/replayed-plan\.json$/.test(resumePlan)))throw Error('Invalid replayed unit plan');
await mkdir(root, { recursive: true });
const modelName = process.argv.find(a=>a.startsWith('--model='))?.slice(8)||DEFAULT_CLOUD_MODEL;
if(!MODEL_PROFILES.some(p=>p.id===modelName)){
  let discovered=[];try{discovered=JSON.parse(await readFile('output/composition-spacing/available-models.json','utf8'));}catch{}
  if(!/^gemini-[a-z0-9.-]+$/.test(modelName)||!discovered.some(m=>m.name===`models/${modelName}`))throw Error('Model must be offered by the app or verified by the official model list');
}
const key = loadEnv('development', process.cwd(), 'VITE_').VITE_GEMINI_API_KEY;
const casePath = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const sceneCase = casePath ? JSON.parse(await readFile(casePath, 'utf8')) : {};
const request = sceneCase.request || '幅72m、奥行64m。小さな商店街。南の入口から中央の石畳の広場まで、幅4mの歩行用の通りを一本通す。店舗付き住宅3棟、町家2棟、倉庫1棟を使い、建物は合計6棟。通りの東西に配置し、正面を通りまたは広場に向ける。屋根は赤茶色、外壁は白系。歩く道を建物や植栽で塞がない。緩やかな起伏を付ける。建物の室内と水辺は不要。';
const theme = sceneCase.theme || '商店街';
// The same one small request the app makes (--no-feelings leaves it out); recorded in 0-feelings.json so a replay uses the same answer.
let feelings = [];
if (!process.argv.includes('--no-feelings')) {
  const recorded = `${root}/0-feelings.json`;
  try { feelings = JSON.parse(await readFile(recorded, 'utf8')).concepts || []; }
  catch {
    if (live && key) {
      const feelingModel = new GoogleGenerativeAI(key).getGenerativeModel({ model: modelName, generationConfig: { temperature: 0.1, maxOutputTokens: 300, responseMimeType: 'application/json', responseSchema: FEELINGS_SCHEMA } });
      feelings = await readRequestFeelings({ request, theme, ask: prompt => requestNatureJSON({ model: feelingModel, parts: [prompt], signal: AbortSignal.timeout(30000), step: 'reading', timeoutMs: 20000 }) });
      await writeFile(recorded, JSON.stringify({ concepts: feelings }, null, 2));
    }
  }
}
const basePrompt = buildGenerationPrompt({ request, theme, mode: 'free', feelings });
if (live) await writeFile(`${root}/request.json`, JSON.stringify({ request, theme, model: modelName, source: 'live', basePrompt }, null, 2));
const signal = AbortSignal.timeout(300000), budget = createAIRequestBudget(12), calls = [];
const schema = getModeSchemas('free').fullObjectsSchema;
const ai = new GoogleGenerativeAI(key || 'unused-for-replay');
const configuration = (responseSchema, tokens, temperature) => ai.getGenerativeModel({ model: modelName, generationConfig: { ...generationThinking(modelName), maxOutputTokens: tokens, temperature, responseMimeType: 'application/json', responseSchema } });
const designer = configuration({ type: 'object', properties: { brief: GENERATION_BRIEF_SCHEMA, stage: schema }, required: ['brief', 'stage'] }, 32768, .2);
const builder = configuration(schema, 32768, .2);
const compositor = configuration(schema, 32768, .6);
let cursor = 0,reusedUnitsResponse=false,reusedProgramResponse=false;
async function call(kind, prompt, model, step, timeoutMs, context) {
  const id = ++cursor, promptPath = `${root}/${id}-${kind}-prompt.txt`, responsePath = `${root}/${id}-${kind}.json`;
  if (resume && kind === 'design') {
    const result = JSON.parse(await readFile(`output/requested-town/${resume}/${resumeResponse}`, 'utf8'));
    if (resumeStage) result.stage = JSON.parse(await readFile(`output/requested-town/${resumeStage}`, 'utf8'));
    await writeFile(responsePath, JSON.stringify(result, null, 2));
    calls.push({ id, kind, source: 'reused-live-design', origin: `${resume}/${resumeResponse}`, ...(resumeStage ? { stageOrigin: resumeStage } : {}) });
    return result;
  }
  if(resumeDevelopment&&kind==='develop'){
    const result=JSON.parse(await readFile(`output/requested-town/${resumeDevelopment}`,'utf8'));
    await writeFile(responsePath,JSON.stringify(result,null,2));
    calls.push({id,kind,source:'reused-live-development',origin:resumeDevelopment});return result;
  }
  if(resumeUnits&&kind==='units'&&!reusedUnitsResponse){
    reusedUnitsResponse=true;
    const result=JSON.parse(await readFile(`output/requested-town/${resumeUnits}`,'utf8'));
    await writeFile(responsePath,JSON.stringify(result,null,2));
    calls.push({id,kind,source:'reused-live-units',origin:resumeUnits});return result;
  }
  if(resumeProgram&&kind==='program'&&!reusedProgramResponse){
    reusedProgramResponse=true;
    const result=JSON.parse(await readFile(`output/requested-town/${resumeProgram}`,'utf8'));
    await writeFile(responsePath,JSON.stringify(result,null,2));calls.push({id,kind,source:'reused-live-program',origin:resumeProgram});return result;
  }
  if(resumePlan&&kind==='units'&&!reusedUnitsResponse){
    reusedUnitsResponse=true;
    const bundle=JSON.parse(await readFile(`output/requested-town/${resumePlan}`,'utf8'));
    if(bundle.source!=='deterministic merge of recorded AI responses'||!Array.isArray(bundle.responses)||!bundle.responses.length)throw Error('Missing recorded response provenance');
    let recordedPlan;for(const [index,path]of bundle.responses.entries()){
      if(!/^[a-z0-9_-]+\/\d+-(?:units|unit-repair|anchors)\.json$/.test(path))throw Error('Invalid recorded unit response');
      const response=JSON.parse(await readFile(`output/requested-town/${path}`,'utf8'));recordedPlan=index?mergeCompositionUnitRepair(recordedPlan,response):response;
    }
    if(JSON.stringify(recordedPlan)!==JSON.stringify(bundle.plan))throw Error('Replayed plan differs from recorded AI responses');
    await writeFile(responsePath,JSON.stringify(bundle.plan,null,2));
    calls.push({id,kind,source:'replayed-recorded-AI-plan',origin:resumePlan,responses:bundle.responses});return bundle.plan;
  }
  if (!live) {
    await writeFile(promptPath.replace('-prompt.txt', '-replay-prompt.txt'), prompt);
    try { return JSON.parse(await readFile(responsePath, 'utf8')); }
    catch (error) {
      // A replay that reaches the final review with every check passed has no recorded review to read: the stage is sound up to there.
      if (error.code === 'ENOENT' && kind === 'review') throw Object.assign(new Error('REPLAY_REVIEW_MISSING'), { code: 'REPLAY_REVIEW' });
      throw error;
    }
  }
  if (!key) throw Object.assign(Error('NO_KEY'), { code: 'NO_KEY' });
  await writeFile(promptPath, prompt);
  if (context?.layoutImagePart) await writeFile(`${root}/${id}-${kind}-layout.png`, Buffer.from(context.layoutImagePart.inlineData.data, 'base64'));
  const info = { id, kind, model: modelName, promptHash: createHash('sha256').update(prompt).digest('hex'), started: new Date().toISOString() };
  calls.push(info); console.log(`${label}: ${kind} request ${id}`);
  try {
    const result = await budget.run(() => requestNatureJSON({ model, parts: generationImageParts(prompt, context), signal, step, ...(timeoutMs ? { timeoutMs } : {}), ...(['finish', 'shell'].includes(kind) ? { retryDelaysMs: [] } : {}) }), signal);
    info.ok = true; await writeFile(responsePath, JSON.stringify(result, null, 2)); return result;
  } catch (error) {
    info.ok = false; info.code = error.code || error.status || error.name;
    if(error.status===400&&Array.isArray(error.errorDetails)){
      info.schemaViolations=error.errorDetails.flatMap(d=>Array.isArray(d.fieldViolations)?d.fieldViolations:[]).filter(v=>/response_schema|responseSchema/.test(v.field||'')).map(v=>({field:v.field,description:String(v.description||'').replaceAll(key||'NEVER_MATCH_KEY','[redacted]').slice(0,600)}));
      if(info.schemaViolations.length)console.log(JSON.stringify({schemaViolations:info.schemaViolations}));
    }
    if(error.status===400){
      const diagnosticText=String(error.message).split(/\[400[^\]]*\]/).slice(1).join('').trim();
      info.providerMessageLength=diagnosticText.length;
      info.requestIssueTerms=['schema','token','budget','min_items','max_items','maximum','length','property','enum','invalid','parameter','required','unsupported','response'].filter(term=>diagnosticText.toLowerCase().includes(term));
      info.requestIssueFlags=['schemaComplexity','schemaDepth','schemaField','schemaInvalid'].filter(flag=>({schemaComplexity:/too complex|complexity|too many states|combinator|too many schemas/i,schemaDepth:/nesting|depth|too deeply/i,schemaField:/unknown name|unknown field|unrecognized field/i,schemaInvalid:/schema.*invalid|invalid.*schema/i}[flag]).test(String(error.message)));
      console.log(JSON.stringify({requestIssueFlags:info.requestIssueFlags,providerMessageLength:info.providerMessageLength,requestIssueTerms:info.requestIssueTerms}));
    }
    throw error;
  }
}
const paired = createPairedStageDesigner({ basePrompt, request, theme, mode: 'free', feelings, onStatus: console.log,
  requestDesign: p => call('design', p, designer, 'drafting', 180000), requestRepair: (p, context) => call(context?.development ? 'develop' : 'repair', p, context?.development ? compositor : builder, 'drafting', undefined, context),
  requestCompositionProgram:(resumeUnits||resumePlan)&&!resumeProgram?undefined:(p,context)=>call('program',p,configuration(compositionProgramSchema(request,context?.brief),6144,.35),'drafting',undefined,context),
  requestCompositionPlan:(p,context)=>call(context.anchorsOnly?'anchors':context.unitRepair?'unit-repair':'units',p,configuration(context.anchorsOnly?compositionAnchorSchema(context.requiredAnchorIds):context.program?compositionDetailSchema(context.modelKeys,context.program,context.requiredAnchorIds):(context.unitRepair?compositionUnitRepairSchema:compositionUnitSchema)(context.modelKeys,context.requiredAnchorIds),16384,.35),'drafting',undefined,context) });
const report = { request, model: modelName, live, ...(resume ? { reusedDesign: resume } : {}), ...(resumeStage ? { reusedStage: resumeStage } : {}), ...(resumeDevelopment?{reusedDevelopment:resumeDevelopment}:{}),...(resumeUnits?{reusedUnits:resumeUnits}:{}), calls, started: new Date().toISOString() }, started = Date.now();
try {
  const result = await generateFaithfulStage({ request, theme, mode: 'free', hasImage: false, signal, basePrompt,
    normalize: validateObjects, validateStage: (o, raw) => inspectDirectGenerationDraft(o, 'free', raw),
    requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview: (p, context) => call('review', p, configuration(generationReviewSchemaForIds(context?.reviewObjectIds),6144,.1), 'reviewing', undefined, context),
    requestFinish: p => call('finish', p, configuration(COMPOSITION_FINISH_SCHEMA, 2048, .2), 'drafting', 18000),
    requestShell: p => call('shell', p, configuration(STAGE_SHELL_SCHEMA, 4096, .3), 'drafting', 25000),
    onStatus: console.log });
  const project = { metadata: { game_mode: 'free', theme, generator: 'gemini', design_rationale: result.design_rationale }, logs: createEmptyLogs(), objects: result.objects };
  await writeFile(`${root}/project.json`, JSON.stringify(project, null, 2));
  report.passed = true; report.objects = result.objects.length; report.buildings = result.objects.filter(o => o.role === 'building').map(({ id, variant, pos, rot, color, color2 }) => ({ id, variant, pos, rot, color, color2 }));
} catch (error) {
  report.passed = false; report.code = error.code || error.status || error.name; if (report.code === 'REPLAY_REVIEW') report.reachedReview = true;
  report.error = error.code === 'GENERATION_VALIDATION' ? error.message : `Generation stopped (${report.code})`;
}
report.seconds = Math.round((Date.now() - started) / 100) / 10; report.liveCalls = budget.used;
await writeFile(`${root}/report${live ? '' : '.replay'}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, code: report.code, calls: report.liveCalls, seconds: report.seconds, error: report.error }));
