# town-expansion：街用の建物候補3種

店舗付き住宅・町家・小さな倉庫の3点。既存の `src` `public` `src/data` と既存スクリプトは変更していません（このフォルダ内だけに出力）。アプリへの組み込みは別担当。

## 成果物

| 建物 | GLB | 実寸 幅×高さ×奥行 (m) | 三角形 | メッシュ/プリミティブ | 材質 | サイズ |
|---|---|---|---|---|---|---|
| 店舗付き住宅 | `glb/shop_house_two_story.glb` | 9.55 × 9.40 × 11.51 | 3,208 | 16 / 30 | 8 | 189 KB |
| 町家 | `glb/machiya_townhouse.glb` | 7.55 × 8.09 × 11.75 | 3,268 | 17 / 31 | 7 | 193 KB |
| 小さな倉庫 | `glb/small_warehouse_dock.glb` | 9.90 × 7.14 × 10.95 | 2,376 | 19 / 35 | 6 | 148 KB |

- 寸法はGLBを読み直して実測した値（`data/*.json` の `measured_from_glb`）。**等倍1.0・メートル**で作成。既存の1.6倍設定を掛ける場合の寸法は `size_if_app_applies_1_6x`（掛けると最大約16m×15m×19mになるので、必要なら倍率を外して登録してください）。
- 幅・奥行は庇・日よけ・荷受け台・バルコニー・煙突などの張り出しを含むため、壁本体より大きい（奥行の目安12mは超えていない。倉庫幅9.9m）。
- テクスチャなし（頂点ごとの材質色のみ）。外部ファイル参照なし。
- 確認画像: `previews/<id>_{front,back,oblique,oblique_back,roof}.png`、一覧 `previews/overview_oblique.png`。画像内の人型（1.7m）は縮尺確認用でGLBには含まれない。

## 座標・原点
glTF 2.0、右手系、Y上、**正面 +Z**。原点は全体バウンディングボックスのXZ中心、Y=0が接地面（最下点）。モデルは非対称（倉庫は左に事務所、町家は右に付属屋）なので、**壁面の中心ではなくバウンディング中心**が原点。ドアXは中心からずれている（`data/*.json` の `entrance.door_center`）。

## 入口（主入口は全て +Z 面、外から +Z 方向へ接近）
| 建物 | 扉中心 (x, y, z) | 幅×高さ | 床高 | 段 | 庇の下端 |
|---|---|---|---|---|---|
| 店舗付き住宅 | (2.975, 1.40, 4.445) | 1.3×2.3 | 0.25 | 0.125×2段（石段+基壇） | 2.55 |
| 町家 | (-1.775, 1.425, 4.925) | 1.2×2.25 | 0.30 | 0.15×2段 | 3.26 |
| 小さな倉庫（事務所棟の扉） | (-3.75, 1.30, 1.275) | 1.0×2.2 | 0.20 | 0.10×2段 | 2.62 |

- 倉庫は荷受け用の副入口（高さ1.1mの荷受け台、幅3.6×高さ3.0の搬入戸、段差0.275×4の階段）を `secondary_entrance` に記録。人が出入りする主入口は低い事務所棟の扉。
- 扉前の歩行空間（扉幅+0.4m、奥へ1.3m、床上2.0mまで）に他の部材が入り込まないことをスクリプトで検査済み（`approach_volume_clear: true`）。扉は閉じており、室内はありません。
- `data/*.json` の `building_entries_compatible` は既存 `building_entries.json` と同じキー（doorX/doorZ/doorWidth/collisionFront/overhangBottom/ramp）。ただし値は**倍率なし**で、`ramp` は階段を包む近似（実形状は段）。

## 材質名（役割）
全建物共通: `wall_plaster`（外壁）、`roof_tile`（屋根）、`base_stone`（基壇・石）、`frame_wood`（窓枠・木部）、`window_glass`（窓）。追加: `door_paint`（扉・鎧戸）、`awning_red` / `awning_cream`（日よけ・看板、店舗付き住宅）、`noren_cloth`（暖簾、町家）。`material_roles` に wall/roof/base の対応あり。

## 再生成・環境
```
python build_town_expansion.py     # glb/ previews/ data/ を再生成（約1分）
node verify_glb.mjs                # リポジトリのthree.js GLTFLoaderで読込確認
```
Python 3.11.9 / numpy 2.4.6 / Pillow 13.0.0 / Node 24。Blenderは未導入のため使用していません。構成: `tx_geom.py`（形状・GLB書出し）、`tx_buildings.py`（3棟の設計）、`tx_render.py`（確認画像用の自作レンダラー）。

## 確認したこと
- 生成後にGLBを自前パーサで読み直し: 三角形の巻き方向と法線の一致（全三角形）、法線の単位長、インデックス範囲、テクスチャ・外部URIなし。
- three.js GLTFLoaderで3点とも読込成功。寸法が実測と一致、min.y=0、XZ中心=(0,0)。
- 正面が+Zであること: 扉メッシュの最大Zが前面壁面+0.14m。
- 画像を目視し、正面・側面・背面・屋根の形状と段差を確認。

## 未確認
- アプリ上での表示・配置・衝突・歩行・保存読込・GLB再出力。描画負荷（FPS）の測定。
- Blender/他のDCCでの読込、glTF公式バリデータ（未使用）。
- 確認画像は自作の簡易レンダラー（フラットシェーディング）で、アプリの照明・見た目とは異なる。
- 窓は壁をくり抜かない（枠が張り出す表現）。窓・扉の開閉と室内は未実装（要件外）。

## 組み込み担当への注意
1. 倍率: 既存は1.6倍設定。本モデルは実寸メートルで作成済みなので二重に掛けない。
2. 既存の配色機能（`buildingAppearance.js`）は材質名 `Warm plaster | house` 等で色を差し替える。本モデルの材質名は異なるので、色変更を使うならスロット表（wall_plaster→0、roof_tile→1、base_stone→2）への追加が必要。`finishBuildingRoofMaterial` はメッシュ名 `Roof slab` 等で屋根を判別しており、本モデルの屋根メッシュ名は `Roof`（町家・倉庫は `Hisashi`/`Dock canopy`/`Annex` も屋根材質を含む）。
3. `supportsBuildingColors` は variant 1〜3 のみ対象。新規4〜6は別途対応が必要。
4. 町家・倉庫は原点が壁中心とずれる。配置は `ground_footprint` と `entrance` の値を使うこと。
5. 倉庫の主入口は +Z 面だが手前の荷受け台（z≈3.1〜5.0）より奥の事務所棟側。荷受け台は通行・衝突に含めるか判断が必要。
6. 既存番号（1〜3.glb）は上書きしていない。登録時に `building/` 配下へ意味のある名前でコピーすること。
