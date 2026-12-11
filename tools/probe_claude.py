"""Small tool-free connection probe; never prints credentials or error bodies."""
import json
import pathlib
import shutil
import subprocess

work = pathlib.Path(__file__).resolve().parents[1] / 'output' / 'claude-model-expansion'
arguments = [shutil.which('claude'), '--print', '--tools', '', '--permission-mode', 'dontAsk',
             '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--no-chrome',
             '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json', '--max-turns', '1']
try:
    response = subprocess.run(arguments, input='Reply with exactly OK. Do not use any tools.', capture_output=True,
                              text=True, encoding='utf-8', timeout=55, cwd=work)
    try:
        data = json.loads(response.stdout)
        (work / 'connection-response.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        report = {'exitCode': response.returncode, 'isError': bool(data.get('is_error')),
                  'responseReceived': True, 'answeredOK': str(data.get('result', '')).strip().rstrip('.!') == 'OK',
                  'subtype': data.get('subtype'), 'hasResult': 'result' in data, 'keys': list(data)}
    except ValueError:
        report = {'exitCode': response.returncode, 'responseReceived': False, 'stdoutCharacters': len(response.stdout)}
except subprocess.TimeoutExpired:
    report = {'status': 'probe_timed_out', 'responseReceived': False}
(work / 'connection-check.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report))
