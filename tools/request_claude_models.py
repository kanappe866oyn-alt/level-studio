"""One tool-free Claude Code request. Writes proposed code for review, never runs it."""
import json
import pathlib
import shutil
import subprocess
import re
from datetime import datetime, timezone

root = pathlib.Path(__file__).resolve().parents[1]
work = root / 'output' / 'claude-model-expansion'
executable = shutil.which('claude')
if not executable:
    raise SystemExit('Claude Code is not installed.')
auth = subprocess.run([executable, 'auth', 'status'], capture_output=True, text=True, encoding='utf-8', timeout=30)
try:
    logged_in = json.loads(auth.stdout).get('loggedIn') is True
except (ValueError, AttributeError):
    logged_in = False
if not logged_in:
    print(json.dumps({'status': 'awaiting_claude_login', 'modelsCreated': False}))
    raise SystemExit(2)

arguments = [executable, '--print', '--tools', '', '--permission-mode', 'dontAsk', '--strict-mcp-config',
             '--mcp-config', json.dumps({'mcpServers': {}}), '--no-chrome', '--disable-slash-commands',
             '--no-session-persistence', '--output-format', 'json', '--max-turns', '1']
prompt = (work / 'request.txt').read_text(encoding='utf-8-sig')
prompt += '\n最終回答は {"generator":"ES Module全体", "notes":"未実行の説明"} のJSONだけ。共通の部材作成関数を再利用し、制作コードは必要十分な100〜250行程度にまとめる。形状の条件を省略せず、大量の反復コードを避ける。\n'
def save_status(status, **fields):
    (work / 'status.json').write_text(json.dumps({'status': status, 'claudeModelsCreated': False,
                                               'updatedAt': datetime.now(timezone.utc).isoformat(),
                                               'handoff': 'CLAUDE_HANDOFF.md', **fields}, ensure_ascii=False, indent=2), encoding='utf-8')

save_status('claude_request_running', requestFile='request.txt', lastKnownAuth={'loggedIn': True})
try:
    response = subprocess.run(arguments, input=prompt, capture_output=True, text=True, encoding='utf-8', timeout=180, cwd=work)
except subprocess.TimeoutExpired:
    save_status('request_timed_out', codeExecuted=False)
    raise SystemExit('Claude request timed out; no code was executed.')
except OSError:
    save_status('request_launch_failed', codeExecuted=False)
    raise SystemExit('Claude could not be started; no code was executed.')
try:
    data = json.loads(response.stdout)
except ValueError:
    save_status('invalid_response', codeExecuted=False)
    raise SystemExit('Claude did not return a structured response; no code was executed.')
if response.returncode != 0 or data.get('is_error'):
    save_status('request_failed', codeExecuted=False, exitCode=response.returncode)
    (work / 'response-live-error.json').write_text(json.dumps({'exitCode': response.returncode, 'isError': True}, indent=2), encoding='utf-8')
    raise SystemExit('Claude request failed; no code was executed.')
structured = data.get('structured_output')
if not isinstance(structured, dict):
    try:
        result = data.get('result', '').strip()
        if result.startswith('```'):
            result = re.sub(r'^```(?:json)?\s*\n?', '', result)
            result = re.sub(r'\s*```$', '', result)
        structured = json.loads(result)
    except (ValueError, TypeError):
        structured = None
if not isinstance(structured, dict) or not isinstance(structured.get('generator'), str) or not isinstance(structured.get('notes'), str):
    save_status('incomplete_response', codeExecuted=False)
    raise SystemExit('Claude returned no complete generator; no code was executed.')
(work / 'response-live.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
(work / 'claude-generated.mjs').write_text(structured['generator'], encoding='utf-8')
(work / 'claude-notes.txt').write_text(structured['notes'], encoding='utf-8')
save_status('generator_received_needs_review', generator='claude-generated.mjs', notes=structured['notes'])
print(json.dumps({'status': 'generator_received_needs_review', 'generatorCharacters': len(structured['generator']), 'modelsCreated': False}))
