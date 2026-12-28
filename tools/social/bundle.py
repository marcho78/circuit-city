"""Create and verify the portable press kit from the validated asset list."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED
from sys import stdin, argv

root=Path('renders/social')
dest=root.parent/'circuit-city-social.zip'
draft=dest.with_suffix('.partial.zip')
player=stdin.buffer.read()
assert player.startswith(b'<!doctype html>') and b'4k.mp4' not in player
folder='Circuit City/'

def add(out,name,payload):
    z=ZipInfo.from_file(root/name,arcname=folder+name)
    z.external_attr=0o100644<<16
    out.writestr(z,payload,compress_type=ZIP_STORED)

def digest(stream):
    h=sha256()
    for chunk in iter(lambda:stream.read(1024*1024),b''):
        h.update(chunk)
    return h.hexdigest()

table={}
for row in (root/'SHA256SUMS').read_text().splitlines():
    code,name=row.split('  ',1)
    if name.endswith('-4k.mp4'): continue
    assert not Path(name).is_absolute() and '..' not in Path(name).parts
    table[name]=code
tags=['','-vertical'] if '--both' in argv else ['']
expected={f'circuit-city-{cut}{tag}-social.mp4' for cut in ('tour','trailer') for tag in tags}
assert {n for n in table if n.endswith('.mp4')}==expected
assert 'index.html' in table
table['index.html']=sha256(player).hexdigest()
with ZipFile(draft,'w') as archive:
    for name in table:
        if name=='index.html':
            add(archive,name,player)
        else:
            archive.write(root/name,folder+name)
    add(archive,'SHA256SUMS',''.join(f'{code}  {name}\n' for name,code in table.items()).encode())
# Unzip and read the bytes of every entry, including each MP4, before release.
with ZipFile(draft) as archive:
    assert set(archive.namelist())=={folder+n for n in [*table,'SHA256SUMS']}
    for entry in archive.read(folder+'SHA256SUMS').decode().splitlines():
        code,name=entry.split('  ',1)
        with archive.open(folder+name) as stream:
            assert digest(stream)==table[name]==code,name
draft.replace(dest)
with dest.open('rb') as result:
    check=digest(result)
dest.with_suffix('.zip.sha256').write_text(check+'  '+dest.name+'\n')
print(f'Verified {len(table)} portable files in {dest}, {dest.stat().st_size:,} bytes')
