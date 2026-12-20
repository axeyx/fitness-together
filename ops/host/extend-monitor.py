"""One-time edits against the verified pre-maintenance originals."""
import ast
import os
from pathlib import Path
import runpy
import subprocess

saved = Path('/root/axeyx-before-isolation')
ops = Path('/root/axeyx-ops')
services = runpy.run_path(str(ops/'server-health'))['SERVICES']

def update(file, marker, replacement):
    p = Path(file)
    s = (saved/p.name).read_text()
    if s != p.read_text() or s.count(marker) != 1:
        raise RuntimeError('Review changes to '+file)
    result = s.replace(marker, replacement)
    if p.name == 'server-monitor':
        ast.parse(result)
    if p.name == 'server-maintenance':
        subprocess.run(['bash','-n'], input=result, text=True, check=True)
    tmp = p.with_name('.'+p.name+'.new')
    with tmp.open('x') as out:
        out.write(result)
    os.chown(tmp,0,p.stat().st_gid)
    tmp.chmod(p.stat().st_mode & 0o777)
    tmp.replace(p)

update('/usr/local/sbin/server-monitor','SERVICES = ("caddy", "crowdsec", "crowdsec-firewall-bouncer", "ssh")',
       'SERVICES = '+repr(services))
marker='    # App issues must never trigger the CrowdSec rollback.'
update('/usr/local/sbin/server-maintenance', marker, marker+'''
    for unit in hdia-php php8.4-fpm proxymed-php proxymed-mysql server-health.timer; do
        systemctl is-active --quiet "$unit" || note "Service needs review: $unit"
    done
    curl -fsS --noproxy '*' --max-time 12 --resolve hdia.axeyx.com:443:127.0.0.1 \\
        -o /dev/null https://hdia.axeyx.com/ || note 'WordPress HTTPS check failed.'
''')
marker='\timport auth\n'
update('/etc/caddy/sites/monitoring.caddy',marker,marker+(ops/'health-route.conf').read_text())
marker='  <main>\n'
update('/var/www/monitoring.axeyx.com/index.html',marker,marker+(ops/'health.html').read_text())
