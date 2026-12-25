# 친구 목소리 만들기 (v80): 친구가 직접 하는 말을 친구마다 다른 제미나이 목소리로 → voice/f1/<해시>.mp3, voice/friends.js
#   python tools/voice/friends.py .          없는 문장만 만들고 목록을 새로 써요 (이미 만든 파일은 그대로)
#     하루에 부를 수 있는 횟수(100번, 한국 시각 겨울 17시·여름 16시에 새로 시작)가 있어서, 한 번에 같은 친구의 말 여러 개를 쉼을 두고 말하게 한 뒤 조용한 곳에서 잘라요
#   python tools/voice/friends.py . --check  만든 파일을 제미나이가 받아쓰게 해서 글과 다른 것을 찾아요
#   ※ 쉼으로 자르는 자리(cut)는 자주 어긋나요. 새로 만들면 --check나 받아쓰기로 꼭 확인하기 (docs/v80.md)
#   열쇠: 바탕화면의 'Gemini key' 글 파일에서 읽어 헤더로만 보내요(절대 찍지 않기). 목소리 번호: friend_cast.json (열쇠의 프로젝트에 저장된 것)
#   해시: 친구가 정해진 말은 '친구id|문장', 누구 말인지 모르는 말(공통 친구)과 이름이 든 말은 '문장'
import numpy as np, io, wave
import sys, os, re, json, base64, glob, time, threading, subprocess, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
sys.stdout.reconfigure(encoding='utf-8')
APP = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(APP, 'voice', 'f1'); RAW = os.environ.get('FRIEND_RAW', ''); KEEP = os.environ.get('FRIEND_KEEP', '')
CFG = json.load(open(os.path.join(HERE, 'friend_cast.json'), encoding='utf-8')); CAST = CFG['cast']; MODEL = CFG['model']
src = open(os.path.join(APP, 'classic.html'), encoding='utf-8').read().replace('\r\n', '\n')
ids = [k for k in CAST if k != 'friend']
blk = lambda a: src[src.index(a):src.index('};', src.index(a))]
INTRO = dict(re.findall(r"(\w+):'([^']+)'", blk('const INTRO={')))
NAME = dict(shark='상어', penguin='펭귄', whale='고래', octo='문어', turtle='거북이', crab='꽃게', fish='물고기', dolphin='돌고래', rabbit='토끼', deer='사슴', raccoon='라쿤', tiger='호랑이', puppy='강아지',
            giraffe='기린', cat='고양이', bear='곰', panda='판다', elephant='코끼리', lion='사자', monkey='원숭이', fox='여우', squirrel='다람쥐', chick='병아리', pig='돼지', sheep='양', koala='코알라')
iya = lambda w: w + ('이야' if (ord(w[-1]) - 0xac00) % 28 else '야')
norm = lambda t: re.sub(r'\s+', ' ', re.sub(r'[~♪]', '', t)).strip()
# 친구마다 자기 목소리로 하는 말 (자주 나오는 것)
OWN = ['히히!', '음~ 좋아!', '히히히, 간지러워!', '어라? 누가 만졌지?', '으아~ 간지러워! 빙글빙글~', '유주야! 또 만났네!', '유주야, 왔구나!', '유주야! 나랑 놀자!', '히히, 장난이야!', '깜짝이야, 히히!',
       '나도 구경할래!', '같이 놀자! 나도 왔어!', '나도 숨을게!']
# 공통 친구 목소리로 하는 말 (가끔 나오는 것)
COMMON = OWN + ['재밌었어? 또 놀자!', '거품이 아직 남았어!', '물감이 아직 묻었어!', '뽀득! 깨끗해졌다!', '칙칙폭폭! 안녕!', '들켰다!', '이거 말고~ 저거 줘!', '에잇, 알았어 냠냠!', '으악, 차가워!', '히히, 잡혔다!', '선물이야!',
       '히히, 비켜줄게!', '여기야, 여기!', '깜짝이야!', '잘 잤다! 비켜 줄게!', '쿠웅! 깜짝 놀랐지?', '히히, 다시 숨을게!', '나도 빨개졌어!', '나도 주황색이 됐어!', '나도 노래졌어!', '나도 초록색이 됐어!', '나도 파래졌어!',
       '나도 보라색이 됐어!', '나도 분홍색이 됐어!', '나도 갈색이 됐어!', '어? 딸기가 어디 갔지? 히히', '어? 블루베리가 어디 갔지? 히히', '어? 오렌지가 어디 갔지? 히히', '어? 복숭아가 어디 갔지? 히히', '어? 쿠키가 어디 갔지? 히히',
       '어? 사탕이 어디 갔지? 히히', '와, 잘한다!', '여기 숨었지롱!', '우리 숨을게! 잘 봐!', '어? 까꿍! 나도 여기 숨어 있었지롱!', '까꿍! 나도 과일 좋아해!', '안녕! 반가워!', '기차에 태워 줘요!', '나는 유주야! 숨을게, 잘 봐!', '고마워요!', '히히! 간지러워요! 청진기가 차가워요!', '에취! 방울이 코에 닿았어요! 히히!']
