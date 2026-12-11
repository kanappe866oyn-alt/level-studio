# tools/compare_eval.py
# Few-shot（Gemini）vs LoRA（Llama3.1-8B）の比較実験スクリプト。
# 同じ5プロンプトを両モデルに投げ、3指標を自動採点して results_eval.csv に出力。
#
# 使い方:
#   1. test_prompts.json（下記 TEST_PROMPTS をファイル化したもの）を用意
#   2. few_shot_results/ と lora_results/ に各モデルの出力JSONを保存
#   3. python tools/compare_eval.py
#
# 採点指標（卒論の評価軸としてそのまま使える）:
#   A. 構造正当性 … JSON として parse できるか、必須フィールドがあるか
#   B. ルール遵守率 … MODE_CONFIG の requiredRoles / minCounts を満たすか
#   C. 設計理由の具体性 … design_rationale の文字数・キーワード含有率

import json
import os
import glob
import csv

ASSETS_PATH = "./src/assets.json"
FEWSHOT_DIR = "./few_shot_results"
LORA_DIR = "./lora_results"
OUTPUT_CSV = "./results_eval.csv"

TEST_PROMPTS = [
    {"mode": "combat",      "theme": "雪原の放棄された軍事基地"},
    {"mode": "combat",      "theme": "輸送車両が立ち往生した市街地交差点"},
    {"mode": "platforming", "theme": "溶岩の上に架かる脆い橋と動く足場"},
    {"mode": "platforming", "theme": "空中に浮かぶ遺跡"},
    {"mode": "free",        "theme": "桜が舞う穏やかな日本庭園"},
]


def load_assets():
    with open(ASSETS_PATH, encoding="utf-8") as f:
        return json.load(f)


def score_sample(text: str, mode: str, mode_cfg: dict):
    """1サンプルを3指標で採点。返り値: dict"""
    result = {
        "parse_ok": 0,
        "rule_score": 0.0,   # 0.0〜1.0
        "rationale_score": 0.0,
        "n_objects": 0,
        "unknown_roles": "",
    }

    # A. 構造正当性
    try:
        d = json.loads(text)
        objs = d.get("objects", [])
        result["parse_ok"] = 1 if objs else 0
    except Exception:
        return result

    result["n_objects"] = len(objs)

    # B. ルール遵守率
    roles = [o.get("role") for o in objs]
    role_set = set(roles)
    valid_roles = set(mode_cfg.get("roles", []))
    required = mode_cfg.get("requiredRoles", [])
    min_counts = mode_cfg.get("minCounts", {})

    checks = []
    for r in required:
        checks.append(1.0 if r in role_set else 0.0)
    for r, mn in min_counts.items():
        checks.append(1.0 if roles.count(r) >= mn else 0.0)
    unknown = role_set - valid_roles
    result["unknown_roles"] = ",".join(sorted(unknown))
    checks.append(0.0 if unknown else 1.0)

    result["rule_score"] = sum(checks) / len(checks) if checks else 1.0

    # C. 設計理由の具体性
    rationale = d.get("metadata", {}).get("design_rationale", {}) or {}
    text_r = json.dumps(rationale, ensure_ascii=False)
    keywords = ["なぜなら", "そのため", "理由", "意図", "戦略", "動線", "バランス"]
    hits = sum(1 for k in keywords if k in text_r)
    result["rationale_score"] = min(1.0, (len(text_r) / 500.0) * 0.5 + hits * 0.1)

    return result


def eval_dir(d: str, mode_cfg_map: dict):
    rows = []
    for path in sorted(glob.glob(os.path.join(d, "*.json"))):
        name = os.path.basename(path)
        # ファイル名規約: {idx}_{mode}.json （例: 0_combat.json）
        parts = name.replace(".json", "").split("_")
        mode = parts[1] if len(parts) >= 2 else "free"
        cfg = mode_cfg_map.get(mode, {})
        with open(path, encoding="utf-8") as f:
            text = f.read()
        s = score_sample(text, mode, cfg)
        s["file"] = name
        s["mode"] = mode
        rows.append(s)
    return rows


def summarize(rows, label):
    if not rows:
        print(f"[{label}] 結果ファイルなし")
        return
    n = len(rows)
    parse = sum(r["parse_ok"] for r in rows) / n
    rule = sum(r["rule_score"] for r in rows) / n
    rat = sum(r["rationale_score"] for r in rows) / n
    objs = sum(r["n_objects"] for r in rows) / n
    print(f"[{label}] n={n}  parse率={parse:.2f}  ルール遵守={rule:.2f}  設計理由={rat:.2f}  平均オブジェクト数={objs:.1f}")


def main():
    assets = load_assets()
    mode_cfg = assets.get("MODE_CONFIG", {})

    fs_rows = eval_dir(FEWSHOT_DIR, mode_cfg)
    lora_rows = eval_dir(LORA_DIR, mode_cfg)

    summarize(fs_rows, "Few-shot (Gemini)")
    summarize(lora_rows, "LoRA (Llama3.1-8B)")

    with open(OUTPUT_CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=[
            "model", "file", "mode", "parse_ok", "rule_score",
            "rationale_score", "n_objects", "unknown_roles"])
        w.writeheader()
        for r in fs_rows:
            w.writerow({"model": "fewshot", **r})
        for r in lora_rows:
            w.writerow({"model": "lora", **r})

    print(f"\nCSV出力: {OUTPUT_CSV}")
    print("この表をそのまま卒論の結果節の表に使えます。")


if __name__ == "__main__":
    main()
