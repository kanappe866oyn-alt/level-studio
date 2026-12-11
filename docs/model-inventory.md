# 現在の3Dモデル一覧（重複を避けるための在庫表）

作成: 2026-11-11（`node tools/build_model_inventory.mjs` で再生成）。実GLBは 593 点。寸法は 幅×高さ×奥行 (m)。

## 役(role)ごとの点数

| role | 日本語名 | 点数 |
|---|---|---|
| terrain | 起伏のある地形 | 4 |
| platform | 高所の足場 | 3 |
| slope | 坂・スロープ | 1 |
| cliff | 崖 | 12 |
| cover | 遮蔽物 | 25 |
| tower | 高台・防衛塔 | 12 |
| climb | 昇降手段（階段・はしご） | 2 |
| barrier | 通行止め・障壁 | 16 |
| tree | 木 | 51 |
| rock | 岩 | 30 |
| plant | 植物・草花 | 70 |
| vehicle | 車両 | 30 |
| ball | ボール | 5 |
| paper | 掲示物・パネル | 10 |
| landmark | ランドマーク | 22 |
| bounce | ジャンプ台・バウンド | 1 |
| building | 建物 | 60 |
| prop | 小道具・雑物 | 239 |

## モデル別

### terrain（起伏のある地形） 4点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| terrain/1 | (旧収録・名称と外観の記録なし) | 4.16×2×4.16 |  | 旧収録 |
| terrain/2 | (旧収録・名称と外観の記録なし) | 16.55×2.27×16.75 |  | 旧収録 |
| terrain/3 | (旧収録・名称と外観の記録なし) | 8.85×2.73×6.46 |  | 旧収録 |
| terrain/4 | (旧収録・名称と外観の記録なし) | 5.15×1.25×3.98 |  | 旧収録 |

### platform（高所の足場） 3点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| platform/1 | (旧収録・名称と外観の記録なし) | 9×0.3×9 |  | 旧収録 |
| platform/2 | (旧収録・名称と外観の記録なし) | 2×2×2 |  | 旧収録 |
| platform/3 | (旧収録・名称と外観の記録なし) | 4×0.81×4 |  | 旧収録 |

### slope（坂・スロープ） 1点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| slope/1 | (旧収録・名称と外観の記録なし) | 3.01×2.67×3 |  | 旧収録 |

### cliff（崖） 12点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| cliff/1 | (旧収録・名称と外観の記録なし) | 19.62×10.49×12.81 |  | 旧収録 |
| cliff/2 | 地層の見える崖面 | 13.63×7.58×5.67 | cliff-face | world-set-4 |
| cliff/3 | 尖った岩山 | 12.89×12.48×11.43 | rock-mountain | world-set-4 |
| cliff/4 | 岩のアーチ | 12.5×9.46×5.29 | rock-arch | world-set-4 |
| cliff/5 | 洞窟の入口がある崖 | 13.61×9.75×7.6 | cave-cliff | world-set-5 |
| cliff/6 | 白い海の断崖 | 13.73×10.18×5.73 | chalk-cliff | world-set-5 |
| cliff/7 | 柱状節理の崖 | 12.2×10.72×6.18 | basalt-columns | world-set-5 |
| cliff/8 | 溶岩の流れる火山の斜面 | 13.6×11.45×8.31 | volcano-slope | world-set-5 |
| cliff/9 | 滝のある崖 | 13.34×10×6.51 | waterfall-cliff | world-set-7 |
| cliff/10 | 波に削られた海蝕洞の崖 | 13.23×9.22×7.43 | sea-cave-cliff | world-set-7 |
| cliff/11 | 段々の岩棚の段丘の崖 | 13.5×8.8×8.87 | terraced-cliff | world-set-7 |
| cliff/12 | 赤褐色の縞のあるメサ | 13.6×11.6×9.38 | red-mesa | world-set-7 |

### cover（遮蔽物） 25点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| cover/1 | (旧収録・名称と外観の記録なし) | 1.21×1.73×1.21 |  | 旧収録 |
| cover/2 | (旧収録・名称と外観の記録なし) | 1.2×2.54×1.2 |  | 旧収録 |
| cover/3 | (旧収録・名称と外観の記録なし) | 1.07×0.95×1.07 |  | 旧収録 |
| cover/4 | (旧収録・名称と外観の記録なし) | 1.3×1.75×1.3 |  | 旧収録 |
| cover/5 | (旧収録・名称と外観の記録なし) | 1.34×0.7×1 |  | 旧収録 |
| cover/6 | (旧収録・名称と外観の記録なし) | 1.81×3.25×1.75 |  | 旧収録 |
| cover/7 | 輸送コンテナ（長い方） ※旧収録の目視メモ | 6.7×3.27×3.21 |  | 旧収録 |
| cover/8 | 輸送コンテナ（短い方） ※旧収録の目視メモ | 3.37×3.27×3.21 |  | 旧収録 |
| cover/9 | 土のうを積んだ低い壁 ※旧収録の目視メモ | 3.13×1.19×0.61 |  | 旧収録 |
| cover/10 | コンクリートの道路バリア | 3×0.92×0.64 | jersey-barrier | world-set-1 |
| cover/11 | 低い石垣 | 4.35×1.19×0.71 | stone-wall | world-set-3 |
| cover/12 | 積み重ねたタイヤの壁 | 4.64×0.8×1.01 | tire-wall | world-set-3 |
| cover/13 | 折れた煉瓦壁の瓦礫 | 4.43×2.38×2.16 | rubble-wall | world-set-3 |
| cover/14 | 半円形の土のう陣地 | 4.72×0.94×4.4 | sandbag-emplacement | world-set-4 |
| cover/15 | 積み重ねた輸送コンテナ | 6.13×5.21×6.43 | container-stack | world-set-4 |
| cover/16 | 焼け焦げた廃車の遮蔽 | 3.5×1.74×4.8 | wrecked-car | world-set-5 |
| cover/17 | 積み上げた木箱の山 | 3.74×2.39×2.48 | crate-stack | world-set-5 |
| cover/18 | 丸太で土留めした土塁 | 4.94×2×2.4 | earth-rampart | world-set-5 |
| cover/19 | 土嚢で補強した塹壕の一区画 | 4×1.39×2.02 | trench-section | world-set-7 |
| cover/20 | 対戦車障害物の二基 | 4.6×1.81×2.48 | czech-hedgehog | world-set-7 |
| cover/21 | 石を詰めた蛇籠の壁 | 3.04×1.54×1.02 | gabion-wall | world-set-7 |
| cover/22 | 二段積みのドラム缶の壁 | 3.7×1.13×0.75 | oil-drum-wall | world-set-7 |
| cover/23 | 机を倒したバリケード | 3.78×1.22×1.53 | table-barricade | world-set-7 |
| cover/24 | 立てて並べた木のパレットの壁 | 3.61×1.36×0.79 | pallet-stack-wall | world-set-8 |
| cover/25 | 波板を張ったトタンの囲い | 3.8×1.91×0.54 | corrugated-sheet-wall | world-set-8 |

### tower（高台・防衛塔） 12点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| tower/1 | (旧収録・名称と外観の記録なし) | 4.32×14.59×7.34 |  | 旧収録 |
| tower/2 | (旧収録・名称と外観の記録なし) | 7.61×19.97×7.59 |  | 旧収録 |
| tower/3 | (旧収録・名称と外観の記録なし) | 14.96×19.98×14.96 |  | 旧収録 |
| tower/4 | (旧収録・名称と外観の記録なし) | 1.84×6.66×1.84 |  | 旧収録 |
| tower/5 | 木造の見張り台 | 4×10.62×4.14 | watchtower | world-set-3 |
| tower/6 | 鋼管の足場の櫓 | 2.88×8.3×2.97 | scaffold-tower | world-set-4 |
| tower/7 | 石造りの砲台塔 | 7.1×10.4×8.15 | stone-gun-tower | world-set-7 |
| tower/8 | 白壁の隅櫓 | 8.2×10.6×8.2 | sumi-yagura | world-set-7 |
| tower/9 | 半鐘のある火の見櫓 | 3.24×13.31×3.24 | fire-lookout | world-set-7 |
| tower/10 | 狼煙を焚く石の塔 | 4.65×10.25×5.15 | beacon-tower | world-set-7 |
| tower/11 | 木樽を載せた給水櫓 | 5.7×11.49×5.7 | wooden-tank-tower | world-set-7 |
| tower/12 | 漆喰の小さな時計塔 | 4.6×15.23×4.6 | white-clock-turret | world-set-7 |

### climb（昇降手段（階段・はしご）） 2点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| climb/1 | (旧収録・名称と外観の記録なし) | 2×0.6×6 |  | 旧収録 |
| climb/2 | (旧収録・名称と外観の記録なし) | 0.1×1×0.8 |  | 旧収録 |