TRAIN = ['rabbit', 'puppy', 'tiger', 'giraffe', 'raccoon', 'penguin']
L = []   # (해시에 쓰는 글, 목소리, 말할 글)
for k in ids:
    L.append((norm(INTRO[k]), k, norm(INTRO[k]))); t = f'나는 {iya(NAME[k])}! 숨을게, 잘 봐!'; L.append((t, k, t))
for k in ids[:8]: t = f'나는 {iya(NAME[k])}! 예쁘게 칠해줘서 고마워!'; L.append((t, k, t))
for t in COMMON: L.append((norm(t), 'friend', norm(t)))
for k in TRAIN: L.append((k + '|기차에 태워 줘요!', k, '기차에 태워 줘요!'))
# 도장 찍을 때 하는 몸짓 말
for k, t in dict(shark='앙앙!', penguin='뒤뚱뒤뚱!', octo='흐물흐물!', turtle='엉금엉금!', crab='싹둑싹둑!', fish='뻐끔뻐끔!', rabbit='깡충깡충!', deer='사뿐사뿐!', raccoon='킁킁!',
                 bear='쿵쿵!', panda='냠냠!', squirrel='쪼르르!', giraffe='쭈우욱!', koala='쿨쿨!').items(): L.append((k + '|' + t, k, t))
for t in ['매워! 물을 줘요!', '꿀꺽, 시원해!', '따뜻해졌어!', '아이 셔!', '달콤해!', '꺼억! 아이, 시원해!']:   # 밥 주기
    for k in ('shark', 'rabbit'): L.append((k + '|' + t, k, t))
for t in OWN:
    for k in ids: L.append((k + '|' + norm(t), k, norm(t)))
STYLE = {'히히히, 간지러워!': 'giggling, very ticklish', '으아 간지러워! 빙글빙글': 'laughing and dizzy', '히히!': 'a short happy giggle', '깜짝이야, 히히!': 'surprised, then giggling', '음 좋아!': 'content and happy', '으악, 차가워!': 'surprised by cold water, playful',
         '나도 숨을게!': 'playful, like hide and seek', '쿠웅! 깜짝 놀랐지?': 'big and teasing, not scary'}
LAUGH = re.compile('히히|간지러|깜짝|에취')   # 웃는 말이 섞이면 모델이 없는 말을 덧붙여서, 웃는 말끼리 따로 묶어요
def vhash(t):
    h = 0x811c9dc5
    u = t.encode('utf-16-le')
    for i in range(0, len(u), 2): h = ((h ^ (u[i] | u[i + 1] << 8)) * 0x01000193) & 0xffffffff
    return format(h, '08x')
def key():
    c = [p for p in glob.glob(os.path.join(os.path.expanduser('~'), 'Desktop', '*')) if re.search(r'gemini.*key', os.path.basename(p), re.I) and os.path.getsize(p) < 4000]
    if len(c) != 1: raise SystemExit('열쇠 파일을 못 찾음')
    return re.findall(r'[A-Za-z0-9_\-.]{30,}', open(c[0], encoding='utf-8-sig').read())[0]
K = [None]; gate = [0.0]; lk = threading.Lock(); stop = threading.Event(); used = [0, 0]
def call(path, body):
    if K[0] is None:
        with lk:
            if K[0] is None: K[0] = key()
    for n in range(9):
        if stop.is_set(): raise RuntimeError('멈춤')
        w = gate[0] - time.time()
        if w > 0: time.sleep(w)
        try:
            rq = urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/' + path, data=json.dumps(body).encode(), headers={'x-goog-api-key': K[0], 'Content-Type': 'application/json'})
            with urllib.request.urlopen(rq, timeout=90) as r: return json.load(r)
        except urllib.error.HTTPError as e:
            m = e.read().decode('utf-8', 'replace').replace(K[0], '***')
            if e.code == 429:
                if re.search(r'per day|PerDay|spending cap|quota', m, re.I): stop.set(); raise RuntimeError('한도 도달: ' + ' '.join(m.split())[:200])
                with lock429: gate[0] = max(gate[0], time.time() + min(60, 6 * (n + 1)))
            elif e.code < 500: raise RuntimeError(f'HTTP {e.code} ' + ' '.join(m.split())[:160])
            else: time.sleep(2 + n * 2)
        except (urllib.error.URLError, TimeoutError): time.sleep(3 + n * 2)
    raise RuntimeError('여러 번 해도 안 됨')
