"""Bounded, one-model Claude request; proposed code is never executed here."""
import json
import pathlib
import re
import shutil
import subprocess
import sys

specs = {
    'timber_market_stall': '木の柱・梁・布の日よけ・カウンター・棚・商品箱がある市場の屋台。幅約3m、奥行2.2m、高さ2.8m。',
    'stone_courtyard_fountain': '中央が実際にくぼんだ水盤、低い縁、中央の彫刻的な台柱と皿、足元の段差を備える石の噴水。直径約3m、高さ約2.2m。',
    'curved_public_shelter': '曲がった屋根の輪郭、支持柱、横梁、背面の部分的なスクリーンを持つ現代的な庇。幅約4m、奥行2.3m、高さ2.8m。',
}
identifier = sys.argv[1] if len(sys.argv) == 2 else ''
if identifier not in specs:
    raise SystemExit('Specify one of the three model IDs.')
root = pathlib.Path(__file__).resolve().parents[1]
work = root / 'output' / 'claude-model-expansion' / 'parts' / identifier
work.mkdir(parents=True, exist_ok=True)
prompt = f'''日本語で回答。3Dエディタ用の独自モデルを1つ制作してください。
ID: {identifier}。形状: {specs[identifier]}
外部モデル・画像・ネットワーク・プロセス起動・eval・環境変数・秘密情報の読取は禁止。完成ステージではなく再利用する1つの3Dモデル。
ツールはありません。実行可能なES Module全体を返す。three、three/addons/exporters/GLTFExporter.js、node:fs/promises、node:cryptoのみimport可能。
形を複数部材から制作。箱1個へ名前を付けた代用は禁止。木・石・布・金属をMeshStandardMaterialの色とroughness/metalnessで区別。三角形12000以下、材質10以下。単位m、Y-up、正面+Z、全体XZ中心0、最低Y=0へ移動してから書き出す。
GLTFExporter(binary:true)とNode用FileReader.readAsArrayBufferアダプタを使う。ファイルは自身と同じ場所のnew URL('./{identifier}.glb',import.meta.url)とnew URL('./manifest.json',import.meta.url)だけに書く。
manifestは{{models:[{{id:'{identifier}',label,description,aliases,role:'prop',category,family,path:'{identifier}.glb',size:[幅,高さ,奥行],bounds:{{min:[x,y,z],max:[x,y,z]}},triangles,materials,sha256,scale:1,frontYaw:0,source:'Claude Codeによる独自形状制作',license:{{type:'project-original',externalAssets:false}}}}]}}。
実際のBox3寸法、三角形数、材質数、GLBバイトのsha256を計算して記録。コードは共通関数とループで80〜150行程度にまとめる。形状の細部を省略しない。未実行をnotesに明記する。
最終回答は {json.dumps({'generator': 'ES Module全体', 'notes': '説明と未実行'}, ensure_ascii=False)} のJSONだけ。実行結果を捏造しない。
'''
(work / 'request.txt').write_text(prompt, encoding='utf-8')
status_file = work / 'status.json'
def status(value, **extra):
    status_file.write_text(json.dumps({'status': value, 'model': identifier, 'codeExecuted': False, **extra}, ensure_ascii=False, indent=2), encoding='utf-8')
status('request_running')
args = [shutil.which('claude'), '--print', '--tools', '', '--permission-mode', 'dontAsk', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
        '--no-chrome', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json', '--max-turns', '1', '--effort', 'low']
try:
    response = subprocess.run(args, input=prompt, text=True, encoding='utf-8', capture_output=True, timeout=120, cwd=work)
except subprocess.TimeoutExpired:
    status('request_timed_out')
    raise SystemExit(f'{identifier}: request timed out; no code executed.')
try:
    data = json.loads(response.stdout)
    if response.returncode or data.get('is_error'):
        raise ValueError('CLI failed')
    result = data['result'].strip()
    result = re.sub(r'^```(?:json)?\s*\n?', '', result)
    result = re.sub(r'\s*```$', '', result)
    proposal = json.loads(result)
    assert isinstance(proposal['generator'], str) and isinstance(proposal['notes'], str)
except (ValueError, KeyError, TypeError, AssertionError):
    status('invalid_or_failed_response')
    raise SystemExit(f'{identifier}: no complete generator; no code executed.')
(work / 'response-live.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
(work / 'claude-generated.mjs').write_text(proposal['generator'], encoding='utf-8')
(work / 'claude-notes.txt').write_text(proposal['notes'], encoding='utf-8')
status('generator_received_needs_review', generator='claude-generated.mjs')
print(json.dumps({'id': identifier, 'status': 'generator_received_needs_review', 'characters': len(proposal['generator'])}))