### barrier（通行止め・障壁） 16点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| barrier/1 | (旧収録・名称と外観の記録なし) | 10.87×1.45×11.1 |  | 旧収録 |
| barrier/2 | (旧収録・名称と外観の記録なし) | 1.81×1.28×0.24 |  | 旧収録 |
| barrier/3 | 木の杭柵 | 4.4×1.52×0.23 | stake-fence | world-set-3 |
| barrier/4 | 金網の防護柵 | 4.32×2.2×0.32 | chain-fence | world-set-3 |
| barrier/5 | 橙と白の工事用柵 | 2.42×1.42×1 | construction-barricade | world-set-3 |
| barrier/6 | 遮断棒と詰所の検問ゲート | 8.55×2.69×2.1 | checkpoint-gate | world-set-3 |
| barrier/7 | 木の柵の角 | 3.52×1.44×3.52 | fence-corner | world-set-4 |
| barrier/8 | 木の両開き門 | 5.3×2.1×0.5 | farm-gate | world-set-4 |
| barrier/9 | 石積みの防壁 | 4.01×2.8×1.08 | stone-defense-wall | world-set-5 |
| barrier/10 | 石積みの防壁の角 | 2.9×2.8×2.9 | stone-defense-wall-corner | world-set-5 |
| barrier/11 | 鉄条網の柵 | 4.5×1.5×0.68 | razor-wire | world-set-5 |
| barrier/12 | 先を尖らせた丸太の防壁 | 3.98×3.2×0.55 | wood-palisade | world-set-7 |
| barrier/13 | 四つ目垣の竹垣 | 3.11×1.65×0.15 | bamboo-fence | world-set-7 |
| barrier/14 | 槍先の鉄の格子柵 | 3.04×1.61×0.22 | iron-railing | world-set-7 |
| barrier/15 | 波形鋼板のガードレール | 4×0.8×0.28 | guardrail | world-set-7 |
| barrier/16 | 石柱を鎖で結んだ柵 | 3.02×0.9×0.35 | stone-chain-posts | world-set-7 |

### tree（木） 51点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| tree/1 | 針葉樹（もみ） ※旧収録の目視メモ | 7.73×7.58×6.76 |  | 旧収録 |
| tree/2 | (旧収録・名称と外観の記録なし) | 6.27×5.33×5.46 |  | 旧収録 |
| tree/3 | (旧収録・名称と外観の記録なし) | 5.86×7.92×3.61 |  | 旧収録 |
| tree/4 | 小さな針葉樹 ※旧収録の目視メモ | 4.61×6.07×4.47 |  | 旧収録 |
| tree/5 | (旧収録・名称と外観の記録なし) | 6.27×5.33×5.46 |  | 旧収録 |
| tree/6 | 赤い葉の広葉樹 ※旧収録の目視メモ | 6.75×5.33×5.46 |  | 旧収録 |
| tree/7 | (旧収録・名称と外観の記録なし) | 5.86×8×3.61 |  | 旧収録 |
| tree/8 | 赤い葉の広葉樹 ※旧収録の目視メモ | 5.86×7.92×3.81 |  | 旧収録 |
| tree/9 | 葉のない枯れ木 ※旧収録の目視メモ | 5.02×8.8×1.89 |  | 旧収録 |
| tree/10 | 葉のない枯れ木 ※旧収録の目視メモ | 6.38×9.77×2.3 |  | 旧収録 |
| tree/11 | 大きなキノコ（赤紫） ※旧収録の目視メモ | 4.56×3.63×4.56 |  | 旧収録 |
| tree/12 | 大きなキノコ（緑） ※旧収録の目視メモ | 4.56×3.63×4.56 |  | 旧収録 |
| tree/13 | 広がる樹冠の広葉樹 | 2.61×5×3.02 | broadleaf-tree | nature |
| tree/14 | 枝葉が段状の針葉樹 | 1.52×6×1.54 | conifer-tree | nature |
| tree/15 | 葉が広がるヤシの木 | 4.36×6×4.36 | palm-tree | nature |
| tree/16 | 葉と枝が見える広葉樹A | 3.86×6.5×4.1 | broadleaf-tree | quaternius-stylized-nature |
| tree/17 | 葉と枝が見える広葉樹B | 2.37×5.5×2.47 | broadleaf-tree | quaternius-stylized-nature |
| tree/18 | 針葉と樹皮のある松A | 4.73×7×4.34 | conifer-tree | quaternius-stylized-nature |
| tree/19 | 針葉と樹皮のある松B | 3.91×8×4.32 | conifer-tree | quaternius-stylized-nature |
| tree/20 | 曲がった幹と葉の広葉樹 | 4.44×5.5×3.8 | broadleaf-tree | quaternius-stylized-nature |
| tree/21 | 花を満開にした桜の木 | 7.75×6.46×7.48 | cherry-tree | world-set-1 |
| tree/22 | 白い幹の白樺 | 4.07×9.16×4.23 | birch-tree | world-set-2 |
| tree/23 | 枝垂れる柳 | 6.12×6.69×6.39 | willow-tree | world-set-2 |
| tree/24 | 竹の一株 | 3.56×8.1×3.91 | bamboo | world-set-2 |
| tree/25 | 小型のヤシ | 5.92×4.61×5.87 | palm-small | world-set-2 |
| tree/26 | 黄葉したイチョウ | 5.05×10.84×5.01 | ginkgo-tree | world-set-2 |
| tree/27 | 庭木の松 | 5.59×4.88×2.58 | garden-pine | world-set-2 |
| tree/28 | 支柱のある広葉樹の若木 | 2.27×4.18×2.15 | sapling | world-set-2 |
| tree/29 | 実のなる背の低い果樹 | 3.4×3.73×3.38 | fruit-tree | world-set-2 |
| tree/30 | 花をつけた桜の若木 | 3.16×4.85×2.78 | cherry-sapling | world-set-4 |
| tree/31 | 紅葉したモミジ | 5.65×3.91×5.51 | maple-tree | world-set-4 |
| tree/32 | 細く高いポプラ | 2.38×11.95×2.43 | poplar | world-set-4 |
| tree/33 | 真っすぐな杉の木 | 4.3×13.31×4.3 | cedar | world-set-4 |
| tree/34 | 洞のある太い枯れ木 | 5.18×7.04×4.06 | dead-oak | world-set-4 |
| tree/35 | 雪の積もったモミ | 4.82×9.21×4.65 | snowy-fir | world-set-4 |
| tree/36 | 実のなる背の高いココヤシ | 8.86×9.76×8.42 | coconut-palm | world-set-4 |
| tree/37 | 扇状の葉の棕櫚 | 4.64×6.63×4.57 | fan-palm | world-set-4 |
| tree/38 | 白い花が咲く梅の木 | 3.78×4.22×2.65 | ume-tree | world-set-5 |
| tree/39 | 赤い幹の赤松 | 7.13×8.47×5.12 | red-pine | world-set-5 |
| tree/40 | 支柱のあるイチョウの若木 | 2.43×5.68×2.55 | ginkgo-sapling | world-set-5 |
| tree/41 | 注連縄を巻いた巨大な杉 | 7.72×13.92×6.8 | giant-cedar | world-set-5 |
| tree/42 | 実のなる柿の木 | 5.18×4.63×5.18 | persimmon-tree | world-set-5 |
| tree/43 | 大きな葉と房のバナナの木 | 6.1×4.89×5.19 | banana-plant | world-set-5 |
| tree/44 | 硬い羽状の葉のソテツ | 3.73×3.58×3.76 | sago-cycad | world-set-5 |
| tree/45 | 腕を伸ばした大型のサボテン | 6.44×7.4×6.4 | saguaro-cactus | world-set-5 |
| tree/46 | 霜に覆われた枯れ木 | 4.2×6.19×3.78 | frozen-dead-tree | world-set-5 |
| tree/47 | 枝垂れる桜 | 5.54×5.49×5.59 | weeping-cherry | world-set-5 |
| tree/48 | 白とピンクの花のハナミズキ | 3.27×5.21×3.24 | dogwood | world-set-7 |
| tree/49 | 瓶の形の太い幹のバオバブ | 6.55×9.73×5.87 | baobab | world-set-7 |
| tree/50 | 円錐形のメタセコイア | 5.1×13.3×5.1 | metasequoia | world-set-7 |
| tree/51 | 樹皮が剥がれるユーカリ | 3.92×8.23×4.24 | eucalyptus | world-set-7 |