lock429 = threading.Lock()
def ffmpeg():
    import imageio_ffmpeg
    return imageio_ffmpeg.get_ffmpeg_exe()
FF = ffmpeg(); path = lambda h: os.path.join(OUT, h + '.mp3')
def dur(p):
    m = os.path.exists(p) and re.search(r'Duration: 00:00:([\d.]+)', subprocess.run([FF, '-i', p], capture_output=True, text=True, encoding='utf-8', errors='replace').stderr); return float(m.group(1)) if m else 0
def tempo(sec, text):   # 같은 문장의 안내 목소리(g5)보다 1.3배 넘게 길면 말을 조금 당겨요(높이는 그대로, 많아야 1.3배) — 놀이가 늘어지지 않게
    g = dur(os.path.join(APP, 'voice', 'g5', vhash(text) + '.mp3')); return min(1.3, max(1, sec / (g * 1.3))) if g else 1
def save(pcm, rate, p, text):   # 앞뒤 조용한 곳을 자르고 크기를 맞춰 저장
    os.makedirs(OUT, exist_ok=True)
    loud = np.flatnonzero(np.abs(pcm.astype(int)) > 200); k = tempo((loud[-1] - loud[0]) / rate, text) if len(loud) else 1
    b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm.astype('<i2').tobytes()); w.close(); t = p + '.tmp.mp3'
    # afade로 자음 시작 클릭을 줄이고, 짧은 감탄사는 1패스 loudnorm 펌핑 방지를 위해 주의해서 정규화
    subprocess.run([FF, '-y', '-loglevel', 'error', '-i', 'pipe:0', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,afade=t=in:d=0.008,' + (f'atempo={k:.3f},' if k > 1.02 else '') + 'loudnorm=I=-18:TP=-2,apad=pad_dur=0.1',
                    '-ar', '24000', '-ac', '1', '-b:a', '40k', t], input=b.getvalue(), check=True); os.replace(t, p)
def read(wav):
    w = wave.open(io.BytesIO(wav)); return np.frombuffer(w.readframes(w.getnframes()), '<i2'), w.getframerate()
def cut(x, rate, texts):   # 쉼에서 잘라요. 문장 안에도 쉼이 있어서, 쉼 길이와 글자 수에 맞는 말 길이를 같이 따져 가장 그럴듯한 자리를 골라요
    h = rate // 100; e = np.sqrt(np.mean(x[:len(x) // h * h].reshape(-1, h).astype(float) ** 2, axis=1)); loud = np.flatnonzero(e > max(60, e.max() * .02)); n = len(texts)
    if not len(loud): return None
    br = [(int(a), int(b)) for a, b in zip(loud, loud[1:]) if b - a > 12]; st = [int(loud[0])] + [b for _, b in br]; en = [a for a, _ in br] + [int(loud[-1])]; m = len(st)
    if m < n: return None
    gap = [s - f for f, s in zip(en, st[1:])]; syl = [len(re.findall('[가-힣]', s)) + .6 for s in texts]; talk = sum(f - s for s, f in zip(st, en)); per = talk / sum(syl)
    cost = lambda i, a, b: 2.2 * np.log(max(4, sum(en[k] - st[k] for k in range(a, b))) / (per * syl[i])) ** 2 + sum(gap[a:b - 1]) / 100 * (.6 if len(re.findall('[,!?~]', texts[i])) >= 2 else 1)
    best = {(0, 0): (0, None)}
    for i in range(n):
        for b in range(i + 1, m - (n - 1 - i) + 1):
            c = [(best[i, a][0] + cost(i, a, b) - (1.5 * min(2, gap[b - 1] / 100) if b < m else 0), a) for a in range(i, b) if (i, a) in best]
            if c: best[i + 1, b] = min(c)
    if (n, m) not in best: return None
    seg = []; b = m
    for i in range(n, 0, -1): a = best[i, b][1]; seg.append((max(0, st[a] - 4), min(len(e), en[b - 1] + 8))); b = a
    return [x[a * h:b * h] for a, b in seg[::-1]]
