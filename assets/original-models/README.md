# 独自モデル（神社・実験室・店・街・港・野営・室内）

形状はこのフォルダのコードが作る。外部素材・外部画像は使っていない（出自 `project-original`）。33点の一覧と検証は `docs/original-models-2026-11-03.md`。

- `lib.mjs`: 箱・円柱・球・回転体・押し出し・反り屋根・階段の部品関数と、原点（底面中央）を揃えて出力用にまとめる処理。部品を勝手に拡縮・移動しない。正面は +Z。
- `shrine.mjs` / `scenes.mjs` / `town.mjs`: モデルごとの形状と、名前・別名・タグ・説明（AIの候補選択に使う）。説明に寸法は書かない（登録時に実測値を足す）。「置く」「ラック」「カウンター」など一般語を別名・説明へ入れない（無関係な依頼へ候補が出る、他の物の名前を誤判定する）。
- 作り直し: `node tools/build_original_models.mjs`（`output/original-models/` に GLB と manifest。モデル名を引数にすると1点だけ確認用に出力）。見た目の確認は開発サーバー（`npm run dev`）で `/tools/model-viewer.html?ids=torii_gate,stone_lantern&yaw=0.5`（`dir=public/vehicle&ids=1,2` で既存GLBも見られる）。
- 登録: `node tools/register_original_models.mjs`。新しいモデルは末尾の番号（prop / vehicle）へ追加され、既存モデルの番号・寸法は変わらない。登録済みのバイトが変わると止まる（意図した見直しだけ `--revise`。旧ハッシュは `src/data/model_author_registry.json` の `previousHashes`）。
- モデル定義に `approach: true` を付けると、登録で `src/data/model_orientation.json` へ書かれ、新しいAI生成で「利用者が来る側が正面」のモデルとして、AIが向きを決めていないとき最寄りの道へ正面を向ける（`src/core/approachFacing.js`）。正面を道へ向ける意味があるモデル（建物・賽銭箱・カウンター・自動販売機・ポスト）だけに付ける。椅子や左右対の像、鳥居のように向きに意味が別にあるものには付けない。
- 重なり確認の形状（`src/data/native_overlap_geometry.json`）は `node tools/build_native_overlap_geometry.mjs` で作り直す。
- 検証: `node --test tests/originalModels.test.mjs`。

モデルを追加するときは、形を作る → ビューアで見る → 登録 → テスト → エディタで読み込んで確認、の順にする。AIが選んで置けるかは実際の依頼で確かめる（`tools/check_requested_town.mjs --live --run=<名前> --case=<json>`）。