### rock（岩） 30点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| rock/1 | (旧収録・名称と外観の記録なし) | 3.42×2.32×3.48 |  | 旧収録 |
| rock/2 | (旧収録・名称と外観の記録なし) | 3.05×1.9×2.48 |  | 旧収録 |
| rock/3 | (旧収録・名称と外観の記録なし) | 4.82×5.57×4.85 |  | 旧収録 |
| rock/4 | (旧収録・名称と外観の記録なし) | 6.91×5.98×5.88 |  | 旧収録 |
| rock/5 | 縦長の岩塊 | 1.97×2×1.37 | rock | nature |
| rock/6 | 横に広がる岩塊 | 2.26×1.2×2.18 | rock | nature |
| rock/7 | 結晶のある岩群 | 3.03×1.2×2.85 | crystal-rock | space |
| rock/8 | 苔むした丸い岩 | 2.79×1.3×1.87 | boulder | world-set-2 |
| rock/9 | 飛び石の列 | 0.93×0.23×4.61 | stepping-stones | world-set-2 |
| rock/10 | 積み重なった岩柱 | 2.75×6.83×2.37 | rock-spire | world-set-2 |
| rock/11 | 縞模様の砂岩の塊 | 5.11×2.56×2.51 | sandstone | world-set-2 |
| rock/12 | 透き通った氷塊 | 3.34×2.75×2.15 | ice | world-set-2 |
| rock/13 | 亀裂の光る溶岩岩 | 2.9×1.42×2.48 | lava-rock | world-set-2 |
| rock/14 | 結晶と金が覗く鉱石の露頭 | 3.32×2.28×2.31 | ore-rock | world-set-2 |
| rock/15 | 角ばった巨石 | 10.83×5.32×8.45 | megalith | world-set-4 |
| rock/16 | 張り出した岩棚 | 10.51×7.57×8.3 | rock-ledge | world-set-4 |
| rock/17 | 石英の結晶群 | 3.4×3.14×2.46 | quartz | world-set-4 |
| rock/18 | 墓石の列 | 6.8×1.6×2.33 | gravestone | world-set-4 |
| rock/19 | 板状に割れた岩の積み | 4.38×4.37×1.96 | slab-rock | world-set-5 |
| rock/20 | 石灰岩の鍾乳石の柱 | 5.63×6.22×4.69 | stalactite | world-set-5 |
| rock/21 | 積み上げた石塚 | 4.08×3.19×4.04 | stone-cairn | world-set-5 |
| rock/22 | 三つ組みの庭石と白砂 | 3.6×3.16×3.6 | garden-stones | world-set-5 |
| rock/23 | 氷の台に載る氷河の岩 | 4.65×4.45×4.55 | glacial-erratic | world-set-5 |
| rock/24 | 縦に割れた大岩 | 3.85×2.91×3.95 | split-boulder | world-set-7 |
| rock/25 | 線刻のあるペトログリフの岩 | 2.47×2.51×1.73 | petroglyph | world-set-7 |
| rock/26 | 湯けむりの上がる岩場の湯だまり | 5.35×2.83×4.69 | hot-spring-rocks | world-set-7 |
| rock/27 | 風に削られた砂岩のキノコ岩 | 4.56×4.2×4.45 | mushroom-rock | world-set-7 |
| rock/28 | 割られた晶洞の岩 | 1.73×1.24×1.66 | geode | world-set-8 |
| rock/29 | 立石の三つ組み | 3.17×2.82×1.7 | menhir-stones | world-set-8 |
| rock/30 | 海水の溜まる潮だまりの岩礁 | 4.89×1.02×3.69 | tide-pool-rocks | world-set-8 |

### plant（植物・草花） 70点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| plant/1 | (旧収録・名称と外観の記録なし) | 1.32×1.07×1.21 |  | 旧収録 |
| plant/2 | (旧収録・名称と外観の記録なし) | 1.54×1.67×1.59 |  | 旧収録 |
| plant/3 | (旧収録・名称と外観の記録なし) | 3.81×1.56×1.45 |  | 旧収録 |
| plant/4 | (旧収録・名称と外観の記録なし) | 3.81×2.44×1.45 |  | 旧収録 |
| plant/5 | (旧収録・名称と外観の記録なし) | 1.91×1.58×1.97 |  | 旧収録 |
| plant/6 | (旧収録・名称と外観の記録なし) | 1.91×1.58×1.97 |  | 旧収録 |
| plant/7 | 葉の塊が分かれた低木 | 2.01×1.2×2.01 | bush | nature |
| plant/8 | 赤い花の株 | 0.5×0.65×0.51 | flower | nature |
| plant/9 | 実った麦の株 | 1.01×1×0.84 | crop | nature |
| plant/10 | 立体的な草むら | 0.81×0.5×0.8 | grass | nature |
| plant/11 | 枝分かれしたサボテン | 0.95×1.8×0.81 | cactus | nature |
| plant/12 | テクスチャ付き花株A（単株） | 0.28×0.65×0.28 | flower | quaternius-stylized-nature |
| plant/13 | テクスチャ付き花の群生A | 0.51×0.7×0.54 | flower | quaternius-stylized-nature |
| plant/14 | テクスチャ付き花株B（単株） | 0.33×0.75×0.24 | flower | quaternius-stylized-nature |
| plant/15 | テクスチャ付き花の群生B | 0.57×0.8×0.44 | flower | quaternius-stylized-nature |
| plant/16 | 葉が重なる庭の低木 | 1.27×1.05×1.3 | bush | quaternius-stylized-nature |
| plant/17 | 花付きの庭の低木 | 1.33×1.1×1.37 | bush | quaternius-stylized-nature |
| plant/18 | クローバーの葉の群生A | 0.11×0.16×0.11 | groundcover | quaternius-stylized-nature |
| plant/19 | クローバーの葉の群生B | 0.13×0.2×0.13 | groundcover | quaternius-stylized-nature |
| plant/20 | 細い羽状葉のシダ | 1.4×0.42×1.31 | fern | quaternius-stylized-nature |
| plant/21 | 短い葉の草むら | 0.12×0.25×0.14 | grass | quaternius-stylized-nature |
| plant/22 | 長い葉の草むら | 0.29×0.6×0.32 | grass | quaternius-stylized-nature |
| plant/23 | 細く柔らかい草むら | 0.37×0.3×0.34 | grass | quaternius-stylized-nature |
| plant/24 | 穂先が広がる草むら | 0.69×0.75×0.71 | grass | quaternius-stylized-nature |
| plant/25 | 幅広い葉の植栽A | 0.75×0.6×0.82 | foliage | quaternius-stylized-nature |
| plant/26 | 大きな幅広葉の植栽A | 0.85×1.1×0.92 | foliage | quaternius-stylized-nature |
| plant/27 | 細葉が広がる植栽B | 1.1×0.26×1.01 | foliage | quaternius-stylized-nature |
| plant/28 | 大きな細葉の植栽B | 1.73×0.33×1.8 | foliage | quaternius-stylized-nature |
| plant/29 | 丸い傘のキノコ | 0.27×0.22×0.37 | mushroom | quaternius-stylized-nature |
| plant/30 | 段になったキノコ | 0.53×0.3×0.43 | mushroom | quaternius-stylized-nature |
| plant/31 | 稲の株が並ぶ田んぼの一角 | 2.66×1.18×2.76 | rice-plant | world-set-4 |
| plant/32 | 立てた麦の束 | 1.95×1.4×2 | wheat-sheaf | world-set-4 |
| plant/33 | コスモスの群れ | 1.36×1.21×1.84 | cosmos | world-set-4 |
| plant/34 | 背の高いひまわり | 1.92×2.69×1.85 | sunflower | world-set-4 |
| plant/35 | 紫の花房が垂れる藤棚 | 5.79×3.51×3.86 | wisteria | world-set-4 |
| plant/36 | 蓮の咲く池の一角 | 3.56×1.58×3.68 | lotus | world-set-4 |
| plant/37 | 水辺の葦の群生 | 1.84×2.85×1.96 | reed | world-set-4 |
| plant/38 | 放射状に葉を広げる木性シダ | 5.67×2.75×5.7 | tree-fern | world-set-4 |
| plant/39 | 菜の花の咲く畑の一角 | 2.24×1.37×2.3 | rapeseed | world-set-5 |
| plant/40 | 赤い彼岸花の群れ | 2.05×1×2.1 | spider-lily | world-set-5 |
| plant/41 | 色とりどりのチューリップ畑 | 2.4×0.95×2.4 | tulip | world-set-5 |
| plant/42 | 紫の穂が並ぶラベンダー畑 | 2.25×1.12×2.28 | lavender | world-set-5 |
| plant/43 | 実を付けたトウモロコシの株 | 3.41×2.75×3.88 | corn | world-set-5 |
| plant/44 | 大根の葉が並ぶ畝 | 3.08×0.73×2.75 | daikon | world-set-5 |
| plant/45 | 苔むした地面の一角 | 3.79×0.46×3.45 | moss-carpet | world-set-5 |
| plant/46 | 蔦の絡まる石の壁 | 3.24×2.56×0.79 | ivy-wall | world-set-5 |
| plant/47 | 巨大なシダの群れ | 4.95×1.06×5.21 | giant-fern-clump | world-set-5 |
| plant/48 | 煉瓦で縁取ったヒヤシンスの花壇 | 2.2×0.68×2.2 | hyacinth | world-set-7 |
| plant/49 | 銀の穂が揺れるススキの株 | 2.3×1.76×2.03 | pampas-grass | world-set-7 |
| plant/50 | 青と紫の毬状の花のアジサイ | 1.08×1.74×1.06 | hydrangea | world-set-7 |
| plant/51 | 稲の刈り株が残る田の一角 | 2.6×0.38×2.6 | rice-stubble | world-set-7 |
| plant/52 | 丸いキャベツが並ぶ畑 | 2.4×0.53×2.4 | cabbage-patch | world-set-7 |
| plant/53 | 黄花と綿毛のタンポポの群れ | 1.52×0.61×1.56 | dandelion | world-set-7 |
| plant/54 | 花菖蒲の咲く水辺 | 1.97×1.13×2 | iris-marsh | world-set-7 |
| plant/55 | 赤い花の咲くバラ | 0.83×1.58×0.82 | rose-shrub | world-set-7 |
| plant/56 | 刈り込んだ庭木の三つ組み | 1.18×1.96×0.89 | topiary | world-set-7 |
| plant/57 | 丸く刈った茶樹の畝 | 3×0.86×2.4 | tea-rows | world-set-7 |
| plant/58 | 橙のかぼちゃと蔓の畑 | 2.4×0.71×2.44 | pumpkin-patch | world-set-7 |
| plant/59 | 支柱に誘引したトマト | 0.89×1.8×0.93 | tomato-trellis | world-set-7 |
| plant/60 | 黒いマルチの苺の畝 | 2.4×0.33×1.53 | strawberry-bed | world-set-7 |
| plant/61 | 赤いポピーの花畑 | 2.46×0.86×2.5 | poppy-field | world-set-7 |
| plant/62 | 笹の茂み | 0.84×1.97×0.81 | sasa-thicket | world-set-7 |
| plant/63 | 青緑の肉厚の葉のアガベ | 1.54×2.7×1.54 | agave | world-set-7 |
| plant/64 | 団扇状のウチワサボテン | 1.11×1.83×0.8 | prickly-pear | world-set-7 |
| plant/65 | 睡蓮の浮かぶ池の一角 | 3.15×0.36×3.13 | water-lily | world-set-7 |
| plant/66 | 毒キノコが輪になった妖精の輪 | 2.4×0.61×2.44 | fairy-ring | world-set-7 |
| plant/67 | 稲束を掛けた稲架 | 3.3×2.16×1 | hasagake | world-set-7 |
| plant/68 | 土寄せしたネギ畑の畝 | 2.6×1.12×2.28 | negi-rows | world-set-8 |
| plant/69 | 木枠で区切ったハーブ園 | 2.4×0.88×2.4 | herb-garden | world-set-8 |
| plant/70 | 房の下がるブドウ棚 | 3.43×2.46×2.43 | grape-arbor | world-set-8 |

