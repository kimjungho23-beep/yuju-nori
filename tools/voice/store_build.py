# 출시판 대체 녹음 만들기: docs/voice_store_manifest.json의 128개 → voice_store/g5, voice_store/f1 (구글 Cloud TTS, 키는 gkey.py가 읽어요)
#   python tools/voice/store_build.py cast   친구마다 원래 녹음(voice/f1)의 높이·음색과 가장 가까운 목소리를 골라 store_cast.json에 적어요
#   python tools/voice/store_build.py        없는 파일만 만들어요 (--force: 받아 둔 원본으로 다시 다듬기)
#   ※ 원본 voice/는 읽기만 해요. 받은 원본은 STORE_RAW 폴더(저장소 밖)에 남겨 다시 부르지 않아요
#   안내(g5)는 원래와 같은 목소리(Callirrhoe, 반음 1.5 올림), 친구(f1)는 제미나이에 저장한 목소리를 못 써서 비슷한 목소리로 골라요
import os, sys, json, base64, hashlib, subprocess, time, threading
from concurrent.futures import ThreadPoolExecutor
import numpy as np
sys.dont_write_bytecode = True; sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import gkey, shift
RAW = os.environ['STORE_RAW']; os.makedirs(RAW, exist_ok=True); FF = shift.ffmpeg(); SR = 24000
ITEMS = json.load(open(os.path.join(APP, 'docs', 'voice_store_manifest.json'), encoding='utf8'))['items']
CASTF = os.path.join(HERE, 'store_cast.json'); GUIDE = 'Callirrhoe'; HI = '안녕! 나랑 놀자!'
F = 'Achernar Aoede Autonoe Despina Erinome Gacrux Kore Laomedeia Leda Pulcherrima Sulafat Vindemiatrix Zephyr'.split()
M = 'Achird Algenib Algieba Alnilam Charon Enceladus Fenrir Iapetus Orus Puck Rasalgethi Sadachbia Sadaltager Schedar Umbriel Zubenelgenubi'.split()
used = [0, 0]; lk = threading.Lock()

def fetch(voice, text, rate=1.0):   # 받은 원본(wav) 자리. 같은 것은 다시 안 불러요
    p = os.path.join(RAW, hashlib.sha1(f'{voice}|{rate:.2f}|{text}'.encode()).hexdigest()[:16] + '.wav')
    if os.path.exists(p): return p
    body = {'input': {'text': text}, 'voice': {'languageCode': 'ko-KR', 'name': 'ko-KR-Chirp3-HD-' + voice}, 'audioConfig': {'audioEncoding': 'LINEAR16', 'sampleRateHertz': SR, 'speakingRate': round(rate, 2)}}
    for i in range(3):
        try:
            with lk: used[0] += 1; used[1] += len(text)
            b = base64.b64decode(gkey.call('text:synthesize', body)['audioContent'])
            if len(b) < 8000: raise RuntimeError('너무 짧음')
            open(p, 'wb').write(b); return p
        except (SystemExit, Exception) as e:
            if i == 2: raise RuntimeError(f'{voice} {text}: {str(e)[:200]}')
            time.sleep(2 + 4 * i)

