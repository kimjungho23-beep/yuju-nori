# 효과음 합성 도구 모음(numpy). sfx_*.py들이 불러서 써요.  저장: save('이름', 파형)  → world/sfx/이름.mp3
import os, subprocess, tempfile, wave
import numpy as np
from scipy import signal as sg
SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')); OUT = os.path.join(ROOT, 'world', 'sfx')
rng = np.random.default_rng(7)
def T(d): return np.arange(int(d * SR)) / SR
def sil(d): return np.zeros(int(d * SR))
def noise(d): return rng.standard_normal(int(d * SR))
def pink(d): n = int(d * SR); f = np.fft.rfftfreq(n, 1 / SR); x = np.fft.rfft(rng.standard_normal(n)); x /= np.maximum(f, 20) ** .5; y = np.fft.irfft(x, n); return y / np.abs(y).max()
def curve(d, pts):
    """시간에 따라 변하는 값: pts=[(0,200),(.1,900),...] (초, 값) 지수로 부드럽게 이음"""
    t = T(d); x, y = zip(*pts); y = np.array(y, float); return np.exp(np.interp(t, x, np.log(np.maximum(y, 1e-4)))) if (y > 0).all() else np.interp(t, x, y)
def env(d, a=.005, h=0, r=None, p=2.0):
    """a초 동안 커지고 h초 머물다 끝까지 사라짐(p가 클수록 빨리)"""
    t = T(d); r = d - a - h if r is None else r; e = np.where(t < a, t / max(a, 1e-5), np.where(t < a + h, 1, np.clip(1 - (t - a - h) / max(r, 1e-5), 0, 1) ** p)); return e
def osc(f, d=None, kind='sin', ph=0):
    """f: 숫자 또는 시간마다의 주파수 배열"""
    if np.isscalar(f): f = np.full(int(d * SR), float(f))
    p = 2 * np.pi * np.cumsum(f) / SR + ph
    if kind == 'sin': return np.sin(p)
    if kind == 'tri': return 2 / np.pi * np.arcsin(np.sin(p))
    if kind == 'saw':  # 배음을 더해서 매끈하게(지지직거림 없음)
        o = np.zeros_like(p); top = f.max()
        for k in range(1, int(min(40, SR / 2.2 / max(top, 20))) + 1): o += np.sin(k * p) / k
        return o * .6
    if kind == 'sq':
        o = np.zeros_like(p); top = f.max()
        for k in range(1, int(min(40, SR / 2.2 / max(top, 20))) + 1, 2): o += np.sin(k * p) / k
        return o * 1.1
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, min(f, SR * .48), 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sg.sosfilt(sg.butter(o, [a, min(b, SR * .48)], 'band', fs=SR, output='sos'), x)
def res(x, f, q=8):
    """울림 하나(공명)"""
    b, a = sg.iirpeak(f, q, fs=SR); return sg.lfilter(b, a, x)
def sweep(x, fc, q=1.0, kind='low', n=256):
    """주파수가 움직이는 필터(상태 변수 필터). fc: 배열"""
    lo = bd = 0.0; y = np.empty_like(x); g = np.tan(np.pi * np.clip(fc, 20, SR * .45) / SR); k = 1 / q
    for i in range(len(x)):
        gi = g[i]; a1 = 1 / (1 + gi * (gi + k)); v1 = a1 * (bd + gi * (x[i] - lo)); v2 = lo + gi * v1; bd = 2 * v1 - bd; lo = 2 * v2 - lo; y[i] = v2 if kind == 'low' else v1 * k if kind == 'band' else x[i] - k * v1 - v2
    return y
def mix(*p):
    """(파형, 시작초, 크기) 여러 개 섞기"""
    n = max(int(s * SR) + len(x) for x, s, g in p); o = np.zeros(n)
    for x, s, g in p: i = int(s * SR); o[i:i + len(x)] += x * g
    return o
def room(x, wet=.12, d=.35, tone=4500):
    """아주 작은 방 울림"""
    ir = noise(d) * np.exp(-T(d) * 7 / d); ir = lp(ir, tone); ir /= np.sqrt((ir ** 2).sum()); y = sg.fftconvolve(x, ir); o = np.zeros(len(y)); o[:len(x)] = x; return o + y * wet
def bell(f, d=.8, v=1, parts=((1, 1, 1), (2.76, .35, .55), (5.4, .15, .3))): return sum(np.sin(2 * np.pi * f * m * T(d)) * a * np.exp(-T(d) * 6 / (d * l)) for m, a, l in parts) * v
def loopable(x, fade=.25):
    """이어지는 소리: 끝을 처음에 겹쳐 붙여 이음매를 없앰"""
    n = int(fade * SR); w = np.sin(np.linspace(0, np.pi / 2, n)) ; y = x[:-n].copy(); y[:n] = x[:n] * w + x[-n:] * np.cos(np.linspace(0, np.pi / 2, n)); return y
def save(name, x, peak=.8, rms=None, br='96k', trim=True):
    """크기를 맞추고 mp3로 저장. 짧은 소리는 peak, 이어지는 소리는 rms(예: .12)로 맞춤"""
    x = np.asarray(x, float); x = x - x.mean() if len(x) > SR // 4 else x
    if rms is not None or not trim:
        # 루프 이음매 보존: 양쪽에 원형 패딩을 붙여 하이패스 필터 과도응답이 경계를 망가뜨리지 않게 함
        pad = min(len(x), SR // 4)
        x = hp(np.concatenate([x[-pad:], x, x[:pad]]), 35)[pad:pad + len(x)]
    else:
        x = hp(x, 35)
        mx = np.abs(x).max()
        if mx > 0:
            j = np.where(np.abs(x) > mx * .004)[0]
            if len(j): x = x[max(0, j[0] - 40):j[-1] + 400]
        ni = min(len(x), 132); no = min(len(x), 200)
        if ni: x[:ni] *= np.linspace(0, 1, ni)
        if no: x[-no:] *= np.linspace(1, 0, no)
    x = x / (np.abs(x).max() + 1e-9) * peak if rms is None else np.tanh(x / (np.sqrt((x ** 2).mean()) + 1e-9) * rms * 1.1) * .95
    os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        w = tf.name
    try:
        with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        import imageio_ffmpeg; p = os.path.join(OUT, name + '.mp3'); subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', br, '-ac', '1', p], check=True)
    finally:
        if os.path.exists(w): os.remove(w)
    return f'{name} {len(x) / SR:.2f}초 {os.path.getsize(p) // 1024}KB'
def run(jobs, only=None):
    """jobs={이름: 함수}. 여러 개를 동시에"""
    import sys; from concurrent.futures import ThreadPoolExecutor
    only = only or (sys.argv[1].split(',') if len(sys.argv) > 1 else None); names = [n for n in jobs if not only or n in only]
    def go(n):
        try: r = jobs[n](); return r if isinstance(r, str) else save(n, r)
        except Exception as e: return f'!! {n} {type(e).__name__} {e}'
    with ThreadPoolExecutor(8) as ex:
        for r in ex.map(go, names): print(r, flush=True)
