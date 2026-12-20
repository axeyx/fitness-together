"""Install once. Require unchanged originals in the root-only rollback directory."""
from pathlib import Path
import os

def install(target, marker, addition):
    original = Path(target)
    data = original.read_text()
    if data != Path(original.name).read_text() or data.count(marker) != 1:
        raise RuntimeError('Unexpected changes to '+target)
    temp = original.with_name('.'+original.name+'.move-stage')
    with temp.open('x') as out:
        out.write(data.replace(marker, marker+Path(addition).read_text()))
    os.chown(temp,original.stat().st_uid,original.stat().st_gid)
    temp.chmod(original.stat().st_mode & 0o777)
    temp.replace(original)

install('/etc/caddy/sites/monitoring.caddy','\timport auth\n','monitor-route.conf')
install('/var/www/monitoring.axeyx.com/index.html','  <main>\n','monitor.html')