def pcm(p):
    r = subprocess.run([FF, '-loglevel', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<i2').astype(float) / 32768

def feat(p):   # 높이(Hz), 말한 길이(초), 크기(dB), 음색
    x = pcm(p); n, h = 960, 240; fr = np.lib.stride_tricks.sliding_window_view(x, n)[::h]; e = np.sqrt((fr ** 2).mean(1)); on = np.where(e > e.max() * .06)[0]
    loud = fr[e > e.max() * .25]; f0 = []
    for f in loud:
        f = (f - f.mean()) * np.hanning(n); s = np.fft.irfft(np.abs(np.fft.rfft(f, 4 * n)) ** 2)[:n]; s = s / (s[0] + 1e-12)
        a, b = SR // 600, SR // 80; k = a + int(np.argmax(s[a:b]))
        early = [j for j in range(a + 1, k) if s[j] > .88 * s[k] and s[j] >= s[j - 1] and s[j] >= s[j + 1]]
        k = early[0] if early else k
        if s[k] > .4: f0.append(SR / k)
    sp = (np.abs(np.fft.rfft(loud * np.hanning(n))) ** 2).mean(0); ed = np.geomspace(300, 9000, 15); fq = np.fft.rfftfreq(n, 1 / SR)
    tim = np.array([10 * np.log10(sp[(fq >= a) & (fq < b)].mean() + 1e-12) for a, b in zip(ed, ed[1:])])
    return dict(f0=float(np.median(f0)) if f0 else 0., dur=(on[-1] - on[0]) * h / SR, db=float(20 * np.log10(np.sqrt((loud ** 2).mean()))), tim=tim - tim.mean(), peak=float(np.abs(x).max()))

def cast():
    from scipy.optimize import linear_sum_assignment
    fc = json.load(open(os.path.join(HERE, 'friend_cast.json'), encoding='utf8'))['cast']; src = {}
    for i in ITEMS:
        if i['pack'] == 'f1': src.setdefault(i['speaker'], []).append(feat(os.path.join(APP, i['source'])))
    with ThreadPoolExecutor(4) as ex: vf = dict(zip(F + M, ex.map(lambda v: feat(fetch(v, HI)), F + M)))
    # 원래 목소리가 아이처럼 높은(250Hz 넘는) 친구는 여자 목소리에서도 골라요(남자 목소리를 많이 올리면 부자연스러워요). 올리고 내리는 폭은 반음 5까지
    out = {}; who = list(src); pool = F + M; slots = pool * 2; C = np.zeros((len(who), len(slots))); mid = {w: float(np.median([s['f0'] for s in src[w]])) for w in who}
    semi = lambda w, v: 12 * np.log2(mid[w] / vf[v]['f0'])
    for a, w in enumerate(who):
        tm = np.mean([s['tim'] for s in src[w]], 0); g = fc.get(w, {'gender': 'female'})['gender']
        for b, v in enumerate(slots):
            s = abs(semi(w, v)); C[a, b] = s * .8 + max(0, s - 5) * 2 + np.sqrt(((tm - vf[v]['tim']) ** 2).mean()) + (6 if b >= len(pool) else 0)
            if (v in F) != (g == 'female'): C[a, b] += 1 if g == 'male' and mid[w] > 250 else 40
    for a, b in zip(*linear_sum_assignment(C)):
        w, v = who[a], slots[b]; s = semi(w, v); out[w] = dict(voice=v, semi=round(float(np.clip(s, -5, 5)), 1))
        print(f"{w:9} {v:14} 원래 {mid[w]:4.0f}Hz 목소리 {vf[v]['f0']:4.0f}Hz 반음 {s:+.1f} → {out[w]['semi']:+.1f}")
    for w in out:   # 같은 목소리를 나눠 쓰는 짝이 너무 비슷하면 원래 더 낮은 친구를 반음 2 낮춰요
        for u in out:
            if w != u and out[w]['voice'] == out[u]['voice'] and mid[w] < mid[u] and abs(out[w]['semi'] - out[u]['semi']) < 1.5: out[w]['semi'] = round(out[u]['semi'] - 2, 1); print('낮춤', w, out[w])
    print('똑같은 목소리', len(out) - len({(o['voice'], o['semi']) for o in out.values()}))
    json.dump(out, open(CASTF, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=1)

def make(i, C):
    dst = os.path.join(APP, i['target'])
    if os.path.exists(dst) and '--force' not in sys.argv: return None
    try:
        assert i['target'].startswith('voice_store/') and '유주' not in i['suggested']
        os.makedirs(os.path.dirname(dst), exist_ok=True); o = feat(os.path.join(APP, i['source']))
        if i['pack'] == 'g5': raw = fetch(GUIDE, i['suggested']); semi = 1.5; cut = ''
        else:
            c = C[i['speaker']]; semi = c['semi']; raw = fetch(c['voice'], i['suggested']); a = feat(raw)
            n = lambda t: sum('가' <= q <= '힣' for q in t); want = o['dur'] * n(i['suggested']) / n(i['original'])   # 원래 친구가 말하던 빠르기로
            rate = float(np.clip(a['dur'] / want, .8, 1.3))
            if abs(rate - 1) > .08: raw = fetch(c['voice'], i['suggested'], round(rate / .05) * .05)
            cut = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,'
        a = feat(raw); gain = min(o['db'] - a['db'], -1 - 20 * np.log10(a['peak']))
        tmp = dst + '.tmp.mp3'
        subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-af', f"{cut}aresample={SR},rubberband=pitch={2 ** (semi / 12):.6f}:pitchq=quality,volume={gain:.2f}dB", '-ac', '1', '-ar', str(SR), '-b:a', '40k', tmp], check=True)
        os.replace(tmp, dst)
    except Exception as e: return i['target'], str(e)[:250]

if __name__ == '__main__':
    if sys.argv[1:2] == ['cast']: cast()
    else:
        C = json.load(open(CASTF, encoding='utf8')); only = next((a[7:].split(',') for a in sys.argv if a.startswith('--only=')), None)
        with ThreadPoolExecutor(4) as ex: bad = [x for x in ex.map(lambda i: make(i, C), [i for i in ITEMS if not only or i['speaker'] in only]) if x]
        print('있는 것', sum(os.path.exists(os.path.join(APP, i['target'])) for i in ITEMS), '/', len(ITEMS), '못 만든 것', bad)
    print('부른 횟수', used[0], '글자', used[1], '무료 한도 밖이라면 약', round(used[1] * .00003 * 1450, 1), '원')
