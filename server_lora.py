# server_lora.py
# 学習済み LoRA（逐次生成方式）でゲームステージ JSON を生成するローカルサーバー。
# 既存 server.py と同じポート(5000)・同じエンドポイント仕様なので、
# App.jsx 側の変更は一切不要。server.py を止めてからこれを起動するだけで差し替わる。
#
# 前提:
#   pip install flask flask-cors torch transformers peft bitsandbytes accelerate
#   lora_model.zip を解凍し、中身を ./lora_model/ に配置する
#     （adapter_config.json / adapter_model.safetensors などが入っている状態）
#
# 起動:
#   python server_lora.py
#   → http://127.0.0.1:5000/api/generate （既存エディタからそのまま呼べる）
#
# ※ GPU 推奨（VRAM 8GB以上目安）。CPU でも動くが1マップ生成に数十分かかる。

from flask import Flask, request, jsonify
from flask_cors import CORS
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import PeftModel
import json
import re

app = Flask(__name__)
CORS(app)

# ============================================================================
# 設定
# ============================================================================
BASE_MODEL = "unsloth/Meta-Llama-3.1-8B-Instruct"   # Colab で学習したベースモデルと一致させる
LORA_PATH = "./lora_model"

MAX_OBJECTS = 60          # 1マップの最大オブジェクト数（これ以上は打ち切り）
MAX_NEW_TOKENS = 200      # 1オブジェクト分の出力長（十分な余裕）
GEN_TEMPERATURE = 0.2     # 既存 server.py と同じ
STOP_PATIENCE = 3         # 同じオブジェクトが連続/不正出力が続いたら打ち切る回数

print("モデルを読み込み中...（初回は数分かかります）")
bnb = BitsAndBytesConfig(load_in_4bit=True)
tokenizer = AutoTokenizer.from_pretrained(LORA_PATH)
base = AutoModelForCausalLM.from_pretrained(
    BASE_MODEL,
    quantization_config=bnb,
    device_map="auto",
    torch_dtype=torch.bfloat16,
)
model = PeftModel.from_pretrained(base, LORA_PATH)
model.eval()
print("✅ モデル読み込み完了")

# ============================================================================
# ユーティリティ
# ============================================================================
def extract_json_object(text):
    """テキストから最初の { ... } を1つだけ取り出す（括弧の対応を数える）"""
    start = text.find('{')
    if start == -1:
        return None
    depth = 0
    for i in range(start, len(text)):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(text[start:i+1])
                except json.JSONDecodeError:
                    return None
    return None


def generate_next_object(mode, prompt, history):
    """LoRAモデルに「次の1オブジェクト」を生成させる。
    学習時と完全に同じプロンプト形式を使う（ここがズレると性能が出ない）。"""
    hist_txt = json.dumps(history, ensure_ascii=False) if history else "（まだ何も配置されていない）"
    user_msg = (
        f"モード: {mode}\n"
        f"テーマ: {prompt}\n"
        f"指示: {prompt}\n\n"
        f"現在の配置:\n{hist_txt}\n\n"
        "次に配置すべきオブジェクトを1つだけJSONで出力してください。"
    )
    text = (
        "<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\n"
        + user_msg
        + "<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"
    )
    inputs = tokenizer(text, return_tensors="pt").to(model.device)
    with torch.no_grad():
        out = model.generate(
            **inputs,
            max_new_tokens=MAX_NEW_TOKENS,
            do_sample=False,        # まずは決定的に（安定優先）
            temperature=None,
            top_p=None,
            pad_token_id=tokenizer.eos_token_id,
        )
    decoded = tokenizer.decode(
        out[0][inputs["input_ids"].shape[1]:],
        skip_special_tokens=True
    )
    return extract_json_object(decoded)


def is_valid_object(obj):
    """最低限の形式チェック（5キーと型）"""
    if not isinstance(obj, dict):
        return False
    if not all(k in obj for k in ("id", "role", "pos", "size", "rot")):
        return False
    if not (isinstance(obj["pos"], list) and len(obj["pos"]) == 3):
        return False
    if not (isinstance(obj["size"], list) and len(obj["size"]) == 3):
        return False
    return True


