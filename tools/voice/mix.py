"""클래식 녹음의 시작 위치와 음량 계산. pip install numpy soundfile 후 python tools/voice/mix.py"""
import json
import re
from pathlib import Path

import numpy as np
import soundfile as sf


ROOT = Path(__file__).resolve().parents[2]


def profile(file):
    x, sr = sf.read(file, dtype='float32', always_2d=True)
    peak = np.max(np.abs(x))
    step = sr // 100
    frames = x[:len(x) // step * step].reshape(-1, step * x.shape[1])
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    if not len(rms) or rms.max() < .006:
        raise ValueError(f'녹음을 확인해 주세요 {file}')
    # 약한 첫 자음과 숨을 보존하고, 250ms 이상 조용할 때만 이동한다.
    first = int(np.flatnonzero(rms >= min(.01, rms.max() * .09))[0]) * 10
    start = first - 150 if first >= 250 else 0
    # 소리가 있는 부분만 비교한다. 녹음 자체를 키우거나 다시 압축하지 않는다.
    level = np.sqrt(np.mean(rms[rms > rms.max() * .12] ** 2))
    volume = min(1., .13 / level, .86 / peak)
    return [start, round(float(volume), 2)]


def build():
    data = {}
    for folder in ('voice', 'voice_store'):
        for pack in ('g5', 'f1'):
            index = 'list.js' if pack == 'g5' else 'friends.js'
            active = set(re.findall(r'\b[0-9a-f]{8}\b', (ROOT / 'voice' / index).read_text('utf8')))
            files = sorted(f for f in (ROOT / folder / pack).glob('*.mp3') if f.stem in active)
            data[f'{folder}/{pack}'] = {f.stem: profile(f) for f in files}
    target = ROOT / 'js' / 'voice_mix.js'
    with target.open('w', encoding='utf8', newline='\n') as out:
        out.write('// python tools/voice/mix.py 로 생성. 문장 번호마다 [시작 ms, 재생 음량]\n')
        out.write('window.VOICE_MIX={\n')
        for pack, table in data.items():
            out.write(f'"{pack}":{{\n')
            entries = [json.dumps({k: v}, separators=(',', ':'))[1:-1] for k, v in table.items()]
            for i in range(0, len(entries), 6):
                out.write(','.join(entries[i:i + 6]) + ',\n')
            out.write('},\n')
            print(pack, len(table), '앞 무음 조절', sum(start > 0 for start, _ in table.values()))
        out.write('};\n')


if __name__ == '__main__':
    build()