def make(g):   # g: 같은 목소리로 할 말 묶음
    who = g[0][1]; c = CAST[who]
    try:
        raw = RAW and len(g) == 1 and who in INTRO and g[0][2] == norm(INTRO[who]) and os.path.join(RAW, who + '.wav')
        keep = KEEP and os.path.join(KEEP, who + '_' + vhash('/'.join(j[0] for j in g)) + '.wav')   # 받은 원본(다시 자를 때 또 부르지 않게)
        if raw and os.path.exists(raw): wav = open(raw, 'rb').read()   # 들어 보고 고른 견본 그대로
        elif keep and os.path.exists(keep): wav = open(keep, 'rb').read()
        else:
            say = [{'type': 'text', 'text': t + (' <long pause> <long pause>' if i < len(g) - 1 else ''), 'annotations': [{'type': 'speech_metadata', 'style': (c['style'] + ', playful' if len(g) > 1 and LAUGH.search(g[0][2]) else STYLE.get(t, c['style'])) + ', talking to a two-year-old child, lively natural pace, not slow, reads exactly what is written, once'}]} for i, (_, _, t) in enumerate(g)]
            r = call('interactions', {'model': MODEL, 'input': [{'type': 'user_input', 'content': say}], 'response_format': {'type': 'audio'}, 'generation_config': {'speech_config': [{'voice': c['voice']}]}})
            wav = base64.b64decode([x for s in r['steps'] if s.get('type') == 'model_output' for x in s['content'] if x.get('type') == 'audio'][-1]['data'])
            if keep: open(keep, 'wb').write(wav)
            with lk: used[0] += r['usage'].get('total_output_tokens', 0); used[1] += 1
        x, rate = read(wav); parts = cut(x, rate, [j[2] for j in g])
        if not parts: return (who, f'{len(g)}개를 못 나눔', g[0][2])
        for (hk, _, t), pcm in zip(g, parts): save(pcm, rate, path(vhash(hk)), t)
        return None
    except Exception as e: return (who, g[0][2], str(e)[:220])
def write_list():
    have = sorted({vhash(h) for h, _, _ in L if os.path.exists(path(vhash(h)))})
    open(os.path.join(APP, 'voice', 'friends.js'), 'w', encoding='utf-8', newline='\n').write('// 친구 목소리 목록 (tools/voice/friends.py가 만들어요). 해시 = 문장, 또는 친구id|문장\nwindow.FRIEND_PACK=' + json.dumps({'id': 'f1', 'ext': 'mp3', 'h': ' '.join(have)}) + ';\n')
    return have
if __name__ == '__main__':
    assert len({h for h, _, _ in L}) == len(L) == len({vhash(h) for h, _, _ in L}), '겹치는 문장'
    if '--check' in sys.argv:
        clean = lambda t: re.sub(r'[^가-힣]', '', re.sub(r'히히+|하하+|헤헤+|흐흐+|호호+', '', t))
        def chk(j):
            p = path(vhash(j[0]))
            if not os.path.exists(p): return None
            try:
                r = call('models/gemini-3.8-flash:generateContent', {'contents': [{'parts': [{'inlineData': {'mimeType': 'audio/mp3', 'data': base64.b64encode(open(p, 'rb').read()).decode()}}, {'text': '들리는 한국어 말을 그대로 받아쓰세요. 받아쓴 글만 답하세요.'}]}], 'generationConfig': {'temperature': 0}})
                h = ''.join(x.get('text', '') for x in r['candidates'][0]['content'].get('parts', []))
            except Exception as e: return (j[0], '못 들음', str(e)[:80])
            return None if clean(h) == clean(j[2]) else (j[0], j[2], h.strip()[:50])
        with ThreadPoolExecutor(6) as ex: bad = [x for x in ex.map(chk, L) if x]
        print('다르게 들린 것', len(bad)); print('\n'.join(' | '.join(b) for b in bad[:60]))
    else:
        size = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--size=')), 8)); only = next((a.split('=')[1].split(',') for a in sys.argv if a.startswith('--only=')), None)
        todo = {}
        for j in L:
            if not os.path.exists(path(vhash(j[0]))) and (not only or j[1] in only): todo.setdefault((j[1], bool(LAUGH.search(j[2]))), []).append(j)
        groups = [v[i::-(-len(v) // size)] for v in todo.values() for i in range(-(-len(v) // size))]
        print('문장', len(L), '만들 것', sum(map(len, todo.values())), '묶음', len(groups), flush=True)
        with ThreadPoolExecutor(4) as ex: bad = [x for x in ex.map(make, groups) if x]
        have = write_list(); print('있는 것', len(have), '/', len(L), '부른 횟수', used[1], '못 만든 묶음', len(bad), bad[:6], '크기MB', round(sum(os.path.getsize(path(h)) for h in have) / 1e6, 1), '소리 토큰', used[0])
