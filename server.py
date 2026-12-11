from flask import Flask, request, jsonify
from flask_cors import CORS
import requests
import json
import re

app = Flask(__name__)
CORS(app)

OLLAMA_URL = "http://localhost:11434/api/generate"
KEEP_ALIVE = "30m"
REQUEST_TIMEOUT = 180

def extract_json_block(text):
    text = text.strip()
    text = re.sub(r'^```(json)?', '', text)
    text = re.sub(r'```$', '', text)
    text = text.strip()

    start = text.find('{')
    if start == -1:
        return text

    depth = 0
    for i in range(start, len(text)):
        if text[i] == '{':
            depth += 1
        elif text[i] == '}':
            depth -= 1
            if depth == 0:
                return text[start:i+1]
    return text[start:]

def ask_llama(system_prompt, prompt, temperature):
    res = requests.post(
        OLLAMA_URL,
        json={
            "model": "llama3",
            "system": system_prompt,
            "prompt": prompt,
            "stream": False,
            "format": "json",
            "keep_alive": KEEP_ALIVE,
            "options": {
                "temperature": temperature,
                "top_p": 0.9
            }
        },
        timeout=REQUEST_TIMEOUT
    )
    res.raise_for_status()
    return res.json().get('response', '')

COMMON_RULES = """
    COMMON RULES:
    - Output ONLY valid JSON with "design_rationale" and "objects".
    - design_rationale must contain: ground_size, spatial_plan, overall_intent, key_decisions, tradeoffs (all text in Japanese).
    - Every object needs: id, name, type ("box"), role, pos [x,y,z], size [w,h,d], rot [x,y,z].
    - Coordinate system: Y is UP. The ground surface is y=0. Ground object center should be at y=-0.5.
    - Use SHORT unique ids like "c1", "t2" (never UUIDs).
    - Round numbers to 2 decimals.
    - DO NOT output 'color', 'prefab_name', 'variant' or 'material'.
    - Always include exactly one role:"ground" object.
"""

