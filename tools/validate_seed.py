# tools/validate_seed.py
# 使い方: python validate_seed.py ./seeds/map01.json
#         python validate_seed.py ./seeds/   （フォルダ指定で一括検査）
import json
import sys
import os
import glob

ASSETS_PATH = os.path.join(os.path.dirname(__file__), "..", "src", "assets.json")

with open(ASSETS_PATH, "r", encoding="utf-8") as f:
    ASSETS = json.load(f)

PREFABS = ASSETS["SEMANTIC_PREFABS"]
MODE_CONFIG = ASSETS["MODE_CONFIG"]

def validate_file(path):
    errors = []
    warnings = []

    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as e:
        return [f"JSONパース失敗: {e}"], []

    objects = data.get("objects", [])
    if not objects:
        errors.append("objects が空です")
        return errors, warnings

    # モード判定（metadataから。無ければfree扱い）
    mode = data.get("metadata", {}).get("game_mode", "free")

    # 1. 未定義roleチェック
    for obj in objects:
        role = obj.get("role")
        if role not in PREFABS:
            errors.append(f"[{obj.get('id')}] 未定義のrole: '{role}' （wallに書き換えられてしまいます）")

    # 2. ID重複チェック
    ids = [o.get("id") for o in objects]
    for i in set(ids):
        if ids.count(i) > 1:
            errors.append(f"ID重複: '{i}'")

    # 3. 必須roleチェック
    spec = MODE_CONFIG.get(mode, {})
    roles_in_map = [o.get("role") for o in objects]
    for r in spec.get("requiredRoles", []):
        if r not in roles_in_map:
            errors.append(f"モード'{mode}'の必須role '{r}' がありません")
    for r, n in spec.get("minCounts", {}).items():
        if roles_in_map.count(r) < n:
            errors.append(f"'{r}' が {n}個必要ですが {roles_in_map.count(r)}個しかありません")

    # 4. 座標・サイズの範囲チェック
    for obj in objects:
        pos = obj.get("pos", [0, 0, 0])
        size = obj.get("size", [2, 2, 2])
        if abs(pos[0]) > 50 or abs(pos[2]) > 50:
            warnings.append(f"[{obj.get('id')}] 座標が範囲外です: {pos}")
        if size[1] > 50 or size[0] > 200 or size[2] > 200:
            warnings.append(f"[{obj.get('id')}] サイズが大きすぎます: {size}")

    # 5. 学習データとしての品質チェック
    rationale = data.get("metadata", {}).get("design_rationale", {})
    if not rationale.get("overall_intent"):
        warnings.append("design_rationale.overall_intent がありません（教師データとしての価値が下がります）")
    if not rationale.get("ground_size"):
        warnings.append("design_rationale.ground_size がありません")
    if not data.get("logs", {}).get("promptHistory"):
        warnings.append("logs.promptHistory がありません（instruction生成に必要です）")

    return errors, warnings

def main():
    target = sys.argv[1] if len(sys.argv) > 1 else "./seeds"
    if os.path.isdir(target):
        files = glob.glob(os.path.join(target, "*.json"))
    else:
        files = [target]

    total_err = 0
    for path in files:
        errors, warnings = validate_file(path)
        name = os.path.basename(path)
        if errors:
            total_err += 1
            print(f"❌ {name}")
            for e in errors:
                print(f"   [ERROR] {e}")
        else:
            print(f"✅ {name}")
        for w in warnings:
            print(f"   [warn] {w}")

    print(f"\n=== 検査完了: {len(files)}件中 {total_err}件にエラー ===")

if __name__ == "__main__":
    main()