### vehicle（車両） 30点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| vehicle/1 | 白いハッチバックの乗用車 ※旧収録の目視メモ | 2.95×2.06×5.96 |  | 旧収録 |
| vehicle/2 | 水色のセダンの乗用車 ※旧収録の目視メモ | 3.07×2×7.18 |  | 旧収録 |
| vehicle/3 | 小型探査ローバー | 0.78×1×0.91 | rover | space |
| vehicle/4 | 乗用車 | 1.9×1.47×4.48 | car | town-set |
| vehicle/5 | 配達バン | 2×2×5.1 | van | town-set |
| vehicle/6 | 漁船 | 2.47×3.9×6 | boat | town-set |
| vehicle/7 | 路線バス | 3.16×3.52×10.78 | bus | world-set-1 |
| vehicle/8 | 箱型の中型トラック | 3.2×3.59×8.9 | truck | world-set-3 |
| vehicle/9 | 白黒のパトカー | 1.99×1.76×4.95 | patrol-car | world-set-3 |
| vehicle/10 | 救急車 | 2.19×2.54×6.2 | ambulance | world-set-3 |
| vehicle/11 | 赤い燃料タンクのバイク | 0.8×1.17×2.37 | motorcycle | world-set-3 |
| vehicle/12 | 通勤電車の一両 | 2.99×4.98×19.76 | train | world-set-3 |
| vehicle/13 | 三本マストの帆船 | 5.8×14.85×16.89 | sailing-ship | world-set-3 |
| vehicle/14 | 高翼の小型プロペラ機 | 8.6×2.5×7 | aircraft | world-set-3 |
| vehicle/15 | オリーブ色の戦車 | 4.3×5.15×10.45 | tank | world-set-3 |
| vehicle/16 | 木の小舟 | 1.38×0.9×4.31 | rowboat | world-set-4 |
| vehicle/17 | 甲板にコンテナを積んだ貨物船 | 3.8×9×21 | cargo-ship | world-set-4 |
| vehicle/18 | 緑と白の路面電車 | 2.56×4.83×13.02 | tram | world-set-4 |
| vehicle/19 | 赤い二階建てバス | 3.04×4.57×9.86 | double-decker | world-set-4 |
| vehicle/20 | 緑のトラクター | 2.94×3.94×4.77 | tractor | world-set-4 |
| vehicle/21 | 赤白の救助ヘリコプター | 8.37×4.01×10.29 | helicopter | world-set-4 |
| vehicle/22 | 黄色い油圧ショベル | 3.4×5.29×10.96 | excavator | world-set-5 |
| vehicle/23 | 橙色の荷台のダンプカー | 3.2×4.9×9.1 | dump-truck | world-set-5 |
| vehicle/24 | 梯子を載せた赤い消防車 | 2.78×4.13×9.51 | fire-engine | world-set-5 |
| vehicle/25 | 屋根の行灯付きの黄色いタクシー | 1.93×1.91×4.82 | taxi-cab | world-set-5 |
| vehicle/26 | 縞模様の熱気球 | 8.2×13×8.2 | hot-air-balloon | world-set-5 |
| vehicle/27 | 石炭の炭水車を連ねた蒸気機関車 | 3.16×4.92×16.95 | steam-locomotive | world-set-5 |
| vehicle/28 | 黄色い小型潜水艇 | 3.88×4.05×8.67 | mini-submarine | world-set-5 |
| vehicle/29 | 白い帆走ヨット | 2.8×13.75×8.6 | sailing-yacht | world-set-5 |
| vehicle/30 | 幌付きの荷馬車と馬 | 2.4×3.35×9.43 | horse-wagon | world-set-5 |

### ball（ボール） 5点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| ball/1 | (旧収録・名称と外観の記録なし) | 0.52×0.52×0.52 |  | 旧収録 |
| ball/2 | (旧収録・名称と外観の記録なし) | 0.4×0.4×0.4 |  | 旧収録 |
| ball/3 | (旧収録・名称と外観の記録なし) | 0.44×0.44×0.44 |  | 旧収録 |
| ball/4 | (旧収録・名称と外観の記録なし) | 0.78×0.41×0.4 |  | 旧収録 |
| ball/5 | (旧収録・名称と外観の記録なし) | 2×2×2 |  | 旧収録 |

### paper（掲示物・パネル） 10点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| paper/1 | (旧収録・名称と外観の記録なし) | 1.52×0×1.39 |  | 旧収録 |
| paper/2 | (旧収録・名称と外観の記録なし) | 2.7×0.01×2.04 |  | 旧収録 |
| paper/3 | (旧収録・名称と外観の記録なし) | 1.42×0.01×2.07 |  | 旧収録 |
| paper/4 | 木の置き看板 | 0.7×1.02×0.82 | a-frame-sign | world-set-6 |
| paper/5 | 方向を示す矢印の道標 | 0.94×2.53×0.79 | signpost | world-set-6 |
| paper/6 | 屋根付きの掲示板 | 1.7×2.15×0.45 | notice-board | world-set-6 |
| paper/7 | のぼり旗の二本組 | 1.32×3.52×0.44 | nobori-flags | world-set-6 |
| paper/8 | 二本の柱の間の横断幕 | 4.69×3.88×1.84 | street-banner | world-set-6 |
| paper/9 | 腕木から吊る店の看板 | 1.24×2.31×0.48 | bracket-sign | world-set-6 |
| paper/10 | 観光案内図の看板 | 2.2×2.25×0.55 | tourist-map-board | world-set-6 |

