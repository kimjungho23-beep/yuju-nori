"""Refresh the release manifest using only shipped, same-origin game assets."""
import json
import os
import re
import sys
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])

def hash_line(text):
    h=0x811c9dc5
    for c in text:
        h=((h ^ ord(c))*0x01000193) & 0xffffffff
    return f'{h:08x}'

def files(glob):
    return sorted(p.as_posix() for p in Path().glob(glob) if p.is_file())

# Static IDs as well as names assembled from a character or a season at runtime.
scripts=files('js/**/*.js')
source='\n'.join(Path(p).read_text(encoding='utf8') for p in scripts)
pack=Path('voice/list.js').read_text(encoding='utf8')
labels=set(re.findall(r"'([^'\n]*)'",source))
voices=[s for s in labels if re.search('[가-힣]',s) and hash_line(s) in pack]
for line in re.findall(r"(?:speak\(|tip\('[^']+',\s*)'([^']+)'",source):
    if line not in voices:
        raise SystemExit(f'No verified g5 file: {line}')
lines=['index.html','manifest.json','voice/list.js']+scripts+files('css/*.css')+files('icons/*.png')
lines+=files('assets/sfx/*.mp3')+files('chars/*.webp')
lines+=[p for p in files('music/*.mp3') if Path(p).stem in labels]
lines+=sorted('voice/g5/'+hash_line(s)+'.mp3' for s in voices)
assert len(lines)==len(set(lines))
assert all(Path(s).stat().st_size>0 for s in lines)
print(f'{len(lines)} assets, {len(voices)} Google MP3, {sum(Path(s).stat().st_size for s in lines):,} bytes')
worker=Path('sw.js')
original=worker.read_text(encoding='utf8')
blob='// BEGIN CORE\nconst CORE = '+json.dumps(lines,indent=2)+';\n// END CORE'
new=re.sub(r'// BEGIN CORE.*?// END CORE',blob,original,flags=re.S)
assert blob in new
if '--check' in sys.argv:
    assert original==new,'Run python tools/build_cache.py'
else:
    worker.write_text(new,encoding='utf8',newline='\n')
