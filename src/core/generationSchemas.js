import { SchemaType } from '@google/generative-ai';
import ASSETS from '../assets.json' with { type: 'json' };
import { TERRAIN_DESIGN_SCHEMA } from './terrainDesign.js';
import { GENERATED_SURFACES } from './generatedSurface.js';
import { GROUND_FIT_SCHEMA } from './generatedGroundFit.js';
import { ATMOSPHERE_SCHEMA } from './stageAtmosphere.js';
import { CONNECTIONS_SCHEMA } from './connectionSchema.js';
const { MODE_CONFIG, SEMANTIC_PREFABS } = ASSETS;

const schemaCache = new Map();



export const getModeSchemas = (mode) => {

  if (schemaCache.has(mode)) return schemaCache.get(mode);



  const modeSpec = MODE_CONFIG[mode];

  const allowedRoles = modeSpec ? modeSpec.roles : Object.keys(SEMANTIC_PREFABS);



  const baseObjectProps = {

    id: { type: SchemaType.STRING }, name: { type: SchemaType.STRING },

    type: { type: SchemaType.STRING, enum: ["box", "cylinder", "sphere", "cone", "extrusion", "spline"], description: 'prop+surfaceはbox/cylinder/sphere/cone/extrusionを実形状で作る。extrusionはprofileのXY輪郭をZに厚くする。sizeは各軸の実寸' },

    role: { type: SchemaType.STRING, enum: allowedRoles },

    color: { type: SchemaType.STRING, description: "HEXカラー。モデルの元の色を保つ場合は省略" },
    color2: { type: SchemaType.STRING, description: '副色のHEXカラー。buildingでは屋根、landformでは崖側面の色' },
    color3: { type: SchemaType.STRING, description: '第3色のHEXカラー。buildingでは基壇・縁取り' },
    terrainProfile: { type: SchemaType.OBJECT, description: 'landformの輪郭と起伏の設定。未指定なら箱状', properties: {
      seed: { type: SchemaType.INTEGER }, relief: { type: SchemaType.NUMBER }, edgeRoughness: { type: SchemaType.NUMBER },
      outerInset: { type: SchemaType.NUMBER, description: '外縁の絞り込み0〜0.24。未指定は従来の輪郭' },
      shoreline: { type: SchemaType.OBJECT, properties: { side: { type: SchemaType.INTEGER }, sections: { type: SchemaType.ARRAY, items: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } } } }, required: ['side', 'sections'] },
    }, required: ['seed', 'relief', 'edgeRoughness'] },
    riverProfile: { type: SchemaType.OBJECT, description: 'waterの曲がる流路。既存の流路編集では保持する', properties: {
      widthRatio: { type: SchemaType.NUMBER }, sections: { type: SchemaType.ARRAY, items: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } } },
    }, required: ['widthRatio', 'sections'] },
    variant: { type: SchemaType.INTEGER, description: '今回の一覧にあるroleごとの実モデル番号。propは1=旧本棚、2=本、3以降に家具・設備・屋外小物・SF設備等。建物・木・植物・岩にも追加モデルあり。GLBを選ぶ場合surfaceを省略。nameだけでは形は変わらない' },
    surfaceY: { type: SchemaType.NUMBER, description: '新規生成の水平床、またはsurface付きの直立部材の上端標高。中心Yではない。傾けた部材はposで中心を指定' },
    facingTargetId: { type: SchemaType.STRING, description: '一覧で正面が登録された実モデル（propの4/5/6/7/26/29）を、対象の家具IDへ向ける。新規生成で対象の最終位置からyawを計算。未登録モデル・自作部材には使わずrotで指定' },
    supportId: { type: SchemaType.STRING, description: '支持する床、または一覧の机・テーブル・収納のID。机上のモデルは机IDを指定し、実際の天板から中心Yを計算する。高所の部材からの組み立てはattachmentを使う' },
    attachment: { type: SchemaType.OBJECT, description: '新規生成propを対象部材の接続点へ接合。supportId/surfaceYと併用しない。循環禁止。両点は各部材のsizeで割ったローカル座標、各軸-0.5〜0.5', properties: {
      targetId: { type: SchemaType.STRING }, anchor: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } }, targetAnchor: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } },
    }, required: ['targetId', 'anchor', 'targetAnchor'] },
    profile: { type: SchemaType.OBJECT, nullable: true, description: 'extrusionなら必ず具体的なoutlineとholesを出力。それ以外のtypeはnull。XY断面の外周は3〜32点、XY各軸の最小-0.5/最大0.5。穴は内側へ離し、底に開く戸口は外周を切り欠く。閉じ点の重複・交差禁止', properties: {
      outline: { type: SchemaType.ARRAY, items: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } } },
      holes: { type: SchemaType.ARRAY, description: '完全に囲まれた穴の輪郭。最大6穴、各3〜32点。不要なら空配列', items: { type: SchemaType.ARRAY, items: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } } } },
    }, required: ['outline', 'holes'] },
    stairFrom: { type: SchemaType.STRING, description: '新規生成の階段下端の床ID' },
    stairTo: { type: SchemaType.STRING, description: '新規生成の階段上端の床ID。階段のX/Z側の辺へ接続' },

    material: { type: SchemaType.INTEGER, description: 'モデルの元の材質を使う場合は0。壁・屋根はcolorとcolor2で指定' },
    surface: { type: SchemaType.STRING, enum: GENERATED_SURFACES, description: '箱形の床・壁・階段の材質。propではbox/cylinder/sphere/cone/extrusionの形を指定寸法で作り、既存GLBを使わない。建物や植物のGLBには指定しない' },

    pos: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } },

    size: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } },

    rot: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } },

    points: { type: SchemaType.ARRAY, items: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } } }

  };



  const rationaleSchema = {

    type: SchemaType.OBJECT,

    properties: {

      ground_size: {

        type: SchemaType.ARRAY,

        items: { type: SchemaType.NUMBER },

        description: "このステージの地面サイズ[幅, 奥行]。以降の座標計算の基準値として必ず先に決定すること。"

      },

      spatial_plan: {

        type: SchemaType.STRING,

        description: '今回の用途ごとのまとまり、主役と補助要素の関係、実モデルの幅・奥行と回転を含む配置範囲、歩く余白を座標で説明する。地面サイズが未指定なら必要な範囲から決める。既定の対角配置・円周配置・同間隔の反復へ固定しない。指定された個数と疎密を優先する。'

      },

      overall_intent: { type: SchemaType.STRING },

      composition_groups: { type: SchemaType.ARRAY, description: '今回実際に設計した用途や景観のまとまり。labelとpurposeに狙い、object_idsに今回配置する実物IDを記録。個数・位置・種類は要求から決め、既定の街や3エリアへ固定しない。単純な一体物なら1項目、該当なしなら空配列。説明だけでまとまりを達成したことにはしない。', items: { type: SchemaType.OBJECT, properties: {
        label: { type: SchemaType.STRING }, purpose: { type: SchemaType.STRING }, object_ids: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
        spacing_layer: {type:SchemaType.STRING,enum:['none','understory','furnishings'],description:'連続した低い植栽帯はunderstory、まとまった家具や設備はfurnishings。単体や余白を空ける展示・別々の島や作業場所をまとめただけならnone。樹冠・床・壁で連続したことにしない'},
        max_gap: {type:SchemaType.NUMBER,description:'上の層の実物をつなぐ最大の縁間距離m。実物の幅・用途と要求からAIが先に設計する値。修正で増やして合格にしない。noneなら0。全テーマ共通の値にしない'},
        target_span: {type:SchemaType.ARRAY,items:{type:SchemaType.NUMBER},description:'連続した植栽帯や家具群に必要な実物の広がり[地面ローカルX幅m,Z奥行m]。spacing_layerの実物だけで満たす最小範囲。用途と実寸から先に計画し、床・樹冠や離れた2株で代用しない。広がりの設計が不要・単体展示・noneなら[0,0]。ユーザーが指定した数値とは区別する'},
      }, required: ['label', 'purpose', 'object_ids','spacing_layer','max_gap','target_span'] } },

      key_decisions: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: { object_id: { type: SchemaType.STRING }, reason: { type: SchemaType.STRING } }, required: ["object_id", "reason"] } },

      tradeoffs: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } }

    },

    required: ["ground_size", "spatial_plan", "overall_intent", "key_decisions", "tradeoffs", "composition_groups"]

  };



  const fullObjectsSchema = {

    type: SchemaType.OBJECT,

    properties: { ground_fit:GROUND_FIT_SCHEMA, atmosphere:ATMOSPHERE_SCHEMA, terrainDesign: TERRAIN_DESIGN_SCHEMA, connections: CONNECTIONS_SCHEMA, design_rationale: rationaleSchema, objects: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: {
      repeat_mode: {type:SchemaType.STRING,enum:['single','grid','manual'],description:'最初に反復方法を決める。singleは単体（placements=[]/placement_grid=null）、gridは実寸から計算した小さな帯や列（placement_grid必須、placements=[]）、manualは不規則な追加位置（placements必須、placement_grid=null）。床や基本形状はsingle。用途の異なる別の場所を一つの配列にしない'}, ...baseObjectProps,
      placement_grid: {type:SchemaType.OBJECT,nullable:true,description:'規則のある小さな植栽の帯・席や設備の列を、AIが実寸から設計する場合だけ使う。元のposが最初の1個で、rows×columns個（合計2〜65個）を展開。placementsは空にする。元の向きはrot、並びの向きはyaw。不要なら省略/null。全景を同じ配列で埋めない',properties:{rows:{type:SchemaType.INTEGER},columns:{type:SchemaType.INTEGER},step_width:{type:SchemaType.NUMBER,description:'隣り合う列の中心間隔m。モデルの幅+必要な隙間から設計。columns>1なら必ず0より大きい。yaw=0で列はワールドの+X方向'},step_depth:{type:SchemaType.NUMBER,description:'隣り合う行の中心間隔m。モデルの奥行+必要な隙間から設計。rows>1なら必ず0より大きい。yaw=0で行はワールドの+Z方向'},yaw:{type:SchemaType.NUMBER,description:'並びのY回転ラジアン。地面の向きとは独立'},row_offset:{type:SchemaType.NUMBER,description:'奇数行を並びのX方向へずらす距離m。千鳥状なら用途から設計、不要なら0'}},required:['rows','columns','step_width','step_depth','yaw','row_offset']},
      placements: { type: SchemaType.ARRAY, description: '実GLBを同じ用途で複数配置する場合の追加位置。元のobjectsの1個に加えて、この配列の個数だけ増える。各項目のpos/rotは絶対座標とラジアン。生成IDは元ID__copy1等。個数と全位置は今回の指示・実寸・動線から設計し、追加配置は基本形状や床へ使わない。単体や床は空配列。', items: { type: SchemaType.OBJECT, properties: {
        pos: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } }, rot: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } },
      }, required: ['pos', 'rot'] } },
    }, required: ["repeat_mode", "id", "name", "type", "role", "pos", "size", "rot", "variant", "material", "profile", "placements", "placement_grid"] } } },

    required: ["design_rationale", "objects", "terrainDesign", "ground_fit", "atmosphere"]

  };



  const diffSchema = {

    type: SchemaType.OBJECT,

    properties: {

      design_rationale: rationaleSchema,

      add: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: baseObjectProps, required: ["id", "name", "type", "role", "pos", "size", "rot", "profile"] } },

      update: { type: SchemaType.ARRAY, items: { type: SchemaType.OBJECT, properties: { ...baseObjectProps }, required: ["id"] } },

      remove: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } }

    },

    required: ["design_rationale"]

  };



  const schemas = { fullObjectsSchema, diffSchema };

  schemaCache.set(mode, schemas);

  return schemas;

};