### landmark（ランドマーク） 22点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| landmark/1 | 葉の茂る一本の巨木 ※旧収録の目視メモ | 24.86×21.39×24.96 |  | 旧収録 |
| landmark/2 | 胸壁のある細い石の見張り塔 ※旧収録の目視メモ | 2.76×9.9×2.9 |  | 旧収録 |
| landmark/3 | 白い塔と四枚羽根の風車 | 7.67×11.14×6.1 | windmill | world-set-1 |
| landmark/4 | 四面時計の煉瓦の時計塔 | 5.8×23.2×5.8 | clock-tower | world-set-3 |
| landmark/5 | 鋲打ちの給水塔 | 6.34×15.82×6.1 | water-tower | world-set-3 |
| landmark/6 | 三段の基壇の記念碑 | 6.2×9.1×7.1 | obelisk | world-set-3 |
| landmark/7 | 噴水つきの広場像 | 6.8×5.52×6.8 | fountain-statue | world-set-3 |
| landmark/8 | 五重塔 | 11×21.35×11.85 | pagoda | world-set-3 |
| landmark/9 | 二つの丸塔に挟まれた城門 | 19.1×15.1×6.15 | castle-gate | world-set-4 |
| landmark/10 | 赤白縞の灯台と番人の家 | 14.47×20.27×8.82 | striped-lighthouse | world-set-4 |
| landmark/11 | 木造の支柱式風車 | 8.57×10.89×10.25 | post-mill | world-set-4 |
| landmark/12 | 朱塗りの二重の山門 | 14.9×13.75×10.15 | sanmon | world-set-4 |
| landmark/13 | 赤白に塗り分けた電波塔 | 9.6×41.97×9.6 | radio-tower | world-set-4 |
| landmark/14 | 十二の箱を吊るした観覧車 | 17.45×18.44×8.5 | ferris-wheel | world-set-4 |
| landmark/15 | 崩れかけた灯台の廃墟 | 13.28×13.61×10.9 | ruined-lighthouse | world-set-5 |
| landmark/16 | 銅葺きの石造りの鐘楼 | 5.4×21.8×7.35 | bell-tower | world-set-5 |
| landmark/17 | 球形の水槽を載せた給水塔 | 8.48×26.48×8.43 | bulb-water-tower | world-set-5 |
| landmark/18 | 四つの小塔を持つゴシックの尖塔 | 6.79×22.1×7.85 | gothic-spire | world-set-5 |
| landmark/19 | 朱塗りの大鳥居 | 13.8×11.66×1.9 | great-torii | world-set-5 |
| landmark/20 | 球形展望台の付いた展望塔 | 12.4×37.9×12.8 | observation-tower | world-set-5 |
| landmark/21 | 砂漠の階段状ピラミッド | 25.11×14.32×21.17 | pyramid | world-set-5 |
| landmark/22 | 古代の王の巨大な座像 | 9.6×13.86×13 | colossal-statue | world-set-5 |

### bounce（ジャンプ台・バウンド） 1点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| bounce/1 | (旧収録・名称と外観の記録なし) | 2.28×1.81×2.28 |  | 旧収録 |

### building（建物） 60点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| building/1 | 灰青色の三階建てビル ※旧収録の目視メモ | 10.78×11.02×14.51 |  | 旧収録 |
| building/2 | 赤い屋根の小さな平屋 ※旧収録の目視メモ | 7.67×5.71×10.56 |  | 旧収録 |
| building/3 | 青緑の金属壁の倉庫 ※旧収録の目視メモ | 12.85×6.97×12.84 |  | 旧収録 |
| building/4 | 縞の日よけがある二階建ての店舗 ※旧収録の目視メモ | 9.55×9.4×11.51 |  | 旧収録 |
| building/5 | 灰色の瓦屋根の二階建て住宅 ※旧収録の目視メモ | 7.55×8.09×11.75 |  | 旧収録 |
| building/6 | ポーチのある木造の住宅 ※旧収録の目視メモ | 9.9×7.14×10.95 |  | 旧収録 |
| building/7 | 切妻の平屋住宅 | 7.8×5×6.17 | house | suburban |
| building/8 | 切妻の二階建て住宅 | 7.77×6.8×6.15 | house | suburban |
| building/9 | 縦長の二階建て住宅 | 5.45×6.8×6.03 | house | suburban |
| building/10 | 張り出しのある低層住宅 | 7.43×5.5×5.31 | house | suburban |
| building/11 | SF小型格納庫の外観 | 10×5×10 | hangar | space |
| building/12 | 二階建ての木造町家 | 6.12×7.36×9.9 | machiya | world-set-1 |
| building/13 | 白壁の土蔵 | 6.12×7.47×8.05 | kura | world-set-2 |
| building/14 | 煉瓦造りの二階建て店舗 | 7.5×9.79×10.54 | brick_shop | world-set-2 |
| building/15 | 石造りの教会 | 8.4×21.5×17.45 | church | world-set-2 |
| building/16 | 木造の学校校舎 | 25×13.5×13.45 | school | world-set-2 |
| building/17 | 平屋の診療所 | 13.4×5.7×10.3 | clinic | world-set-2 |
| building/18 | ログハウス | 8.9×6.68×9.25 | log_cabin | world-set-2 |
| building/19 | 茅葺きの民家 | 12.16×8.36×10.08 | thatched_house | world-set-2 |
| building/20 | 三階建ての宿 | 11.2×13.05×13.6 | inn | world-set-2 |
| building/21 | 石垣の上の城郭の天守 | 17.2×25.2×17.2 | castle-keep | world-set-4 |
| building/22 | ガラス張りの高層ビル | 17.2×43.41×17.1 | glass-tower | world-set-4 |
| building/23 | 煉瓦造りの駅舎 | 18.4×11.5×12.4 | station-building | world-set-4 |
| building/24 | 円柱の並ぶ図書館 | 16.6×16.5×14.4 | library-building | world-set-4 |
| building/25 | 現代的な美術館 | 22×12×14.6 | art-museum | world-set-4 |
| building/26 | 塔のある洋館 | 11.95×12.1×12.5 | mansion | world-set-4 |
| building/27 | 五階建ての集合住宅 | 18.4×19.7×10.2 | apartment-block | world-set-4 |
| building/28 | 木骨組みの酒場 | 10.8×10.25×10.95 | tavern | world-set-4 |
| building/29 | 赤煉瓦の倉庫 | 10.4×10.35×21.9 | brick-warehouse | world-set-4 |
| building/30 | コンクリートの物流倉庫 | 24.7×9.5×14.5 | concrete-warehouse | world-set-4 |
| building/31 | 四階建ての総合病院 | 22.7×16.9×15.7 | hospital | world-set-4 |
| building/32 | 和風の商店長屋 | 19.9×10.05×9.48 | nagaya | world-set-4 |
| building/33 | ノコギリ屋根の煉瓦工場 | 22.64×17.63×19.5 | sawtooth-factory | world-set-5 |
| building/34 | 冷却塔と煙突のある火力発電所 | 23.2×25.2×24.36 | power-plant | world-set-5 |
| building/35 | 七階建ての都市ホテル | 18.4×26.9×15.91 | city-hotel | world-set-5 |
| building/36 | 円柱と大屋根の劇場 | 17.8×21.05×24.42 | grand-theatre | world-set-5 |
| building/37 | 赤煉瓦の消防署 | 19.6×15.2×11.4 | fire-station | world-set-5 |
| building/38 | 青い灯の警察署 | 15.5×12.5×11.8 | police-station | world-set-5 |
| building/39 | 赤い屋根の郵便局 | 10.14×8.77×8.45 | post-office | world-set-5 |
| building/40 | 高架線路の上の駅 | 23.8×11.38×7.75 | elevated-station | world-set-5 |
| building/41 | 白い板張りの木造礼拝堂 | 6.4×12.45×11.3 | wooden-chapel | world-set-5 |
| building/42 | 朱の柱の寺院の本堂 | 16.6×10.45×14.35 | temple-hondo | world-set-5 |
| building/43 | ドーム型の居住モジュール | 17.53×7.35×19.41 | dome-habitat | world-set-5 |
| building/44 | 傾いた魔法使いの塔の家 | 8.39×18.67×7.22 | wizard-tower-house | world-set-5 |
| building/45 | 屋台の並ぶ木組みの市場 | 22.5×9×13 | market-hall | world-set-5 |
| building/46 | 大ドームと二本の塔のモスク | 19.9×26.05×18.65 | mosque | world-set-7 |
| building/47 | 角に塔のある駅前の百貨店 | 22.5×23.5×19.2 | department-store | world-set-7 |
| building/48 | 蒸留塔と球形タンクの化学プラント | 24×28×22 | chemical-plant | world-set-7 |
| building/49 | 赤い板壁の納屋 | 13.96×11×13.87 | barn | world-set-7 |
| building/50 | 煙突のある銭湯 | 15.8×17.88×13.1 | sento | world-set-7 |
| building/51 | 波形屋根の水族館 | 23.4×11.5×18.45 | aquarium | world-set-7 |
| building/52 | 煉瓦の小さなパン屋 | 4.9×6.91×6.52 | bakery | world-set-7 |
| building/53 | 縁台と野点傘の茶屋 | 4.9×4.7×5.55 | dango-tea-house | world-set-7 |
| building/54 | 銀のドームの天文台 | 11×9.8×8.4 | observatory | world-set-7 |
| building/55 | ガラス張りの温室 | 18.4×8.98×8.85 | greenhouse | world-set-7 |
| building/56 | 巨大な傘の屋根のキノコの家 | 7.6×9.2×7.77 | mushroom-house | world-set-7 |
| building/57 | 白いフェルトのゲル | 7.1×4.65×7.4 | yurt | world-set-7 |
| building/58 | 時計塔のある公会堂 | 18.6×18.45×13.5 | town-hall | world-set-8 |
| building/59 | 馬房が並ぶ牧場の厩舎 | 20.8×8.96×10.1 | horse-stable | world-set-8 |
| building/60 | 庇と縦看板の小さな映画館 | 12.55×12.2×17.1 | small-cinema | world-set-8 |

### prop（小道具・雑物） 239点

