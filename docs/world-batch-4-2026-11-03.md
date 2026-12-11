# 世界セット 第4バッチ（城・高層ビル・植物・崖・乗り物・観覧車など）2026-11-03

`docs/world-batch-2-2026-11-03.md` の6章「次の一覧案」から量産した。形状コードは新しいファイル `assets/original-models/world4.mjs`、パックは `world-set-4`。`world2.mjs`・`world3.mjs` は触っていない。すべて自作（`project-original`）で、外部素材・外部画像は使っていない。

## 1. 結果

実GLBは264点から**316点**になった（52点追加）。propは増やしていない（104点のまま）。

| 役 | 追加前 | 追加後 | 今回の追加 | 標準目標 |
|---|---|---|---|---|
| building | 20 | 32 | 12 | 60 |
| tree | 29 | 37 | 8 | 50 |
| plant | 30 | 38 | 8 | 70 |
| cliff | 1 | 4 | 3 | 12 |
| rock | 14 | 18 | 4 | 30 |
| vehicle | 15 | 21 | 6 | 30 |
| cover | 13 | 15 | 2 | 25 |
| barrier | 6 | 8 | 2 | 15 |
| tower | 5 | 6 | 1 | 12 |
| landmark | 8 | 14 | 6 | 20 |

手順は指示どおり、全件ビルド → 検証 → 4方向の画像確認 → 登録 → テストの順。

## 2. 追加したモデル

寸法は幅×高さ×奥行（m）、三角形とKBはビルドした実ファイルの値。画像は左上が正面(+Z)、右上が右(+X)、左下が背面、右下が斜め上で、1枚に1〜3点が入る。

