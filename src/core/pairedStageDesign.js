import { generationDesignInstructions } from './generationInstructions.js';
import { compositionDevelopmentRequested, compositionDevelopmentPrompt, sparseInitialDesign, underbuiltForUse } from './compositionDevelopment.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import {canPlanCompositionUnits,compositionUnitPlanContext,mergeCompositionUnitRepair,sanitizeCompositionUnitIds} from './compositionUnitPlan.js';
import {compileCompositionUnits} from './compositionUnits.js';
import {requestFixesPositions} from './assemblyClearance.js';
import {generationValidationError} from './generationErrors.js';
import {recoverMislabelledNativeRole} from './modelLibrary.js';
import {canPlanCompositionProgram,compositionProgramPrompt,compositionProgramDetailPrompt,inspectCompositionProgram,bindCompositionProgram,fitCompositionProgram,fitCompositionProgramCapacity,rebindProgramGeometry} from './compositionProgram.js';

// Editing units can only move what units and anchors own. A problem reported on any other object of the design (a fence the
// design wrote as a placement_grid, a station that overruns the ground) can never be fixed that way, so the ordinary repair,
// which re-issues every object, takes it. A line that also names a unit member stays a unit problem.
const ANCHOR_ROLES=new Set(['ground','wall','path','corridor','platform','bridge']);
export function hasLooseObjectIssue(stage,issues){
  const lines=(Array.isArray(issues)?issues:[]).flatMap(issue=>String(issue).split('\n')).filter(line=>line.trim());
  const objects=stage?.objects||[],owned=objects.filter(o=>String(o.id).includes('__')).map(o=>String(o.id));
  const loose=objects.filter(o=>!String(o.id).includes('__')&&!ANCHOR_ROLES.has(o.role)).map(o=>String(o.id));
  return lines.some(line=>!owned.some(id=>line.includes(id))&&loose.some(id=>line.startsWith(`${id}:`)));
}