def build_rationale(mode, prompt, objects):
    """LoRAは rationale を学習していないので、サーバー側で簡易生成する。
    （App.jsx の RationalePanel が design_rationale を期待するため形式を合わせる）"""
    from collections import Counter
    counts = Counter(o.get("role", "?") for o in objects)
    summary = "、".join(f"{r}×{c}" for r, c in counts.most_common(8))
    ground = next((o for o in objects if o.get("role") == "ground"), None)
    gsize = ground["size"] if ground else [0, 0]
    return {
        "ground_size": [gsize[0], gsize[2]] if len(gsize) == 3 else gsize,
        "spatial_plan": f"LoRAモデルによる逐次生成。構成: {summary}",
        "overall_intent": f"テーマ「{prompt}」を{mode}モードの規則に従って逐次構築。",
        "key_decisions": [],
        "tradeoffs": ["逐次生成のため全体最適は人間の編集で調整してください"],
    }

# ============================================================================
# エンドポイント（既存 server.py と同じ仕様）
# ============================================================================
@app.route('/api/health', methods=['GET'])
def api_health():
    return jsonify({"status": "ok", "service": "world-studio-local-ai"})


@app.route('/api/generate', methods=['POST'])
def generate():
    data = request.json
    prompt = data.get('prompt', '')
    mode = data.get('mode', 'free')
    # editType（full/diff）は逐次生成では区別しない（常に新規フル生成）

    print(f"=== LoRA Sequential Generation ({mode}) ===")
    print(f"prompt: {prompt}")

    history = []
    fail_streak = 0
    prev_signature = None

    for i in range(MAX_OBJECTS):
        obj = generate_next_object(mode, prompt, history)

        # 不正出力の処理
        if not is_valid_object(obj):
            fail_streak += 1
            print(f"  [{i+1}] 不正な出力（{fail_streak}連続）: {str(obj)[:80]}")
            if fail_streak >= STOP_PATIENCE:
                print("  → 連続失敗のため生成終了")
                break
            continue

        # 同じオブジェクトの繰り返し検出（堂々巡り防止）
        signature = json.dumps(
            {k: obj.get(k) for k in ("role", "pos", "size")},
            sort_keys=True
        )
        if signature == prev_signature:
            fail_streak += 1
            print(f"  [{i+1}] 前回と同一の出力（{fail_streak}連続）")
            if fail_streak >= STOP_PATIENCE:
                print("  → 繰り返し検出のため生成終了")
                break
            continue

        fail_streak = 0
        prev_signature = signature

        # エディタ互換フィールドを補完（App.jsx/rules.js が期待する形式）
        obj.setdefault("name", f"gen_{i}")
        obj.setdefault("type", "box")
        history.append(obj)
        print(f"  [{i+1}] {obj['role']:15s} pos={obj['pos']} size={obj['size']}")

    print(f"=== 生成完了: {len(history)}オブジェクト ===")

    result = {
        "design_rationale": build_rationale(mode, prompt, history),
        "objects": history,
    }
    return jsonify(result)


@app.route('/api/evaluate', methods=['POST'])
def evaluate():
    """評価はLoRAの学習対象外なので、ベースモデル（アダプタ無効化）で実行"""
    data = request.json
    prompt = data.get('prompt', '')

    system_prompt = (
        "You are a professional game level designer and QA tester. "
        "Evaluate the provided 3D level data. Output ONLY valid JSON with keys: "
        '"score" (0-100 int), "comment" (Japanese), "strengths" (array, Japanese), '
        '"improvements" (array, Japanese).'
    )
    user_msg = system_prompt + "\n\n" + prompt
    text = (
        "<|begin_of_text|><|start_header_id|>user<|end_header_id|>\n\n"
        + user_msg
        + "<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n"
    )
    try:
        with model.disable_adapter():   # ★ LoRA を一時的に外して汎用評価
            inputs = tokenizer(text, return_tensors="pt").to(model.device)
            with torch.no_grad():
                out = model.generate(
                    **inputs, max_new_tokens=800, do_sample=False,
                    pad_token_id=tokenizer.eos_token_id,
                )
        decoded = tokenizer.decode(
            out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True
        )
        parsed = extract_json_object(decoded)
        if parsed is None:
            return jsonify({"error": "評価JSONの解析に失敗", "raw": decoded[:500]}), 500
        return jsonify(parsed)
    except Exception as e:
        print("Evaluation Error:", e)
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    print("🚀 LoRA AI Server running on http://127.0.0.1:5000")
    print("   （既存 server.py は停止してから起動してください）")
    app.run(port=5000, debug=False)