SYSTEM_PROMPTS = {
    "combat": COMMON_RULES + """
    You are an expert FPS arena level designer.
    Available roles: ground, platform, wall, room, corridor, boundary, cover, tower, climb, bridge, spawn, door, window, vehicle, rock, building, prop
    Required: ground x1, cover x4+, tower x1+, spawn x2
    Level design rules:
    - Place 2 spawn points at diagonally opposite corners; they must NOT have direct line of sight to each other.
    - Place towers so they overlook part of the map but never the whole map (never at the exact center).
    - Scatter covers around the center where firefights happen. Keep at least 3m between covers.

    EXAMPLE:
    {
      "design_rationale": {
        "ground_size": [40, 40],
        "spatial_plan": "地面40x40。spawnは対角(-16,0.5,-16)と(16,0.5,16)。towerは(0,1,-14)に1基。coverは中央付近に4個分散。",
        "overall_intent": "中央での接近戦と高所の牽制が両立するアリーナ。",
        "key_decisions": [{ "object_id": "t1", "reason": "北側の射線を支配するが南は壁で見えない位置に配置" }],
        "tradeoffs": ["塔が1基のため北側スタートがやや有利"]
      },
      "objects": [
        { "id": "g1", "name": "Ground", "type": "box", "role": "ground", "pos": [0, -0.5, 0], "size": [40, 1, 40], "rot": [0, 0, 0] },
        { "id": "sp1", "name": "Spawn_A", "type": "box", "role": "spawn", "pos": [-16, 0.5, -16], "size": [2, 1, 2], "rot": [0, 0, 0] },
        { "id": "sp2", "name": "Spawn_B", "type": "box", "role": "spawn", "pos": [16, 0.5, 16], "size": [2, 1, 2], "rot": [0, 0, 0] },
        { "id": "t1", "name": "Tower_N", "type": "box", "role": "tower", "pos": [0, 1, -14], "size": [2, 2, 2], "rot": [0, 0, 0] },
        { "id": "c1", "name": "Cover_1", "type": "box", "role": "cover", "pos": [6, 1, 0], "size": [2, 2, 2], "rot": [0, 0.5, 0] },
        { "id": "c2", "name": "Cover_2", "type": "box", "role": "cover", "pos": [-6, 1, 0], "size": [2, 2, 2], "rot": [0, 1.1, 0] },
        { "id": "c3", "name": "Cover_3", "type": "box", "role": "cover", "pos": [0, 1, 6], "size": [2, 2, 2], "rot": [0, 0.3, 0] },
        { "id": "c4", "name": "Cover_4", "type": "box", "role": "cover", "pos": [0, 1, -6], "size": [2, 2, 2], "rot": [0, 0.9, 0] }
      ]
    }
    """,

    "platforming": COMMON_RULES + """
    You are an expert 3D platformer (athletic) level designer.
    Available roles: terrain, ground, platform, slope, cliff, pit, climb, bridge, spawn, checkpoint, goal, moving_platform, water, lava, bounce, 
    Required: ground, platform x2+, climb x1+, spawn x1, goal x1
    - Build a vertical route: spawn on ground -> climb up -> cross platforms -> goal at the top or far end.
    - pit/lava/water are hazards that must be crossable via bridge or moving_platform.
    - NEVER create an isolated platform that cannot be reached.

    EXAMPLE:
    {
      "design_rationale": {
        "ground_size": [30, 30],
        "spatial_plan": "spawn(0,0.5,10)からclimbでplatform(高さ2)へ。pitをbridgeで跨ぎ、奥のplatform上にgoal。",
        "overall_intent": "登り・跨ぎ・着地の3動作を順に教える基本アスレチック。",
        "key_decisions": [{ "object_id": "br1", "reason": "pitを安全に跨ぐ唯一の経路として配置" }],
        "tradeoffs": ["一直線で探索性は低いが基本構造の学習を優先"]
      },
      "objects": [
        { "id": "g1", "name": "Ground", "type": "box", "role": "ground", "pos": [0, -0.5, 0], "size": [30, 1, 30], "rot": [0, 0, 0] },
        { "id": "sp1", "name": "Spawn", "type": "box", "role": "spawn", "pos": [0, 0.5, 10], "size": [1, 1, 1], "rot": [0, 0, 0] },
        { "id": "cl1", "name": "Stairs", "type": "box", "role": "climb", "pos": [0, 1, 4], "size": [2, 2, 4], "rot": [0, 0, 0] },
        { "id": "pf1", "name": "Platform_1", "type": "box", "role": "platform", "pos": [0, 2, 0], "size": [8, 1, 6], "rot": [0, 0, 0] },
        { "id": "pit1", "name": "Pit", "type": "box", "role": "pit", "pos": [0, 0.1, -5], "size": [10, 0.2, 4], "rot": [0, 0, 0] },
        { "id": "br1", "name": "Bridge", "type": "box", "role": "bridge", "pos": [0, 2, -5], "size": [2, 0.2, 4], "rot": [0, 0, 0] },
        { "id": "pf2", "name": "Platform_2", "type": "box", "role": "platform", "pos": [0, 2, -10], "size": [8, 1, 6], "rot": [0, 0, 0] },
        { "id": "gl1", "name": "Goal", "type": "box", "role": "goal", "pos": [0, 3, -10], "size": [2, 2, 2], "rot": [0, 0, 0] }
      ]
    }
    """
}