| 番号 | id | 名称 | 寸法(m) | 三角形 | KB | 4方向の画像 |
|---|---|---|---|---|---|---|
| building/21 | castle_keep | 石垣の上の城郭の天守 | 17.2×25.2×17.2 | 2,452 | 178 | docs/world-batch-4/buildings_a.jpg |
| building/22 | glass_tower | ガラス張りの高層ビル | 17.2×43.41×17.1 | 848 | 65 | docs/world-batch-4/buildings_a.jpg |
| building/23 | station_building | 煉瓦造りの駅舎 | 18.4×11.5×12.4 | 2,484 | 181 | docs/world-batch-4/buildings_b.jpg |
| building/24 | library_building | 円柱の並ぶ図書館 | 16.6×16.5×14.4 | 3,236 | 233 | docs/world-batch-4/buildings_b.jpg |
| building/25 | art_museum | 現代的な美術館 | 22×12×14.6 | 516 | 42 | docs/world-batch-4/buildings_c.jpg |
| building/26 | victorian_mansion | 塔のある洋館 | 11.95×12.1×12.5 | 1,732 | 128 | docs/world-batch-4/buildings_c.jpg |
| building/27 | apartment_block | 五階建ての集合住宅 | 18.4×19.7×10.2 | 2,588 | 189 | docs/world-batch-4/buildings_d.jpg |
| building/28 | timber_tavern | 木骨組みの酒場 | 10.8×10.25×10.95 | 1,060 | 83 | docs/world-batch-4/buildings_d.jpg |
| building/29 | brick_warehouse | 赤煉瓦の倉庫 | 10.4×10.35×21.9 | 4,340 | 311 | docs/world-batch-4/buildings_e.jpg |
| building/30 | concrete_warehouse | コンクリートの物流倉庫 | 24.7×9.5×14.5 | 952 | 74 | docs/world-batch-4/buildings_e.jpg |
| building/31 | hospital_building | 四階建ての総合病院 | 22.7×16.9×15.7 | 1,448 | 109 | docs/world-batch-4/buildings_f.jpg |
| building/32 | nagaya_row | 和風の商店長屋 | 19.9×10.05×9.48 | 1,524 | 115 | docs/world-batch-4/buildings_f.jpg |
| tree/30 | cherry_sapling | 花をつけた桜の若木 | 3.16×4.85×2.78 | 2,042 | 150 | docs/world-batch-4/trees_a.jpg |
| tree/31 | japanese_maple | 紅葉したモミジ | 5.65×3.91×5.51 | 2,102 | 153 | docs/world-batch-4/trees_a.jpg |
| tree/32 | lombardy_poplar | 細く高いポプラ | 2.38×11.95×2.43 | 874 | 65 | docs/world-batch-4/trees_b.jpg |
| tree/33 | japanese_cedar | 真っすぐな杉の木 | 4.3×13.31×4.3 | 632 | 48 | docs/world-batch-4/trees_b.jpg |
| tree/34 | hollow_dead_oak | 洞のある太い枯れ木 | 5.18×7.04×4.06 | 1,272 | 94 | docs/world-batch-4/trees_c.jpg |
| tree/35 | snowy_fir | 雪の積もったモミ | 4.82×9.21×4.65 | 1,392 | 102 | docs/world-batch-4/trees_b.jpg |
| tree/36 | coconut_palm | 実のなる背の高いココヤシ | 8.86×9.76×8.42 | 2,688 | 195 | docs/world-batch-4/trees_c.jpg |
| tree/37 | windmill_palm | 扇状の葉の棕櫚 | 4.64×6.63×4.57 | 1,372 | 101 | docs/world-batch-4/trees_d.jpg |
| plant/31 | rice_plants | 稲の株が並ぶ田んぼの一角 | 2.66×1.18×2.76 | 1,224 | 90 | docs/world-batch-4/plants_a.jpg |
| plant/32 | wheat_sheaf | 立てた麦の束 | 1.95×1.4×2 | 1,340 | 98 | docs/world-batch-4/plants_a.jpg |
| plant/33 | cosmos_patch | コスモスの群れ | 1.36×1.21×1.84 | 2,220 | 161 | docs/world-batch-4/plants_a.jpg |
| plant/34 | sunflower_cluster | 背の高いひまわり | 1.92×2.69×1.85 | 1,184 | 88 | docs/world-batch-4/plants_b.jpg |
| plant/35 | wisteria_pergola | 紫の花房が垂れる藤棚 | 5.79×3.51×3.86 | 3,112 | 224 | docs/world-batch-4/plants_c.jpg |
| plant/36 | lotus_patch | 蓮の咲く池の一角 | 3.56×1.58×3.68 | 1,942 | 143 | docs/world-batch-4/plants_c.jpg |
| plant/37 | reed_clump | 水辺の葦の群生 | 1.84×2.85×1.96 | 984 | 73 | docs/world-batch-4/plants_b.jpg |
| plant/38 | tree_fern | 放射状に葉を広げる木性シダ | 5.67×2.75×5.7 | 2,268 | 163 | docs/world-batch-4/trees_d.jpg |
| cliff/2 | cliff_face_panel | 地層の見える崖面 | 13.63×7.58×5.67 | 2,216 | 162 | docs/world-batch-4/cliffs_a.jpg |
| cliff/3 | craggy_rock_mountain | 尖った岩山 | 12.89×12.48×11.43 | 2,540 | 184 | docs/world-batch-4/cliffs_b.jpg |
| cliff/4 | natural_rock_arch | 岩のアーチ | 12.5×9.46×5.29 | 2,440 | 176 | docs/world-batch-4/cliffs_a.jpg |
| rock/15 | megalith_boulder | 角ばった巨石 | 10.83×5.32×8.45 | 842 | 64 | docs/world-batch-4/rocks_a.jpg |
| rock/16 | rock_ledge | 張り出した岩棚 | 10.51×7.57×8.3 | 1,174 | 88 | docs/world-batch-4/rocks_a.jpg |
| rock/17 | quartz_cluster | 石英の結晶群 | 3.4×3.14×2.46 | 1,216 | 91 | docs/world-batch-4/rocks_b.jpg |
| rock/18 | gravestone_row | 墓石の列 | 6.8×1.6×2.33 | 1,074 | 81 | docs/world-batch-4/rocks_b.jpg |
| vehicle/16 | rowboat | 木の小舟 | 1.38×0.9×4.31 | 704 | 55 | docs/world-batch-4/veh_a.jpg |
| vehicle/17 | cargo_ship | 甲板にコンテナを積んだ貨物船 | 3.8×9×21 | 884 | 73 | docs/world-batch-4/veh_a.jpg |
| vehicle/18 | tram | 緑と白の路面電車 | 2.56×4.83×13.02 | 1,348 | 104 | docs/world-batch-4/veh_b.jpg |
| vehicle/19 | double_decker_bus | 赤い二階建てバス | 3.04×4.57×9.86 | 1,192 | 92 | docs/world-batch-4/veh_b.jpg |
| vehicle/20 | farm_tractor | 緑のトラクター | 2.94×3.94×4.77 | 1,264 | 95 | docs/world-batch-4/veh_c.jpg |
| vehicle/21 | rescue_helicopter | 赤白の救助ヘリコプター | 8.37×4.01×10.29 | 2,636 | 191 | docs/world-batch-4/veh_c.jpg |
| cover/14 | sandbag_emplacement | 半円形の土のう陣地 | 4.72×0.94×4.4 | 1,148 | 85 | docs/world-batch-4/cover_a.jpg |
| cover/15 | stacked_containers | 積み重ねた輸送コンテナ | 6.13×5.21×6.43 | 1,620 | 121 | docs/world-batch-4/cover_a.jpg |
| barrier/7 | fence_corner | 木の柵の角 | 3.52×1.44×3.52 | 300 | 24 | docs/world-batch-4/bar_a.jpg |
| barrier/8 | farm_gate | 木の両開き門 | 5.3×2.1×0.5 | 400 | 33 | docs/world-batch-4/bar_a.jpg |
| tower/6 | scaffold_tower | 鋼管の足場の櫓 | 2.88×8.3×2.97 | 1,156 | 85 | docs/world-batch-4/bar_a.jpg |
| landmark/9 | castle_gate | 二つの丸塔に挟まれた城門 | 19.1×15.1×6.15 | 2,012 | 149 | docs/world-batch-4/lm_a.jpg |
| landmark/10 | striped_lighthouse | 赤白縞の灯台と番人の家 | 14.47×20.27×8.82 | 2,162 | 161 | docs/world-batch-4/lm_b.jpg |
| landmark/11 | post_windmill | 木造の支柱式風車 | 8.57×10.89×10.25 | 1,068 | 80 | docs/world-batch-4/lm_b.jpg |
| landmark/12 | temple_sanmon | 朱塗りの二重の山門 | 14.9×13.75×10.15 | 2,328 | 171 | docs/world-batch-4/lm_c.jpg |
| landmark/13 | radio_tower | 赤白に塗り分けた電波塔 | 9.6×41.97×9.6 | 1,616 | 119 | docs/world-batch-4/lm_d.jpg |
| landmark/14 | ferris_wheel | 十二の箱を吊るした観覧車 | 17.45×18.44×8.5 | 2,508 | 184 | docs/world-batch-4/lm_d.jpg |

