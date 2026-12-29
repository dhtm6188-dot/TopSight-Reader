"""Offline checks for files about to become public. Report paths and categories, never values."""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site-build'
PUBLIC_DOCS = {'README.md', 'README.zh-CN.md', 'README.en.md', 'COMMERCIAL.md'}
PATTERNS = {
    'credentials': r'(?i)(?:sk-|gh[pousr]_|github_pat_)[\w-]{18,}|Bearer\s+[A-Za-z0-9._-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[A-Z\d]{16}\b',
    'personal paths': r'/(?:Users|home|srv|Volumes)/[^\s"/]+/|/var/lib/[A-Za-z0-9_-]+|[A-Z]:\\Users\\',
    'private services': r'/api/(?:reader/|auth/|paperbox/)|\badmin_email\b|\bowner_uid\b|api_keys\.json|\bprice_version\b|\bprovider_request_hash\b',
    'unlisted contact': r'\b[\w.+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b',
    'credential in URL': r'https?://[^/\s]+:[^/\s]+@|[?&](?:token|api_key|key)=\w{10,}',
}
SKIP = {'.gif','.png','.mp4'}
blocks = []
def check(p, rel):
    name = rel.as_posix()
    if p.is_symlink() or not p.is_file() or p.suffix.lower() in {
        '.pdf','.sqlite','.sqlite3','.db','.key','.pem','.env','.bak','.zip','.tsreader',
        '.log','.docx','.pptx','.csv','.dat','.sql','.p12','.map'
    } or p.name.startswith('.env'):
        blocks.append((name,'unexpected file'))
        return
    if p.suffix in SKIP and rel.parts[0]=='docs':
        return
    if name in {'docs/demo-en.webp', 'docs/demo-zh.webp'}:
        # Accept only the two animated previews, without optional metadata chunks.
        data=p.read_bytes()
        if (data[:4] != b'RIFF' or data[8:16] != b'WEBPVP8X'
                or int.from_bytes(data[4:8], 'little') + 8 != len(data)
                or data[20:21] not in (b'\x02', b'\x12')
                or data[30:34] != b'ANIM' or data[44:48] != b'ANMF'):
            blocks.append((name, 'invalid animation or embedded metadata'))
        return
    try:
        text = p.read_text(encoding='utf-8')
    except UnicodeDecodeError:
        blocks.append((name,'unexpected binary'))
        return
    if name in PUBLIC_DOCS:
        # Only allow the already-published licensing inbox, in documentation.
        text=text.replace('dht6331'+'@'+'163.com','')
    for reason,pattern in PATTERNS.items():
        if re.search(pattern,text):
            blocks.append((name,reason))

if __name__ == '__main__':
    tracked=subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0')
    for item in filter(None,tracked):
        check(ROOT/item,Path(item))
    if not (SITE/'index.html').is_file():
        raise SystemExit('Run python build_pages.py first.')
    for path in SITE.rglob('*'):
        rel=path.relative_to(SITE)
        if rel.parts[0]=='vendor':
            # Installed only from pinned, digest-verified packages in a fresh build.
            continue
        if not path.is_dir():
            check(path,rel)
    if blocks:
        for name,reason in blocks:
            print(reason,name)
        raise SystemExit(1)
    print('PASS source and site privacy checks')