| 番号 | 名称 | 寸法(m) | ファミリー | パック |
|---|---|---|---|---|
| prop/1 | 既存の本棚 | 1.4×2.2×0.82 | bookcase | legacy |
| prop/2 | 本 | 0.71×0.31×0.59 | book | legacy |
| prop/3 | 背なしベンチ | 0.95×0.45×0.49 | bench | furniture |
| prop/4 | 木製椅子 | 0.38×0.9×0.38 | chair | furniture |
| prop/5 | 事務椅子 | 0.52×0.95×0.49 | chair | furniture |
| prop/6 | ソファ | 1.7×0.8×0.71 | sofa | furniture |
| prop/7 | ラウンジチェア | 0.7×0.9×0.96 | chair | furniture |
| prop/8 | テーブル | 1.93×0.75×1.03 | table | furniture |
| prop/9 | 丸テーブル | 1.42×0.75×1.64 | table | furniture |
| prop/10 | ローテーブル | 1.15×0.4×0.7 | table | furniture |
| prop/11 | デスク | 1.43×0.75×0.77 | desk | furniture |
| prop/12 | コーナーデスク | 1.9×0.75×1.9 | desk | furniture |
| prop/13 | バースツール | 0.49×0.8×0.42 | stool | furniture |
| prop/14 | オープン本棚 | 0.82×1.8×0.51 | bookcase | furniture |
| prop/15 | 扉付きキャビネット | 1.55×0.6×0.5 | cabinetTelevisionDoors | furniture |
| prop/16 | シングルベッド | 0.99×0.65×1.95 | bed | furniture |
| prop/17 | ダブルベッド | 1.66×0.65×1.95 | bed | furniture |
| prop/18 | フロアランプ | 0.27×1.5×0.31 | lampRoundFloor | furniture |
| prop/19 | 卓上ランプ | 0.22×0.45×0.25 | lampRoundTable | furniture |
| prop/20 | 小さな鉢植え | 0.2×0.3×0.2 | plantSmall1 | furniture |
| prop/21 | 床置きの鉢植え | 0.29×0.9×0.33 | pottedPlant | furniture |
| prop/22 | ごみ箱 | 0.29×0.6×0.33 | trashcan | furniture |
| prop/23 | モニター | 0.6×0.45×0.16 | monitor | furniture |
| prop/24 | キーボード | 0.28×0.03×0.12 | computerKeyboard | furniture |
| prop/25 | ノートPC | 0.41×0.25×0.37 | laptop | furniture |
| prop/26 | 冷蔵庫 | 0.84×1.8×0.57 | kitchenFridge | furniture |
| prop/27 | コンロ付き調理台 | 0.86×0.9×0.9 | kitchenStove | furniture |
| prop/28 | キッチン流し台 | 0.88×1×0.92 | kitchenSink | furniture |
| prop/29 | コーヒーマシン | 0.43×0.4×0.54 | kitchenCoffeeMachine | furniture |
| prop/30 | 段ボール箱 | 0.38×0.5×0.38 | cardboardBoxClosed | furniture |
| prop/31 | コート掛け | 0.6×1.7×0.6 | coatRackStanding | furniture |
| prop/32 | 洗面台 | 0.58×0.95×0.49 | bathroomSink | furniture |
| prop/33 | トイレ | 0.55×0.8×0.85 | toilet | furniture |
| prop/34 | 薄型テレビ | 0.98×0.65×0.18 | televisionModern | furniture |
| prop/35 | 産業機械 | 2.4×2.6×3 | machine | factory |
| prop/36 | 窓付き産業機械 | 2.4×2.58×3 | machine | factory |
| prop/37 | 作業用機械台 | 4.7×2.6×4.7 | machine | factory |
| prop/38 | 長いコンベヤー | 4×0.8×2 | conveyor | factory |
| prop/39 | 曲がるコンベヤー | 2×0.9×2 | conveyor | factory |
| prop/40 | 丸型ホッパー | 2.24×3×2.24 | hopper-high-round | factory |
| prop/41 | 工場用クレーン | 3.85×7.11×7.36 | crane | factory |
| prop/42 | ロボットアーム | 2×6.4×2 | robot-arm-a | factory |
| prop/43 | 操作パネル | 2.4×1.98×1.31 | screen-panel-wide | factory |
| prop/44 | 小型操作画面 | 1.2×1.98×1 | screen-small | factory |
| prop/45 | 直線配管 | 4×2×2 | pipe | factory |
| prop/46 | 曲がる配管 | 3.8×2×3.8 | pipe | factory |
| prop/47 | バルブ付き配管 | 2×2×2.03 | pipe | factory |
| prop/48 | 操作レバー | 1×0.95×0.68 | lever-single | factory |
| prop/49 | 工事用バリケード | 0.8×3.1×0.8 | warning-traffic | factory |
| prop/50 | 工業用収納箱 | 2.2×1.1×2 | box-large | factory |
| prop/51 | 入口の開いたテント | 3.43×2.2×2.61 | tent | nature |
| prop/52 | 焚き火の石囲い | 1.08×0.16×1.03 | campfire-ring | nature |
| prop/53 | 積まれた薪 | 0.98×0.8×1.64 | log-stack | nature |
| prop/54 | 木製の案内看板 | 1.1×1.5×0.26 | sign | nature |
| prop/55 | 欠けた石柱 | 1.2×2.8×1.2 | stone-column | nature |
| prop/56 | 輪のある石の彫刻 | 1.81×2.4×1.21 | sculpture | nature |
| prop/57 | 木製カヌー | 0.99×0.6×3.78 | canoe | nature |
| prop/58 | 木製の直線フェンス | 1.85×1.05×0.29 | fence | suburban |
| prop/59 | 低い囲いフェンス | 4.88×0.65×3.2 | fence | suburban |
| prop/60 | 長方形のプランター | 1.24×0.55×0.93 | planter | suburban |
| prop/61 | SF観測用パラボラアンテナ | 2.84×2.5×2.84 | satellite-dish | space |
| prop/62 | SF発電装置 | 2.27×1.3×1.71 | generator | space |
| prop/63 | SF無線通信装置 | 2.12×1.7×1.42 | wireless-machine | space |
| prop/64 | SFコンピューター操作卓 | 1.4×1×0.6 | computer-console | space |
| prop/65 | 固定枠付きSFタンク群 | 1.57×1×1.42 | barrel-rack | space |
| prop/66 | 木材市場の屋台 | 3×2.84×2.28 | stall | claude-originals |
| prop/67 | 石造り中庭噴水 | 3.5×2.09×3.5 | fountain | claude-originals |
| prop/68 | 曲がった屋根の公共シェルター | 4×2.83×2.32 | shelter | claude-originals |
| prop/69 | 鋳鉄の二灯式街灯 | 1.25×3.53×0.56 | street_lamp | claude-originals |
| prop/70 | 市場の樽と木箱と荷 | 2.17×1.04×1.29 | goods | claude-originals |
| prop/71 | 屋根付きの石井戸 | 2.05×2.76×1.89 | well | claude-originals |
| prop/72 | 本とノートの束 | 0.31×0.08×0.23 | book | desktop-details |
| prop/73 | マグカップとペン立て | 0.25×0.16×0.13 | writingSupplies | desktop-details |
| prop/74 | 制作道具のトレー | 0.36×0.05×0.23 | handTools | desktop-details |
| prop/75 | 朱塗りの鳥居 | 4.9×4.34×0.46 | torii | shrine-set |
| prop/76 | 神社の拝殿 | 9.3×5.64×8.35 | shrineHall | shrine-set |
| prop/77 | 神社の本殿 | 4.3×5.83×6.31 | shrineMain | shrine-set |
| prop/78 | 石灯籠 | 1.07×2.28×1.07 | stoneLantern | shrine-set |
| prop/79 | 狛犬 | 0.95×1.74×0.93 | komainu | shrine-set |
| prop/80 | 手水舎 | 3×3.26×2.1 | temizuya | shrine-set |
| prop/81 | 賽銭箱 | 1.4×0.86×0.8 | offeringBox | shrine-set |
| prop/82 | 絵馬掛け | 2.7×2.5×0.9 | votiveRack | shrine-set |
| prop/83 | 社務所 | 5.8×3.53×3.95 | shrineOffice | shrine-set |
| prop/84 | 実験台 | 2.7×2.02×0.97 | labBench | scene-set |
| prop/85 | 培養カプセル | 1.4×2.96×1.4 | specimenTank | scene-set |
| prop/86 | ホログラム投影台 | 1.7×2.37×1.7 | hologram | scene-set |
| prop/87 | サーバーラック | 0.77×2.19×0.9 | serverRack | scene-set |
| prop/88 | カフェカウンター | 3.3×1.59×0.86 | cafeCounter | scene-set |
| prop/89 | ガラス展示ケース | 1.16×1.19×0.68 | displayCase | scene-set |
| prop/90 | 台座の彫刻 | 0.98×1.8×1.02 | sculpturePlinth | scene-set |
| prop/91 | イーゼルの絵 | 1.02×1.74×1.1 | easel | scene-set |
| prop/92 | 木製の荷馬車 | 1.77×1.61×3.71 | cart | scene-set |
| prop/93 | 木の桟橋 | 6×1.7×2.47 | pier | town-set |
| prop/94 | 灯台 | 5.2×12.3×5.2 | lighthouse | town-set |
| prop/95 | 係留ボラード | 0.64×0.69×0.64 | bollard | town-set |
| prop/96 | 魚の木箱 | 1.51×0.77×0.51 | fishCrates | town-set |
| prop/97 | 自動販売機 | 0.9×1.91×0.82 | vendingMachine | town-set |
| prop/98 | 郵便ポスト | 0.6×1.48×0.62 | postBox | town-set |
| prop/99 | 自転車 | 0.5×1.01×1.94 | bicycle | town-set |
| prop/100 | キャンプチェア | 0.6×1.13×0.58 | campChair | town-set |
| prop/101 | キャンプランタン | 0.23×0.44×0.24 | campLantern | town-set |
| prop/102 | 石造りの暖炉 | 1.9×3.25×0.75 | fireplace | town-set |
| prop/103 | アップライトピアノ | 1.62×1.42×0.94 | piano | town-set |
| prop/104 | 浴槽 | 1.7×0.89×0.81 | bathtub | town-set |
| prop/105 | 木天板のアイランドキッチン | 1.9×1.15×1.23 | kitchen-island | world-set-6 |
| prop/106 | 皿の水切りかご | 0.51×0.32×0.37 | dish-rack | world-set-6 |
| prop/107 | 寸胴鍋とおたま | 0.85×0.58×0.53 | stock-pot | world-set-6 |
| prop/108 | ガラス戸の食器棚 | 1.26×1.96×0.59 | dish-hutch | world-set-6 |
| prop/109 | 鍋を吊るした壁掛けレール | 1.24×1.8×0.2 | pan-rail | world-set-6 |
| prop/110 | 商品を並べた陳列棚 | 1.2×2.01×0.51 | grocery-shelf | world-set-6 |
| prop/111 | レジ台 | 1.26×1.36×0.93 | register-counter | world-set-6 |
| prop/112 | 青果の陳列台 | 1.4×1.14×0.98 | produce-display | world-set-6 |
| prop/113 | 買い物カート | 0.57×1.01×0.85 | shopping-cart | world-set-6 |
| prop/114 | 衣料のハンガーラック | 1.25×1.56×0.58 | garment-rack | world-set-6 |
| prop/115 | 万力付きの作業台 | 1.6×2×0.81 | vise-workbench | world-set-6 |
| prop/116 | 鍛冶の金床と炉 | 2.4×2.31×1.4 | blacksmith-forge | world-set-6 |
| prop/117 | ろくろと粘土 | 0.8×1.13×1.03 | potter-wheel | world-set-6 |
| prop/118 | 木製の機織り機 | 1.4×1.5×1.62 | hand-loom | world-set-6 |
| prop/119 | 柵付きの病院ベッド | 0.98×1×2.07 | hospital-bed | world-set-6 |
| prop/120 | 点滴スタンド | 0.63×1.86×0.68 | iv-stand | world-set-6 |
| prop/121 | 輪状の診断スキャナー | 2.44×2.28×2.2 | medical-scanner | world-set-6 |
| prop/122 | 薬品ワゴン | 0.71×1.11×0.53 | medicine-trolley | world-set-6 |
| prop/123 | 学校の机と椅子 | 0.65×0.88×1.01 | school-desk | world-set-6 |
| prop/124 | 緑の黒板 | 3×2.06×0.53 | blackboard | world-set-6 |
| prop/125 | 台付きの地球儀 | 0.6×0.89×0.53 | desk-globe | world-set-6 |
| prop/126 | 木と鉄の一輪車 | 0.71×0.65×2.04 | wheelbarrow | world-set-6 |
| prop/127 | 円筒形の干し草の俵 | 2.46×2.24×1.2 | hay-bales | world-set-6 |
| prop/128 | 手押しポンプと桶 | 1.19×1.42×0.5 | hand-pump | world-set-6 |
| prop/129 | 麦わら帽子のかかし | 1.68×1.97×0.65 | scarecrow | world-set-6 |
| prop/130 | 赤い工具箱 | 0.72×0.52×0.49 | toolbox | world-set-6 |
| prop/131 | 脚立 | 0.62×1.46×0.81 | step-ladder | world-set-6 |
| prop/132 | 木挽き台と板 | 1.5×0.96×0.82 | sawhorse | world-set-6 |
| prop/133 | ドラムセット | 1.78×1.39×1.59 | drum-kit | world-set-6 |
| prop/134 | 木のハープ | 0.81×1.72×0.44 | concert-harp | world-set-6 |
| prop/135 | 和太鼓と台 | 1.33×1.32×1.1 | taiko-drum | world-set-6 |
| prop/136 | 木製の揺り木馬 | 0.43×1.31×1.41 | rocking-horse | world-set-6 |
| prop/137 | 積み木の山 | 0.74×0.47×0.64 | toy-blocks | world-set-6 |
| prop/138 | 木の汽車のおもちゃ | 0.98×0.22×0.98 | toy-train | world-set-6 |
| prop/139 | 金の屋根の神輿 | 1.38×2.2×2.4 | mikoshi | world-set-6 |
| prop/140 | 提灯の列 | 4.46×2.69×0.48 | lantern-string | world-set-6 |
| prop/141 | 祭りの屋台 | 2.2×2.45×1.3 | festival-stall | world-set-6 |
| prop/142 | 金魚すくいの水槽 | 1.34×0.88×1.12 | goldfish-pool | world-set-6 |
| prop/143 | 魔法の水晶と台座 | 0.87×1.77×0.9 | magic-crystal | world-set-6 |
| prop/144 | 金具の宝箱 | 0.94×0.63×0.82 | treasure-chest | world-set-6 |
| prop/145 | 魔女の大釜 | 1.24×1.71×1.1 | witch-cauldron | world-set-6 |
| prop/146 | ルーン文字の円形石板 | 2.6×0.17×2.6 | rune-circle | world-set-6 |
| prop/147 | 浮遊貨物ポッド | 1.5×1.5×1.92 | hover-pod | world-set-6 |
| prop/148 | 家事用ロボット | 0.82×1.5×0.6 | service-robot | world-set-6 |
| prop/149 | 転送装置 | 3.1×3×2.7 | teleporter | world-set-6 |
| prop/150 | 光る核のエネルギー炉心 | 1.9×2.8×1.8 | energy-core | world-set-6 |
| prop/151 | 子供用の滑り台 | 1.2×2.12×3.77 | playground-slide | world-set-6 |
| prop/152 | 二連のブランコ | 3.42×2.37×1.59 | swing-set | world-set-6 |
| prop/153 | 背もたれ付きの公園ベンチ | 1.8×0.96×0.72 | park-bench | world-set-6 |
| prop/154 | バス停の待合屋根 | 3.73×3.13×1.4 | bus-shelter | world-set-6 |
| prop/155 | 駐輪ラック | 2.2×0.86×0.46 | bicycle-rack | world-set-6 |
| prop/156 | 赤い消火栓 | 0.58×0.73×0.45 | fire-hydrant | world-set-6 |
| prop/157 | 腕を伸ばした信号機 | 0.4×4.48×1.63 | traffic-signal | world-set-6 |
| prop/158 | 盆栽と飾り台 | 0.66×0.86×0.4 | bonsai | world-set-6 |
| prop/159 | 背の高いゴムの木 | 1.11×2.15×1.16 | rubber-plant | world-set-6 |
| prop/160 | 羽釜を載せたかまど | 1.52×1.5×1.19 | kamado | world-set-7 |
| prop/161 | 足踏み式のミシン台 | 0.92×1.08×0.5 | sewing-machine | world-set-7 |
| prop/162 | 床置きの旋盤 | 2.03×1.3×0.56 | metal-lathe | world-set-7 |
| prop/163 | 車椅子 | 0.72×0.97×0.99 | wheelchair | world-set-7 |
| prop/164 | 車輪付きの担架 | 0.65×1.05×1.9 | stretcher | world-set-7 |
| prop/165 | 顕微鏡と標本箱 | 0.5×0.47×0.35 | microscope | world-set-7 |
| prop/166 | 石臼 | 0.8×0.75×1.01 | stone-mill | world-set-7 |
| prop/167 | 台に載った養蜂の巣箱 | 1.58×1.12×0.52 | beehive-boxes | world-set-7 |
| prop/168 | 十三弦の琴 | 0.42×0.35×1.85 | koto | world-set-7 |
| prop/169 | 金のパイプ列のパイプオルガン | 3.1×3.5×2.05 | pipe-organ | world-set-7 |
| prop/170 | 紅白幕と提灯の盆踊りの櫓 | 3.4×3.33×4.56 | bon-odori-yagura | world-set-7 |
| prop/171 | 蒸留器とフラスコの錬金の机 | 1.7×1.4×0.93 | alchemy-table | world-set-7 |
| prop/172 | 台座に座る竜の石像 | 1.5×2.31×1.93 | dragon-statue | world-set-7 |
| prop/173 | スタンドに立つ白い宇宙服 | 0.94×1.91×0.84 | space-suit | world-set-7 |
| prop/174 | ガラス蓋の冷凍睡眠ポッド | 0.92×0.95×2.64 | cryo-pod | world-set-7 |
| prop/175 | 赤い縁の電話ボックス | 0.95×2.41×0.96 | phone-booth | world-set-7 |
| prop/176 | 二連の自動改札 | 1.59×1.06×1.42 | ticket-gate | world-set-7 |
| prop/177 | 和紙の角形の行灯 | 0.38×0.77×0.38 | andon | world-set-7 |
| prop/178 | 真鍮のシャンデリア | 0.94×0.93×1.07 | chandelier | world-set-7 |
| prop/179 | ガラスの角灯のガス灯 | 0.56×3.63×0.44 | gas-lamp | world-set-7 |
| prop/180 | 譜面台に立てかけたヴァイオリン | 0.8×1.35×0.54 | violin-stand | world-set-8 |
| prop/181 | 共鳴管のある木琴 | 1.84×1.02×0.67 | marimba | world-set-8 |
| prop/182 | 台に立てた三味線 | 0.4×1.26×0.3 | shamisen | world-set-8 |
| prop/183 | スタンドに立てたギター | 0.4×1.16×0.34 | acoustic-guitar | world-set-8 |
| prop/184 | 煉瓦のドームの石窯 | 2.01×2.23×1.82 | stone-pizza-oven | world-set-8 |
| prop/185 | フード付きの業務用コンロ | 1.7×2.22×1.07 | commercial-range | world-set-8 |
| prop/186 | ステンレスの厨房の作業台 | 1.5×1.19×0.7 | steel-prep-table | world-set-8 |
| prop/187 | 中華鍋を載せたコンロ | 1.65×1.28×0.73 | wok-stove | world-set-8 |
| prop/188 | 足踏みの糸車 | 0.97×1.18×0.62 | spinning-wheel | world-set-8 |
| prop/189 | 鉄の活版印刷機 | 1.48×1.68×0.72 | printing-press | world-set-8 |
| prop/190 | 吹きガラスの炉 | 2.2×1.92×1.12 | glass-furnace | world-set-8 |
| prop/191 | 靴職人の作業台 | 1.62×1.2×0.77 | cobbler-bench | world-set-8 |
| prop/192 | 灯りの付いた歯科診察椅子 | 1.27×1.76×1.81 | dental-chair | world-set-8 |
| prop/193 | 診察台と丸椅子 | 0.97×1×2.74 | exam-table | world-set-8 |
| prop/194 | ガラス戸の薬品棚 | 0.9×1.97×0.44 | medicine-cabinet | world-set-8 |
| prop/195 | キャスター付きの骨格標本 | 0.53×1.85×0.59 | skeleton-model | world-set-8 |
| prop/196 | 五段の跳び箱 | 1.22×0.97×0.62 | vaulting-box | world-set-8 |
| prop/197 | すのこ戸の下駄箱 | 1.84×1.21×0.45 | shoe-lockers | world-set-8 |
| prop/198 | 赤い革の理容椅子 | 0.7×1.51×1.1 | barber-chair | world-set-8 |
| prop/199 | 並んだガチャガチャ | 0.94×1.24×0.47 | capsule-toy-machines | world-set-8 |
| prop/200 | 花桶を並べた花屋の台 | 1.4×1.67×0.83 | flower-stand | world-set-8 |
| prop/201 | 木の上掛け水車 | 3.45×2.88×1.4 | water-wheel | world-set-8 |
| prop/202 | 木の柄と鉄の刃の犂 | 0.43×1.04×1.97 | plow | world-set-8 |
| prop/203 | 台に載せたミルク缶 | 1.3×1.04×0.8 | milk-churns | world-set-8 |
| prop/204 | 床置きのボール盤 | 0.5×1.76×0.47 | drill-press | world-set-8 |
| prop/205 | ボンベを載せた溶接機の台車 | 0.82×1.35×0.94 | welding-cart | world-set-8 |
| prop/206 | 赤提灯のラーメン屋台 | 2.7×2.63×2.15 | ramen-yatai | world-set-8 |
| prop/207 | 一対の門松 | 1.96×1.58×0.53 | kadomatsu | world-set-8 |
| prop/208 | ガラスの風鈴の吊り台 | 1.5×2.04×0.3 | wind-chime-stand | world-set-8 |
| prop/209 | 魔法の杖を立てる杖立て | 0.76×1.91×0.76 | staff-stand | world-set-8 |
| prop/210 | 台に立つ騎士の甲冑 | 0.92×1.9×0.4 | armor-stand | world-set-8 |
| prop/211 | 石に刺さった剣 | 1.44×1.44×1.08 | sword-in-stone | world-set-8 |
| prop/212 | 計器盤のある操縦席 | 1.2×1.59×1.47 | pilot-seat | world-set-8 |
| prop/213 | 立体地形の光るホログラム地図卓 | 2×1.4×2 | holo-map-table | world-set-8 |
| prop/214 | ロボットの充電ポッド | 0.9×2×0.97 | robot-charging-pod | world-set-8 |
| prop/215 | 石の水飲み場 | 0.54×1.09×0.59 | drinking-fountain | world-set-8 |
| prop/216 | 公園のシーソー | 0.4×1.13×3.13 | seesaw | world-set-8 |
| prop/217 | 電気自動車の充電スタンド | 0.56×1.62×0.66 | ev-charger | world-set-8 |
| prop/218 | 舞台照明のスタンド | 0.91×2.05×0.88 | stage-spotlight-stand | world-set-8 |
| prop/219 | 壁掛けの燭台 | 0.18×0.4×0.32 | wall-candle-sconce | world-set-8 |
| prop/220 | 庭の小径の灯 | 0.28×1.15×0.28 | garden-path-lamp | world-set-8 |
| prop/221 | 自転車を載せた修理スタンド | 0.83×1.31×2 | bike-repair-stand | world-set-9 |
| prop/222 | 工具を掛けたペグボード | 1.63×1.75×0.5 | tool-pegboard | world-set-9 |
| prop/223 | 部品ビンの棚 | 1.21×1.96×0.42 | parts-bin-shelf | world-set-9 |
| prop/224 | タイヤの空気入れ | 0.42×1.08×0.33 | floor-pump | world-set-9 |
| prop/225 | タイヤを掛けた木のラック | 2.19×1.82×0.67 | tire-rack | world-set-9 |
| prop/226 | 氷を敷いた魚の陳列台 | 2.5×2.38×1.35 | iced-fish-counter | world-set-9 |
| prop/227 | 皿の付いた吊り秤 | 0.78×1.41×0.94 | hanging-scale | world-set-9 |
| prop/228 | 積み重ねた発泡の氷箱 | 2.67×1.27×0.69 | foam-ice-boxes | world-set-9 |
| prop/229 | 段のある競り台 | 1.5×1.71×1.2 | auction-block | world-set-9 |
| prop/230 | パンを並べた木の陳列棚 | 1.64×1.75×0.5 | bread-display-shelf | world-set-9 |
| prop/231 | 籠にパンを盛った木の台 | 1.7×1.07×0.9 | bread-basket-table | world-set-9 |
| prop/232 | パンとケーキのガラスの売り台 | 2.1×1.57×0.78 | glass-bread-case | world-set-9 |
| prop/233 | 四本柱の木の東屋 | 5×4.4×5 | garden-gazebo | world-set-9 |
| prop/234 | 煙突のある煉瓦の陶芸窯 | 1.7×2.19×1.59 | pottery-kiln | world-set-9 |
| prop/235 | 素焼きの器を並べた作品棚 | 1.82×1.86×0.5 | greenware-shelf | world-set-9 |
| prop/236 | 白線の駐車区画 | 5×1.2×5.2 | parking-bays | world-set-9 |
| prop/237 | 石の台に立つ木の門柱 | 0.84×2.62×0.8 | gate-post | world-set-9 |
| prop/238 | 赤い丸のバス停の標識 | 0.6×3.3×0.52 | bus-stop-sign | world-set-9 |
| prop/239 | 色板を並べた行き先案内標識 | 2.84×2.6×0.5 | direction-sign | world-set-9 |

## 3Dモデルを持たない役（現在は箱などの図形で表示）

landform（段状の地形・崖）、ground（平坦な地面）、pit（穴・落とし穴）、wall（壁）、room（部屋（空間領域））、corridor（通路）、door（扉）、window（窓）、boundary（ステージ境界）、path（論理的な移動経路（巡回・進行ルート））、bridge（橋）、spawn（開始地点）、checkpoint（中間地点）、goal（目的地・ゴール）、exit（脱出地点）、objective（目標地点（装置・目的物））、trap（罠）、hazard（危険地帯）、switch（スイッチ）、key（鍵）、moving_platform（動く足場）、fragile（破壊可能物）、water（水）、lava（溶岩）、light（照明）
