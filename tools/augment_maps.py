# tools/augment_maps.py
# training_source_projects/ 内の *_final.json を Y軸 90/180/270 度回転して複製する。
# ゲームステージは水平回転しても「等価な別マップ」として成立するため、
# 19ペア → 76サンプルにデータ拡張できる（卒論では「幾何学的同値性を利用した拡張」と記述可能）。
#
# 使い方:
#   cd プロジェクトルート
#   python tools/augment_maps.py
#
# 出力:
#   training_source_projects/{元stem}_r90_final.json など（_final 形式なので
#   既存の build_training_jsonl.py がそのまま生成サンプルとして拾う）

import json
import os
import glob
import math
import copy

INPUT_DIR = "./training_source_projects"

# 回転させない・複製しても意味が薄いロールは回転対象から外さない
# （boundary や ground も回転して問題ない。全オブジェクト一括回転で整合性を保つ）


def rotate_point(x, z, quarter_turns):
    """原点中心に (x, z) を quarter_turns * 90度 回転（Y軸、右手系・反時計回り）"""
    q = quarter_turns % 4
    if q == 1:
        return -z, x
    if q == 2:
        return -x, -z
    if q == 3:
        return z, -x
    return x, z


def rotate_object(obj, quarter_turns):
    o = copy.deepcopy(obj)

    # pos を回転
    if isinstance(o.get("pos"), list) and len(o["pos"]) >= 3:
        nx, nz = rotate_point(o["pos"][0], o["pos"][2], quarter_turns)
        o["pos"][0] = round(nx, 2)
        o["pos"][2] = round(nz, 2)

    # size: 90/270度では X と Z の幅が入れ替わる
    if quarter_turns % 2 == 1 and isinstance(o.get("size"), list) and len(o["size"]) >= 3:
        o["size"][0], o["size"][2] = o["size"][2], o["size"][0]

    # rot: Y 回転に加算（ラジアン想定。0〜2πに正規化）
    if isinstance(o.get("rot"), list) and len(o["rot"]) >= 3:
        new_y = (o["rot"][1] + quarter_turns * (math.pi / 2)) % (2 * math.pi)
        o["rot"][1] = round(new_y, 4)

    # path ロール等が持つ points 配列があれば各点を回転
    if isinstance(o.get("points"), list):
        new_pts = []
        for p in o["points"]:
            if isinstance(p, list) and len(p) >= 3:
                nx, nz = rotate_point(p[0], p[2], quarter_turns)
                new_pts.append([round(nx, 2), p[1], round(nz, 2)])
            else:
                new_pts.append(p)
        o["points"] = new_pts

    return o


def augment_file(path):
    with open(path, "r", encoding="utf-8") as f:
        project = json.load(f)

    stem = os.path.splitext(os.path.basename(path))[0]  # 例: seed01_combat_final
    base = stem[: -len("_final")]                        # 例: seed01_combat

    created = []
    for q, label in [(1, "r90"), (2, "r180"), (3, "r270")]:
        new_proj = copy.deepcopy(project)
        new_proj["objects"] = [rotate_object(o, q) for o in project.get("objects", [])]

        # メタ情報：拡張由来であることを明示（edited_by_human は元データ承認済みを継承）
        md = new_proj.setdefault("metadata", {})
        md["generator"] = f"augmented_{label}"
        md["augmentation"] = {
            "source": stem,
            "rotation_deg": q * 90
        }

        out_path = os.path.join(INPUT_DIR, f"{base}_{label}_final.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(new_proj, f, ensure_ascii=False, indent=2)
        created.append(out_path)

    return created


def main():
    if not os.path.exists(INPUT_DIR):
        print(f"ディレクトリが見つかりません: {INPUT_DIR}")
        print("プロジェクトルートで実行してください（training_source_projects/ がある場所）")
        return

    finals = [
        p for p in glob.glob(os.path.join(INPUT_DIR, "*_final.json"))
        # 既に拡張済みのファイルを再拡張しない
        if not any(tag in os.path.basename(p) for tag in ("_r90_", "_r180_", "_r270_"))
    ]

    if not finals:
        print("拡張対象の *_final.json が見つかりませんでした。")
        return

    total = 0
    for path in sorted(finals):
        created = augment_file(path)
        total += len(created)
        print(f"{os.path.basename(path)} -> {len(created)}件生成")

    print(f"\n=== 完了 ===")
    print(f"元ファイル: {len(finals)}件 / 新規生成: {total}件 / 合計: {len(finals) + total}件")
    print("次に `python tools/build_training_jsonl.py` を実行してください。")


if __name__ == "__main__":
    main()