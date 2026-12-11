# build_training_jsonl.py
# training_source_projects/ に入れたJSONを学習用JSONLに変換する。
#   *_final.json        → 生成サンプル（プロンプト → 完成マップ）
#   *_raw.json + *_final.json のペア → 修正サンプル（欠陥マップ → 修正後マップ）
#   接尾辞なし          → 手作りシードとして生成サンプル扱い
import json
import os
import glob
import hashlib

INPUT_DIR = "./training_source_projects"
OUTPUT_FILE = "./training_dataset.jsonl"

def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)

def objects_hash(objects):
    canon = json.dumps(objects, sort_keys=True, ensure_ascii=False)
    return hashlib.md5(canon.encode("utf-8")).hexdigest()

def get_stem(path):
    name = os.path.splitext(os.path.basename(path))[0]
    if name.endswith("_raw"):
        return name[:-4], "raw"
    if name.endswith("_final"):
        return name[:-6], "final"
    return name, "seed"

def strip_visual_fields(objects):
    """variant/material を除去（見た目はエディタ側の責任に分離するため学習対象外）"""
    return [
        {k: v for k, v in obj.items() if k not in ("variant", "material")}
        for obj in objects
    ]

def build_generation_sample(project):
    metadata = project.get("metadata", {})
    logs = project.get("logs", {})
    prompt_history = logs.get("promptHistory", [])
    last_prompt = prompt_history[-1] if prompt_history else "ステージを生成してください"

    return {
        "task": "generate",
        "instruction": "ユーザーの指示に従って、ゲームステージ用の3DオブジェクトJSONと設計理由を生成してください。",
        "input": {
            "mode": metadata.get("game_mode", "free"),
            "theme": metadata.get("theme", "none"),
            "user_prompt": last_prompt
        },
        "output": {
            "design_rationale": metadata.get("design_rationale", {}),
            "objects": strip_visual_fields(project.get("objects", []))
        }
    }

def build_repair_sample(raw_project, final_project):
    metadata = final_project.get("metadata", {})
    logs = final_project.get("logs", {})
    prompt_history = logs.get("promptHistory", [])
    last_prompt = prompt_history[-1] if prompt_history else "ステージを生成してください"

    return {
        "task": "repair",
        "instruction": "欠陥のある3Dステージデータが与えられます。ユーザーの元の指示とモードのルールを守りながら、配置・サイズ・構成の問題を修正した完成版を出力してください。",
        "input": {
            "mode": metadata.get("game_mode", "free"),
            "theme": metadata.get("theme", "none"),
            "user_prompt": last_prompt,
            "defective_objects": strip_visual_fields(raw_project.get("objects", []))
        },
        "output": {
            "design_rationale": metadata.get("design_rationale", {}),
            "objects": strip_visual_fields(final_project.get("objects", []))
        }
    }

def main():
    if not os.path.exists(INPUT_DIR):
        os.makedirs(INPUT_DIR)
        print(f"ディレクトリを作成しました: {INPUT_DIR}")
        print("エディタから保存したJSONファイルをここに入れて再度実行してください。")
        return

    files = glob.glob(os.path.join(INPUT_DIR, "*.json"))
    raws, finals, seeds = {}, {}, {}
    for path in files:
        stem, kind = get_stem(path)
        if kind == "raw":
            raws[stem] = path
        elif kind == "final":
            finals[stem] = path
        else:
            seeds[stem] = path

    gen_count = 0
    repair_count = 0
    skipped = 0
    seen_hashes = set()

    with open(OUTPUT_FILE, "w", encoding="utf-8") as fout:
        # ---- 生成サンプル（final + 手作りseed）----
        for stem, path in {**finals, **seeds}.items():
            try:
                project = load_json(path)
                objects = project.get("objects", [])
                if not objects:
                    print(f"skip（objects空）: {path}")
                    skipped += 1
                    continue

                h = objects_hash(objects)
                if h in seen_hashes:
                    print(f"skip（重複）: {path}")
                    skipped += 1
                    continue
                seen_hashes.add(h)

                rationale = project.get("metadata", {}).get("design_rationale", {})
                if not rationale.get("overall_intent"):
                    print(f"⚠️ 設計理由なし（品質低下の可能性）: {path}")

                fout.write(json.dumps(build_generation_sample(project), ensure_ascii=False) + "\n")
                gen_count += 1
            except Exception as e:
                print(f"skip: {path} -> {e}")
                skipped += 1

        # ---- 修正サンプル（raw/final ペア）----
        for stem in sorted(set(raws) & set(finals)):
            try:
                raw_project = load_json(raws[stem])
                final_project = load_json(finals[stem])

                # raw と final が完全一致していたら「人間が修正しなかった」＝修正サンプルとして無意味
                if objects_hash(raw_project.get("objects", [])) == objects_hash(final_project.get("objects", [])):
                    print(f"skip（raw=finalで修正なし）: {stem}")
                    continue

                fout.write(json.dumps(build_repair_sample(raw_project, final_project), ensure_ascii=False) + "\n")
                repair_count += 1
            except Exception as e:
                print(f"skip(pair): {stem} -> {e}")
                skipped += 1

        # rawしかないものは人間未承認なので採用しない
        for stem in sorted(set(raws) - set(finals)):
            print(f"⚠️ rawのみ（人間の調整・承認なしのため生成サンプル不採用）: {stem}")

    print(f"\n=== 完了 ===")
    print(f"生成サンプル: {gen_count}件 / 修正サンプル: {repair_count}件 / スキップ: {skipped}件")
    print(f"出力: {OUTPUT_FILE}")

if __name__ == "__main__":
    main()
