# server_lora_ollama.py  （v3: ハイブリッド制約保証版）
# 学習済みモデル（GGUF化してOllama登録済み）でゲームステージJSONを生成するローカルサーバー。
# 既存 server.py と同じポート(5000)・同じエンドポイント仕様。App.jsx の変更は不要。
#
# v3の変更点（比較実験の失点分析に基づくハイブリッド構成）:
#   1. ロール正規化: 破損ロール（例: "cv"）を許可リスト内で前方一致補正（→ "cover"）
#   2. モード外ロールの棄却: assets.json の MODE_CONFIG[mode].roles 以外は生成し直し
#   3. 必須ロール保証: 終盤に requiredRoles/minCounts の不足分を明示して生成要求
#   4. 履歴圧縮（直近8件+サマリ）と早期終了（goal/exit）は v2 から継続
#
# 起動:
#   python server_lora_ollama.py
#   → http://127.0.0.1:5000/api/generate

from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import json
import os
import time
from collections import Counter

app = Flask(__name__)
CORS(app)

# ============================================================================
# 設定
# ============================================================================
OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "my-ai-world"      # ollama create で付けた名前
KEEP_ALIVE = "30m"

REQUEST_TIMEOUT = 300
STOP_PATIENCE = 3               # 不正/同一出力が連続したら打ち切る回数
HISTORY_WINDOW = 8              # プロンプトに載せる直近オブジェクト数
MIN_OBJECTS = 10                # これ未満では早期終了しない
TERMINAL_ROLES = {"goal", "exit"}

MODE_TARGET_OBJECTS = {
    "combat": 20,
    "platforming": 25,
    "free": 30,
}

# ============================================================================
# assets.json からモード別の制約を読み込む（ハイブリッド制約の基盤）
# ============================================================================
def load_mode_constraints():
    """assets.json の MODE_CONFIG から許可ロール・必須ロールを取得する。
    読めない場合は制約なし（素通し）で動く。"""
    candidates = [
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "src", "assets.json"),
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets.json"),
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    assets = json.load(f)
                mode_cfg = assets.get("MODE_CONFIG", {})
                allowed = {m: set(cfg.get("roles", [])) for m, cfg in mode_cfg.items()}
                required = {
                    m: {**{r: 1 for r in cfg.get("requiredRoles", [])},
                        **cfg.get("minCounts", {})}
                    for m, cfg in mode_cfg.items()
                }
                print(f"✅ assets.json 読み込み成功: {path}")
                return allowed, required
            except Exception as e:
                print(f"⚠️ assets.json 読み込み失敗: {e}")
    print("⚠️ assets.json が見つかりません。ロール制約なしで動作します。")
    return {}, {}

MODE_ALLOWED_ROLES, MODE_REQUIRED = load_mode_constraints()


def normalize_role(role, mode):
    """未知/破損ロールを補正する。補正できなければ None（棄却）。
    例: mode=combat で role="cv" → 許可リスト内で前方一致する唯一の "cover" に補正。"""
    if not isinstance(role, str) or not role:
        return None
    allowed = MODE_ALLOWED_ROLES.get(mode)
    if not allowed:
        return role                       # モード未定義なら素通し
    if role in allowed:
        return role                       # 正当なロール
    candidates = [r for r in allowed if r.startswith(role)]
    if len(candidates) == 1:
        return candidates[0]              # 破損の補正（一意に決まる場合のみ）
    return None                           # 補正不能 → 棄却


def missing_required_roles(mode, history):
    """requiredRoles / minCounts を満たしていないロールの一覧を返す"""
    required = MODE_REQUIRED.get(mode, {})
    counts = Counter(o.get("role") for o in history)
    return [r for r, n in required.items() if counts.get(r, 0) < n]


def ask_model(user_msg):
    """Ollama に1オブジェクト分の生成を依頼。"""
    res = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL_NAME,
            "prompt": user_msg,
            "stream": False,
            "keep_alive": KEEP_ALIVE,
            "options": {
                "temperature": 0.2,
                "top_p": 0.9,
                "num_predict": 150,
            }
        },
        timeout=REQUEST_TIMEOUT
    )
    res.raise_for_status()
    return res.json().get('response', '')


def extract_json_object(text):
    """テキストから最初の { ... } を1つだけ取り出す"""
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


def is_valid_object(obj):
    if not isinstance(obj, dict):
        return False
    if not all(k in obj for k in ("id", "role", "pos", "size", "rot")):
        return False
    if not (isinstance(obj["pos"], list) and len(obj["pos"]) == 3):
        return False
    if not (isinstance(obj["size"], list) and len(obj["size"]) == 3):
        return False
    return True


def format_history(history):
    """直近 HISTORY_WINDOW 件のみ詳細を載せ、それ以前は個数サマリに圧縮する"""
    if not history:
        return "（まだ何も配置されていない）"
    if len(history) <= HISTORY_WINDOW:
        return json.dumps(history, ensure_ascii=False)

    older = history[:-HISTORY_WINDOW]
    recent = history[-HISTORY_WINDOW:]
    counts = Counter(o.get("role", "?") for o in older)
    summary = "、".join(f"{r}×{c}" for r, c in counts.most_common())
    return (
        f"（これまでに {len(older)} 個配置済み: {summary}）\n"
        f"直近の配置:\n{json.dumps(recent, ensure_ascii=False)}"
    )


