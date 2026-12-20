"""Extend the saved script only if upstream and its safety hooks are unchanged."""
from pathlib import Path
import subprocess

source = Path('server-maintenance').read_text()
target = Path('/usr/local/sbin/server-maintenance')
if target.read_text() != source:
    raise RuntimeError('Review changes to the maintenance script first')
def insert_after(marker, addition):
    global source
    if source.count(marker) != 1:
        raise RuntimeError('Unexpected maintenance script')
    source = source.replace(marker, marker+'\n'+addition)

insert_after("    timeout 30 cscli lapi status\n    say 'Preflight passed. No packages installed and no services restarted by this check.'",
             """    trusted_root_file /usr/local/sbin/move-check
    trusted_root_file /usr/local/sbin/move-backup
    /usr/local/sbin/move-check""")
insert_after("    say 'Saving private configuration and package inventories.'",
             """    /usr/local/sbin/move-backup""")
insert_after("    RECOVERY_TIMER=\n    SUCCESS=1",
             """    # App issues must never trigger the CrowdSec rollback.
    if ! /usr/local/sbin/move-check; then
        note 'Move Together post-upgrade check failed. Review application services.'
    fi""")
Path('maintenance.new').write_text(source)
subprocess.run(['bash','-n','maintenance.new'],check=True)