エディタでの表示（52点を格子に並べた見本）: `docs/world-batch-4/editor-showcase.png`。

## 3. 仕様の確認

- **検証ツール** `node tools/validate_original_models.mjs`（既定で最新の `world-set-4` 全52点）: 原点が底面中央、ポリゴン数が役ごとの予算内、ファイルが軽い、パーツがすべて閉じている（開いた辺なし）、体積が正、テクスチャ・アニメーション・拡張機能なし、名前と別名が既存と重複しない。**52点とも問題なし**。図書館のドームの頂点に面積ゼロの三角形が40個あるが、描画にも衝突にも影響しない。
- **寸法の上限**（登録テストに反映済み）: 建物・ランドマーク・塔は45m未満、乗り物は25m未満、その他は14m未満。今回の最大は、建物では高層ビルの43.4m、ランドマークでは電波塔の42.0m、乗り物では貨物船の21.0m、その他の役では崖面の13.6m。
- **向きの記録**: 説明に「正面（前方）は+Z」と書いた30点だけ向きが入った（建物12点は `approach` 付き）。左右対称の電波塔と、小さな植物・樹木は書いていない。
- **依頼文からの候補**: 19の依頼（天守と長屋、高層ビルと図書館と美術館、駅舎と洋館、倉庫と病院と酒場、桜の若木とモミジ、ポプラ・杉・雪のモミ、ココヤシと棕櫚、枯れ木、稲・麦束・ひまわり・コスモス、藤棚・蓮・葦・木性シダ、崖面と岩山とアーチ、巨石・岩棚・結晶・墓石、小舟・貨物船・ヘリ、路面電車・二階建てバス・トラクター、土のう陣地とコンテナ、柵の角と門、足場の櫓、城門・山門・灯台・風車、観覧車と電波塔）で、期待するモデルが役ごとの候補に出ることを `tests/originalModels.test.mjs` のテストにした（計8件）。

### ビルドと画像確認で見つけて直した点

1. 路面電車の屋根板の向きが90度違い、屋根が車体の外へ11.8m突き出していた（寸法の測定で発覚）。長さの向きを直した。
2. 小舟の別名「小舟」「ボート」が、既存の木製カヌーと同じで名前の重複になった。別名を変えた。
3. 崖面は最初、同じ大きさの箱が市松に並んで煉瓦の壁に見えた。層ごとに割り幅を変え、岩の塊を前に埋め込んで岩肌にした。
4. 岩山が14.3m幅で上限を超え、岩のアーチが3,540三角形で予算（3,000）を超えた。岩の配置を寄せ、アーチの輪の分割を減らした。
5. 巨石と岩棚は12m超の幅になっていたので、周りの岩を寄せた。水晶の結晶群は台の岩が大きく結晶が小さすぎたので、台を縮めて結晶を長くした。
6. ヘリコプターの風防が機体の白い球とぎざぎざに交差していた。球の分割を増やして交差を細くし、半透明をやめた（半透明だと機体の白が透けた）。側面の赤い帯の箱が機体から飛び出していたので外した。
7. 棕櫚の扇が平らな円盤に見えたので、葉柄を短く、扇を立てた。ココヤシの葉は小さすぎたので大きくした。
8. 長屋の屋根に白い板が突き出していたので外した。図書館の背面に窓が無かったので足した。