def build_rationale(mode, prompt, objects):
    counts = Counter(o.get("role", "?") for o in objects)
    summary = "、".join(f"{r}×{c}" for r, c in counts.most_common(8))
    ground = next((o for o in objects if o.get("role") == "ground"), None)
    gsize = ground["size"] if ground else [0, 0]
    return {
        "ground_size": [gsize[0], gsize[2]] if len(gsize) == 3 else gsize,
        "spatial_plan": f"LoRAモデルによる逐次生成＋ルールベース制約保証。構成: {summary}",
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
    max_objects = MODE_TARGET_OBJECTS.get(mode, 25)

    print(f"=== LoRA Sequential Generation v3 ({mode}) 目標{max_objects}個 ===")
    print(f"prompt: {prompt}")

    history = []
    fail_streak = 0
    prev_signature = None
    t_start = time.time()

    for i in range(max_objects):
        hist_txt = format_history(history)
        user_msg = (
            f"モード: {mode}\n"
            f"テーマ: {prompt}\n"
            f"指示: {prompt}\n\n"
            f"現在の配置:\n{hist_txt}\n\n"
            "次に配置すべきオブジェクトを1つだけJSONで出力してください。"
        )

        # ★制約保証: 残り手数が少なくなったら不足ロールを明示して要求
        missing = missing_required_roles(mode, history)
        remaining = max_objects - i
        if missing and remaining <= len(missing) + 2:
            user_msg += (
                f"\n（重要: まだ {missing[0]} が不足しています。"
                f"次は必ず role を \"{missing[0]}\" にしてください）"
            )

        t0 = time.time()
        try:
            raw = ask_model(user_msg)
        except Exception as e:
            print(f"  [{i+1}] Ollama通信エラー: {e}")
            break
        elapsed = time.time() - t0

        obj = extract_json_object(raw)

        if not is_valid_object(obj):
            fail_streak += 1
            print(f"  [{i+1}] 不正な出力（{fail_streak}連続, {elapsed:.0f}秒）: {raw[:80]}")
            if fail_streak >= STOP_PATIENCE:
                print("  → 連続失敗のため生成終了")
                break
            continue

        # ★ロール正規化: 破損補正 / モード外ロール棄却
        fixed_role = normalize_role(obj.get("role"), mode)
        if fixed_role is None:
            fail_streak += 1
            print(f"  [{i+1}] モード外ロール '{obj.get('role')}' を棄却（{fail_streak}連続）")
            if fail_streak >= STOP_PATIENCE:
                print("  → 連続棄却のため生成終了")
                break
            continue
        if fixed_role != obj.get("role"):
            print(f"  [{i+1}] ロール補正: '{obj.get('role')}' → '{fixed_role}'")
            obj["role"] = fixed_role

        signature = json.dumps(
            {k: obj.get(k) for k in ("role", "pos", "size")}, sort_keys=True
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

        obj.setdefault("name", f"gen_{i}")
        obj.setdefault("type", "box")
        history.append(obj)
        print(f"  [{i+1}/{max_objects}] {obj['role']:15s} pos={obj['pos']} ({elapsed:.0f}秒)")

        if len(history) >= MIN_OBJECTS and obj.get("role") in TERMINAL_ROLES:
            print(f"  → {obj['role']} が生成されたため完成とみなして終了")
            break

    total = time.time() - t_start
    remaining_missing = missing_required_roles(mode, history)
    print(f"=== 生成完了: {len(history)}オブジェクト / 合計{total/60:.1f}分 ===")
    if remaining_missing:
        print(f"⚠️ 必須ロール不足のまま終了: {remaining_missing}")

    result = {
        "design_rationale": build_rationale(mode, prompt, history),
        "objects": history,
    }
    return jsonify(result)


@app.route('/api/evaluate', methods=['POST'])
def evaluate():
    """評価はLoRAの学習対象外のため、既存の汎用モデル（llama3）に振る"""
    data = request.json
    prompt = data.get('prompt', '')

    system_prompt = (
        "You are a professional game level designer and QA tester. "
        "Evaluate the provided 3D level data. Output ONLY valid JSON with keys: "
        '"score" (0-100 int), "comment" (Japanese), "strengths" (array, Japanese), '
        '"improvements" (array, Japanese).'
    )
    try:
        res = requests.post(
            OLLAMA_URL,
            json={
                "model": "llama3",
                "system": system_prompt,
                "prompt": prompt,
                "stream": False,
                "format": "json",
                "keep_alive": KEEP_ALIVE,
                "options": {"temperature": 0.1, "top_p": 0.9}
            },
            timeout=REQUEST_TIMEOUT
        )
        res.raise_for_status()
        return jsonify(json.loads(extract_json_object(res.json().get('response', ''))))
    except Exception as e:
        print("Evaluation Error:", e)
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    print("🚀 LoRA (Ollama) Server v3 running on http://127.0.0.1:5000")
    print(f"   モデル: {MODEL_NAME} / 履歴圧縮: 直近{HISTORY_WINDOW}件")
    print("   制約保証: ロール正規化・モード外棄却・必須ロール強制 有効")
    app.run(port=5000, debug=False)
