# 生成評価

AIが返した設計(応答)を保存し、現在のコードで組み立て直して、通過率・起伏・呼び出し回数などを表にします。
保存済みの応答の再生では、Geminiを呼びません。

```
node tools/eval_generation.mjs                                  # 基準(gemini-2.5-flash)を再生。eval/cases.json
node tools/eval_generation.mjs --cases eval/cases.core.json --model gemini-3.5-flash-lite --runs 2
node tools/eval_generation.mjs --cases eval/cases.heldout.json --model gemini-3.5-flash-lite --runs 2
node tools/eval_generation.mjs --refresh-all --max-calls 2      # 全件をGeminiで生成し直す(無料枠を使う)
```

- `cases.json` 基準の10指示 / `cases.core.json` 代表5指示 / `cases.heldout.json` 修復づくりに使っていない5指示
- 応答は `responses/`(モデルごとに `responses/<model>/`)、仕上がったステージは `projects/`(エディタの「開く」で読める)
- 表は `report*.md`。`*.core.*` は修復前後の比較用に残した記録
- `--review` はアプリと同じレビュー(生成後のAI照合)も行う。`--review-live` で、保存がないレビューだけをGeminiに送って保存する(設計は保存済みのまま、1件最大2回)。レビューなしの通過率は、実際のアプリより高めに出る
- 日次上限(エラー詳細に `PerDay`)を確認した時点で、その実行の生成を止める。429だけでは日次と判断しない
- 1件あたりの呼び出しは既定で最大2回(設計1回+読み取りのやり直し1回)。修復の呼び出しは `--repair-live` を付けたときだけ

## 注意

- 同じ標本で修復を作ると、その標本の通過率は高く出る。修復後の力は、`cases.heldout.json` のような別の指示で測る
- 通過率は見た目の質を表さない。`projects/` をエディタで開いて確認する
- モデル一覧に出るモデルでも、404で呼べないものがある(例: gemini-2.5-flash-lite)。候補は実測したものだけにする

## 完成の記録(構造・忠実度・見た目)

- 表は3つを分けて記録する: 構造・歩行(ランク・歩行検査) / 忠実度(必須条件・設計目標・参考画像の特徴。`--review` が必要) / 見た目(目視)。
- 完成は3つとも確認済みのときだけ。S・SSでも、必須条件・設計目標・画像の特徴が欠けていれば完成ではない。レビューがない結果の忠実度は「未確認」で、完成に数えない。
- 見た目の自動指標(単調な地形の疑い)は補助。目視した結果は `eval/visual-checks.json` に `{ "<id>": { "ok": true, "note": "..." } }` で残す。書かれていない結果は「目視未確認」で、完成と記録しない。
- 階段の確認は `node tools/check_stairs.mjs eval/responses/<model>/<id> [repair]`(保存済み応答、API呼び出しなし)。階段を実際に上り下りし、足元・上端の高さの差、道の遮断を出す。

## 参考画像の特徴(川・橋・階段・崖や岩の塔・段丘)

- 画像から読み取った特徴は、設計目標として記録し(`src/core/imageFeatures.js`)、できあがった地形に実際に含まれているかを、AIのレビューとは別に検査する。利用者の文章で除外・置き換えた特徴(「橋は不要」など)は求めない。
- 設計データで表せない特徴(滝・砂浜など)は黙って省かず `unsupported`(未達)に理由つきで記録し、達成とは数えない。
- 設計データには、川(`rivers`)・段丘(`terraces`)・岩の群れ(`formations`)がある(`src/core/designFeatures.js`)。作れない指定は理由つきで報告され、黙って捨てられない。