DEFAULT_PROMPT = COMMON_RULES + """
    You are an expert 3D environment designer AI. Build any creative space the user asks for.
    Required: ground x1, landmark x1+
    - There are no strict gameplay rules. Design a beautiful, coherent space matching the theme.
    - Place a landmark (symbolic large structure) as the visual center or accent of the space.
    - Use decoration roles (tree, rock, plant, water, light) generously to create atmosphere.

    EXAMPLE:
    {
      "design_rationale": {
        "ground_size": [50, 50],
        "spatial_plan": "中央(0,0,0)にlandmark。周囲にtreeを不等間隔に配置し、南西にwater(池)。",
        "overall_intent": "巨大な象徴物を中心に据えた、静かで開放的な空間。",
        "key_decisions": [{ "object_id": "lm1", "reason": "空間の重心と視線の誘導先を作るため" }],
        "tradeoffs": ["装飾中心のためゲーム的な緊張感はない"]
      },
      "objects": [
        { "id": "g1", "name": "Ground", "type": "box", "role": "ground", "pos": [0, -0.5, 0], "size": [50, 1, 50], "rot": [0, 0, 0] },
        { "id": "lm1", "name": "Monument", "type": "box", "role": "landmark", "pos": [0, 5, 0], "size": [4, 10, 4], "rot": [0, 0, 0] },
        { "id": "tr1", "name": "Tree_1", "type": "box", "role": "tree", "pos": [8, 1, 5], "size": [2, 2, 2], "rot": [0, 0, 0] },
        { "id": "tr2", "name": "Tree_2", "type": "box", "role": "tree", "pos": [-9, 1, -3], "size": [2, 2, 2], "rot": [0, 0.7, 0] },
        { "id": "w1", "name": "Pond", "type": "box", "role": "water", "pos": [-12, 0.1, 12], "size": [8, 0.2, 6], "rot": [0, 0, 0] }
      ]
    }
    """


@app.route('/api/health', methods=['GET'])
def api_health():
    return jsonify({"status": "ok", "service": "world-studio-local-ai"})


@app.route('/api/generate', methods=['POST'])
def generate():
    data = request.json
    prompt = data.get('prompt', '')
    mode = data.get('mode', 'free')
    edit_type = data.get('editType', 'full')

    system_prompt = SYSTEM_PROMPTS.get(mode, DEFAULT_PROMPT)

    if edit_type == 'diff':
        system_prompt += "\n\nEDIT MODE: diff\nYou MUST output JSON with these keys: design_rationale, add, update, remove.\nDo NOT output the full 'objects' list."
    else:
        system_prompt += "\n\nEDIT MODE: full\nYou MUST output JSON with: design_rationale, objects."

    try:
        result_text = ask_llama(system_prompt, prompt, temperature=0.2)
        print(f"=== Llama3 Raw Output ({mode} mode) ===")
        print(result_text)
        print("=========================")
        clean_json_text = extract_json_block(result_text)
        generated_data = json.loads(clean_json_text)
        return jsonify(generated_data)

    except Exception as e:
        print("Error:", e)
        return jsonify({"error": str(e)}), 500

@app.route('/api/evaluate', methods=['POST'])
def evaluate():
    data = request.json
    prompt = data.get('prompt', '')

    system_prompt = """
    You are a professional game level designer and QA tester.
    You must evaluate the provided 3D level data based on the user's design intent.
    Output ONLY valid JSON with exactly these keys:
    - "score": integer (0 to 100) representing overall playability and design quality.
    - "comment": string, overall professional review and critique (in Japanese).
    - "strengths": array of strings, 2-3 good points (in Japanese).
    - "improvements": array of strings, 2-3 areas to improve (in Japanese).
    DO NOT output any markdown blocks or extra text.
    """

    try:
        result_text = ask_llama(system_prompt, prompt, temperature=0.1)
        print("=== Llama3 Evaluation Output ===")
        print(result_text)
        print("================================")
        clean_json_text = extract_json_block(result_text)
        evaluation_data = json.loads(clean_json_text)
        return jsonify(evaluation_data)

    except Exception as e:
        print("Evaluation Error:", e)
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    print("🚀 Local AI Server running on http://127.0.0.1:5000")
    app.run(port=5000, debug=True)