// The validated-brief pipeline still owns validation and repair. Developed
// requests refine the coarse paired draft once before that validation begins.
export function createPairedStageDesigner({ basePrompt, request = '', theme = '', mode = 'free', hasImage = false, requestDesign, requestRepair, requestCompositionPlan, requestCompositionProgram, feelings = [], onStatus = () => {} }) {
  let pendingStage,activeUnits,spaceProgram;
  const requestUnits=async(stage,context,previous)=>{
    const input=compositionUnitPlanContext({request,theme,brief:context?.brief,stage,feelings});
    if(!previous&&!spaceProgram&&requestCompositionProgram&&canPlanCompositionProgram(stage,request)){
      let feedback='';
      for(let attempt=0;attempt<2;attempt++){
        const program=fitCompositionProgram(await requestCompositionProgram(compositionProgramPrompt(input)+feedback,context),stage,request);
        const issues=inspectCompositionProgram(program,stage,request);
        if(!issues.length){spaceProgram=program;break;}
        if(attempt===1)throw generationValidationError(`用途ごとの使用領域を設計できませんでした。${issues.slice(0,8).join('\n')}`);
        feedback=`\n【直前の案】${JSON.stringify(program)}\n【実形状の検査結果】${issues.slice(0,8).join('\n')}\n指示と床の寸法を保持して領域を修正してください。`;
      }
    }
    const contracts=(context?.compositionContracts||[]).map(({label,layer,maxGap,targetSpan,models})=>({label,layer,maxGap,targetSpan,models}));
    const problemGeometry=(stage.objects||[]).filter(o=>(context?.repairIssues||[]).some(issue=>issue.includes(o.id))).slice(0,16).map(({id,pos,size,rot,role,variant})=>({id,pos,size,rot,model_key:`${role}/${variant}`}));
    const tail=previous?`\n【前の場所の計画】${JSON.stringify(previous)}\n【最終実物の検査で見つかった問題】${JSON.stringify(context?.repairIssues||[])}\n【問題の実物の単位展開後の世界座標】${JSON.stringify(problemGeometry)}\n【保持する最初の間隔・範囲と種類/個数の計画】${JSON.stringify(contracts)}\n元の要求を保持して問題を実配置で直す。unit/memberのid、label、min_assemblies、spacing_layer、max_gap、target_spanは保持する。世界座標はunitのplacementとmemberのローカル座標を合成した位置。placementを内側へ動かしたのにmemberを逆向きへ同量動かして相殺しない。修正後の合成位置が問題の実物で実際に変わることを確認する。植栽の根元が道に入る場合は場所や単位内の位置を直し、道を削除/縮小して代用しない。既に保持されている正しい道や壁はanchor_updates=[]で保持できる。問題の単位だけunit_updatesへ出す。展開された数百個の個別objectsを列挙しない。`:'';
    let feedback='',anchorBase,programRepairRequested=false;
    for(let attempt=0;attempt<2;attempt++){
      const anchorsOnly=!!anchorBase;
      const prompt=anchorsOnly?`元の指示:${request}\n保持する地面と、修正が必須の道/壁:${JSON.stringify(stage.objects.filter(o=>o.role==='ground'||input.requiredAnchorIds.includes(o.id)))}\n${feedback}\nanchor_updatesだけを返す。各IDの完全な実形状を出し直す。曲がる散策路はrole=path/type=splineで3点以上の一直線でない世界座標pointsを作る。元のplacementsは使わない。植栽や家具のunitsは既に設計済みで変更しない。`:input.prompt+tail+feedback+(previous?'\n【修正の出力】unit_updatesには問題のある単位だけを元と同じidで出す。未修正の単位はアプリが保持する。anchor_updatesには問題のある道/壁だけを出す。spatial_planとtradeoffsも返す。全unitsやobjectsは返さない。':'');
      const detailProgram=!previous&&!anchorsOnly?spaceProgram:undefined;
      const response=await requestCompositionPlan(prompt+(detailProgram?compositionProgramDetailPrompt(detailProgram):''),{...context,program:detailProgram,modelKeys:input.modelKeys,requiredAnchorIds:input.requiredAnchorIds,unitRepair:!!previous,anchorsOnly});
      let plan;
      try{plan=anchorsOnly?mergeCompositionUnitRepair(anchorBase,response):previous?mergeCompositionUnitRepair(previous,response):detailProgram?bindCompositionProgram(detailProgram,response):response;}
      catch(error){feedback=`\n修正形式の問題:${error.message}`;if(attempt===1)throw generationValidationError(error.message);continue;}
      if(plan&&Array.isArray(plan.units))plan=sanitizeCompositionUnitIds(plan).plan;
      const strictPosition=requestFixesPositions(request);
      let result=compileCompositionUnits(stage,plan,{request,fitFurniture:!strictPosition});
      // A repair that makes the assembly bigger needs its region measured again as well: the first build fitted it to the smaller one.
      for(let fit=0;(detailProgram||previous&&spaceProgram&&Array.isArray(plan?.units))&&result.capacityIssue&&fit<spaceProgram.regions.length;fit++){
        const fitted=fitCompositionProgramCapacity(spaceProgram,result.capacityIssue,stage,request);if(!fitted)break;
        const fittedPlan=detailProgram?bindCompositionProgram(fitted,response):rebindProgramGeometry(plan,fitted),compiled=compileCompositionUnits(stage,fittedPlan,{request,fitFurniture:!strictPosition});
        spaceProgram=fitted;plan=fittedPlan;result=compiled;
      }
      const missing=input.requiredAnchorIds.filter(id=>!plan?.anchor_updates?.some(update=>update.id===id));
      if(missing.length){if(!result.issues.length)anchorBase=plan;result.issues.push(`${missing.join(', ')}の不正な基本形状の反復を、anchor_updatesへ同じIDの実形状として出し直してください。`);}
      if(!result.issues.length){activeUnits={stage:result.draft,plan};return{...result.draft,compositionUnitChanges:result.changes};}
      if(!programRepairRequested&&detailProgram&&result.issues.some(s=>/placement_region|min_assemblies|最低|組数/.test(s))){
        programRepairRequested=true;
        const revised=fitCompositionProgram(await requestCompositionProgram(compositionProgramPrompt(input)+`\n【直前の領域】${JSON.stringify(spaceProgram)}\n【実寸で作った一組】${JSON.stringify(response.units)}\n【展開できない理由】${result.issues.join('\n')}\n領域のid・usage・min_assemblies・用途は保持し、床内で重ねず、一組の寸法と隙間から最低組数が入る中心・幅・奥行を修正する。家具を縮小/個数削減せず領域配分を実寸で直す。`,context),stage,request);
        const issues=inspectCompositionProgram(revised,stage,request);
        if(revised.regions?.length!==spaceProgram.regions.length||spaceProgram.regions.some(r=>!revised.regions?.some(n=>n.id===r.id&&n.usage===r.usage&&n.min_assemblies===r.min_assemblies)))issues.push('領域のid・用途種別・最初の最低組数を保持してください。');
        if(!issues.length){
          spaceProgram=revised;
          const reboundPlan=bindCompositionProgram(revised,response),rebound=compileCompositionUnits(stage,reboundPlan,{request,fitFurniture:!strictPosition});
          if(!rebound.issues.length&&!missing.length){activeUnits={stage:rebound.draft,plan:reboundPlan};return {...rebound.draft,compositionUnitChanges:rebound.changes};}
          plan=reboundPlan;result=rebound;
          feedback='\n使用領域は修正済みです。既に収まる正しい一組の部材と座標は保持し、現在の問題箇所だけを直してください。';
        }
        else feedback=`\n領域修正は不正で採用していません:${issues.join('\n')}`;
      }
      feedback+=anchorBase?`\n必須の構造修正:${missing.join(', ')}。anchor_updatesだけで実形状を返してください。`:`\n【直前に返した単位案】${JSON.stringify(plan)}\n前の単位設計の問題:${result.issues.slice(0,8).join('\n')}。この直前案の問題箇所を直す。support_member/facing_memberは同じunitのmembers内だけで参照し、別のunitの机を参照しない。机上物は対象の机が属するunitのmembersへ入れる。元の条件・正しい単位・モデル実寸を守って、全てのunitsを出力してください。`;
      if(attempt===1)throw generationValidationError(`場所ごとの構成を展開できませんでした。${result.issues.slice(0,8).join('\n')}`);
    }
  };
  return {
    requestBrief: async prompt => {
      pendingStage = undefined;
      activeUnits = undefined;
      spaceProgram = undefined;
      const designPrompt = `${prompt}\n\n次の配置仕様も同時に満たしてください。\n${generationDesignInstructions(basePrompt)}\n\n出力はbriefとstageのJSON。先にbriefで元の指示を整理し、その条件を満たすstageを設計してください。stageにはobjectsとdesign_rationaleを含めます。条件を勝手に弱めないでください。`;
      let result;
      try {
        result = await requestDesign(designPrompt);
      } catch (error) {
        if (!['AI_OUTPUT_LIMIT', 'AI_RESPONSE_INCOMPLETE', 'AI_RESPONSE_FORMAT'].includes(error?.code)) throw error;
        onStatus('設計JSONが完結しなかったため、説明を短くして一度だけ作り直しています。');
        result = await requestDesign(`${designPrompt}\n前回は完全なJSONを読み取れませんでした。必須の配置とフィールドを維持し、説明は短くして、briefとstageを含むJSONを最初から最後まで返してください。`);
      }
      pendingStage = result?.stage;
      return result?.brief;
    },
    requestDraft: async (prompt, context) => {
      if (pendingStage !== undefined) {
        const stage = pendingStage;
        pendingStage = undefined;
        const requested = mode === 'free' && compositionDevelopmentRequested(request);
        // A request that names a place by its use (a workshop, a market) and gets a handful of objects back has not been given that place yet.
        const underbuilt = mode === 'free' && !requested && !localRepairDisabled() ? underbuiltForUse(stage, request) : null;
        if (requested || mode === 'free' && sparseInitialDesign(stage, request) || underbuilt) {
          onStatus(requested ? '用途と実寸に合わせて、初期案の構成を具体化しています。' : underbuilt ? `「${underbuilt.uses.join('・')}」に対して物体が${underbuilt.count}個と少ないため、主役・周辺・歩く場所・余白を計画して初期案を具体化しています。` : '床の広さに対して物体が少ないため、用途と実寸に合わせて初期案の構成を具体化しています。');
          if(requestCompositionPlan&&canPlanCompositionUnits(stage,{hasImage})){
            // A lamp written as a light, a bicycle as a vehicle: the unit step cannot place those, so the role is corrected first.
            const named=recoverMislabelledNativeRole(stage),units=await requestUnits(named.draft,context);
            return named.changes.length?{...units,compositionUnitChanges:[...named.changes.map(change=>({kind:'nativeRoleRecovered',...change})),...(units.compositionUnitChanges||[])]}:units;
          }
          return requestRepair(compositionDevelopmentPrompt(prompt, stage), { ...context, development: true });
        }
        return stage;
      }
      if(activeUnits&&hasLooseObjectIssue(activeUnits.stage,context?.repairIssues)){
        // The units are already expanded into the objects this repair re-issues, so later rounds repair objects as well.
        activeUnits=undefined;
        return requestRepair(prompt,context);
      }
      if(activeUnits)return requestUnits(activeUnits.stage,context,activeUnits.plan);
      return requestRepair(prompt, context);
    },
  };
}
