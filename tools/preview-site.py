"""Serve only the staged public pages on loopback, using the production route rules."""
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
site = (root / 'ops/pi/movetogether.caddy').read_text()
# No upstream or live data during preview.
start = site.index('handle /api/v1/*')
end = site.index('@site {')
site = site[:start] + 'handle /api/v1/* {\n  respond 503\n }\n ' + site[end:]
site = site.replace('movetogether.axeyx.com {', 'http://127.0.0.1:19843 {', 1)
site = site.replace('import security_headers', 'bind 127.0.0.1')
site = site.replace('/var/www/movetogether.axeyx.com', '"'+str(root/'website')+'"')
site = site[:site.index('\tlog {')] + '}\n'
with tempfile.TemporaryDirectory() as work:
    config = Path(work) / 'Caddyfile'
    config.write_text('{\n admin off\n persist_config off\n}\n' + site)
    subprocess.run(['caddy', 'run', '--config', str(config)], check=True, cwd=work)