## 4. 一覧案のうち作らなかった物と理由

- **slope（土手・石の階段状の斜面）と platform（桟橋の部品）**: これらの役は、置くときに要求された寸法へモデルを引き伸ばす仕組み（`modelCatalog.js` の `usesNativeSizing` が偽）で、固定形状（階段・杭）が歪む。坂は歩行検証の対象外でもある。役の側の扱い（伸縮させない寸法の持ち方）を決めてから作る。桟橋は小道具の `prop/93` が既にある。
- **足場の櫓**: platform ではなく tower の役で作った（`tower/6`）。
- **観葉植物・盆栽**: 室内用の小物なので propに近く、plant の役としては今回見送った。
- **苔の石**: `rock/8`（苔むした丸い岩）と重なるため作らない。
- **土のう壁（別の形）**: 半円の陣地として作った。`cover/9` の直線の低い壁とは形が違う。

## 5. 確認できたこと・できていないこと

- **テスト**: 全体試験（`node --test` で全テストファイル）を最後まで通し、**1396件成功・失敗0**（約19分、記録は `tmp/model-tests-world4b.log`）。最初の全体試験はアプリの終了で途中で打ち切られたため、やり直した結果。独自モデルの登録テスト `tests/originalModels.test.mjs` は8件（今回2件追加）。
- **エディタの画面**: 全52点を格子状に並べた見本プロジェクト（`output/original-models/showcase4.project.json`）をヘッドレスのエディタで読み込み、描画できた（`docs/world-batch-4/editor-showcase.png`）。コンソールのエラーは0で、警告は2件（Electronのセキュリティ通知と、モデルに関係しない描画シェーダーの警告）。カメラを引いた全体像で、天守・高層ビル・駅舎・倉庫・病院・図書館・電波塔・観覧車・ヘリなどが見えた。個々のモデルを近くから見る確認と歩行は未実施。
- **実AIでの生成**: 今回は行っていない（モデルが依頼から選ばれて置かれるかは、上の候補テストまで）。
- **歩行・衝突**: 外接箱の近似。城門や山門の通路、岩のアーチの開口、観覧車の輪の内側、建物の庇の下には入れない。
- **重なり確認**: `native_overlap_geometry.json` には今回の52点を含めていない（propと街・港の乗り物だけ）。
- **敷地の大きさ**: 大きな建物は広い。倉庫と事務所の組み合わせが24.7m、総合病院が22.7m、城郭の天守が17.2m四方。狭い地面に置くと「建物の底面全体を支持できません」で止まることがある（教会の例）。
- **cliff の選び方**: 崖を作る既存の生成処理は `cliff/1` を直接指定している箇所が多く、新しい `cliff/2〜4` は、AIが名前（崖面・岩山・岩のアーチ）で選んだときに使われる。
- **自然な場面の仕上げ**: 木・植物・岩・ランドマーク・崖は、自然な場面で材質の粗さが一律に上がり、発光が消える（`natureModelFinish.js`）。灯台の灯りや電波塔の赤い灯は、その場面では光らない。

## 6. 次の一覧案（承認用）

役ごとに、在庫表（`docs/model-inventory.md`）に無い物だけ。

- building: 工場、発電所、ホテル、劇場、消防署、警察署、郵便局、駅の高架、教会（木造の小さな礼拝堂）、モスクや寺院の本堂、SFのドーム、ファンタジーの塔の家、屋台の並ぶ市場の建物。
- tree: 白い花の梅、赤松、イチョウの若木、巨大な杉、柿の木、南国のバナナ、ソテツ、サボテンの林（大型）、凍った枯れ木、桜並木の一株。
- plant: 菜の花、彼岸花、チューリップ畑、ラベンダー、トウモロコシ、大根畑、苔の絨毯、蔦の壁、巨大なシダの群れ。
- cliff: 洞窟の入口がある崖、海に落ちる断崖、層の見える渓谷の壁、火山の斜面。
- rock: 板状節理の岩、洞窟の鍾乳石、積み上げた石塚、苔の庭石、溶けた氷河の岩。
- vehicle: パワーショベル、ダンプカー、消防車、タクシー、気球、蒸気機関車、潜水艇、ヨット、荷馬車の馬付き。
- cover / barrier: 壊れた車の遮蔽、木箱の山、石の防壁の角、鉄条網、木の門と柵の折れ曲がり、土塁。
- tower / landmark: 古い灯台の廃墟、石造りの鐘楼、高い給水塔の別形、教会の尖塔、鳥居の大型、展望タワー、砂漠のピラミッド、大きな像。

次の量産の前に、役の側の対応が要るもの: slope と platform の寸法の扱い（上の4章）、wall・door・window・light・bridge の3Dモデル対応。
