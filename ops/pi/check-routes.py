"""Loopback-only Caddy rehearsal with throwaway accounts, separate config and no admin API."""
import base64, os, secrets, subprocess, tempfile, time, urllib.error, urllib.request
from pathlib import Path

accounts = {user:secrets.token_hex(24) for user in ('guest','axeyx')}
creds = ''
for user,password in accounts.items():
    hashed = subprocess.check_output(['caddy','hash-password'],input=password+'\n',text=True).strip()
    creds += f'  {user} {hashed}\n'
api = Path('movetogether.caddy').read_text().replace('movetogether.axeyx.com', 'http://127.0.0.1:19841', 1).replace('import security_headers','bind 127.0.0.1')
route = Path('monitor-route.conf').read_text()
config = '{\n admin off\n persist_config off\n}\n' + api + '\nhttp://127.0.0.1:19842 {\n bind 127.0.0.1\n basic_auth {\n'+creds+' }\n'+route+'}\n'
def check(port,path,expected,user=None):
    req=urllib.request.Request('http://127.0.0.1:'+str(port)+path)
    if user:
        token=base64.b64encode((user+':'+accounts[user]).encode()).decode()
        req.add_header('Authorization','Basic '+token)
    try:
        res=urllib.request.urlopen(req,timeout=5)
    except urllib.error.HTTPError as error:
        res=error
    print(path,user,res.code)
    assert res.code==expected
    if expected==200 and port==19841 and not path.startswith('/api/'):
        assert res.headers.get_content_type()=='text/html'
        assert b'Move Together' in res.read()
        assert "default-src 'none'" in res.headers['Content-Security-Policy']
    elif expected==200:
        assert res.headers.get_content_type()=='application/json'
        if user: assert 'no-store' in res.headers.get('Cache-Control','')
        else: assert res.read()==b'{"status":"ok"}'
with tempfile.TemporaryDirectory(dir='/run') as work:
    os.chmod(work,0o755)
    f=Path(work)/'Caddyfile'
    f.write_text(config)
    import grp
    os.chown(f,0,grp.getgrnam('caddy').gr_gid)
    os.chmod(f,0o640)
    with open('check.log','w') as log:
        proc=subprocess.Popen(['caddy','run','--config',str(f)],user='caddy',group='caddy',extra_groups=[],cwd=work,env={'HOME':work,'PATH':'/usr/bin'},stderr=log,stdout=log)
        try:
            time.sleep(1)
            assert proc.poll() is None
            check(19841,'/api/v1/health',200)
            check(19841,'/api/v1/me',401)
            for path in ('/', '/support', '/terms', '/privacy'):
                check(19841,path,200)
            for path in ('/.env', '/index.php', '/unknown'):
                check(19841,path,404)
            for user,expect in [(None,401),('guest',403),('axeyx',200)]:
                check(19842,'/move-queue.json',expect,user)
        finally:
            proc.terminate()
            proc.wait(timeout=5)
