# 물·목욕·바다·날씨 효과음.  python tools/world/sfx_water.py [이름,이름]  → world/sfx/이름.mp3
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *
import threading, zlib

# ── 이 파일만의 도구 ──
_L = threading.local()   # 소리마다 씨앗이 정해진 난수(몇 번을 다시 만들어도, 일부만 만들어도 같은 소리)
def R(): return _L.r
def noise(d): return R().standard_normal(int(d * SR))
def U(a, b): return R().uniform(a, b)
def LU(a, b): return float(np.exp(R().uniform(np.log(a), np.log(b))))   # 음높이는 로그로 고르게
def nrm(x, v=1.): return x / (np.abs(x).max() + 1e-9) * v
def rmsn(x, v=1.): return x / (np.sqrt((x ** 2).mean()) + 1e-9) * v
def bub(f, rise=.6, k=1., a=.0015):
    """거품 하나: 짧게 울리며 음이 올라감(진짜 물거품의 줄어드는 정도를 따름). k가 작을수록 길게 울림"""
    dm = (.043 * f + .0014 * f ** 1.5) * k; d = min(6.5 / dm, .5); t = T(d)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + rise * np.minimum(t * dm, 3.5) * .35)) / SR) * np.exp(-t * dm) * np.minimum(t / a, 1)
def tick(f=2500, d=.012, q=2.): return nrm(res(noise(d) * env(d, .0008, 0, p=4), f, q))
def drop(f): return mix((tick(min(f * 1.6, 3800), .008), 0, .16), (bub(f, .7), .004, 1))
def ring(d, ev):
    """이어지는 소리용: 끝을 넘은 알갱이는 처음으로 돌아가 이음매가 없음. ev=[(파형,초,크기)]"""
    n = int(round(d * SR)); o = np.zeros(n)
    for x, s, g in ev:
        i = int(s * SR) % n
        while len(x): m = min(len(x), n - i); o[i:i + m] += x[:m] * g; x = x[m:]; i = 0
    return o
def cn(d, pts):
    """돌고 도는 잡음: pts=[(주파수, dB)...] 모양으로 부드럽게 거른 바탕. 크기는 rms 1"""
    n = int(round(d * SR)); f = np.fft.rfftfreq(n, 1 / SR); x, y = zip(*pts)
    g = 10 ** (np.interp(np.log(np.maximum(f, 1)), np.log(x), y) / 20); g[f < 50] = 0
    return rmsn(np.fft.irfft(np.fft.rfft(R().standard_normal(n)) * g, n))
def cfilt(x, pts):
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR); a, b = zip(*pts); return np.fft.irfft(np.fft.rfft(x) * 10 ** (np.interp(np.log(np.maximum(f, 1)), np.log(a), b) / 20), n)
def wob(d, lo, hi, k=4):
    """돌고 도는 느린 출렁임(lo~hi)"""
    t = T(d); y = sum(np.sin(2 * np.pi * (i * t / d + U(0, 1))) / i ** .5 for i in range(1, k + 1)); y = (y - y.min()) / (y.max() - y.min()); return lo + (hi - lo) * y
def L(x, r=.12): return lambda n: save(n, x, rms=r)
def swell(d, a, p=2.): t = T(d); return np.where(t < a, np.sin(np.pi / 2 * t / a) ** 2, np.clip(1 - (t - a) / (d - a), 0, 1) ** p)
def bowl(x, f, q, v=.5): return x + sum(res(x, a, q) for a in f) * v

def gr(f, m=None, q=1.2):
    """마른 알갱이 하나: 음이 없는 아주 짧은 톡(눈, 모래, 빗방울)"""
    m = m or U(.003, .009); n = int(m * SR); x = R().standard_normal(n) * np.minimum(np.arange(n) / 30, 1) * np.exp(-np.arange(n) / n * 5); return nrm(bp(np.r_[x, np.zeros(200)], f / q, f * q, 1))
def cbp(d, fc, q):
    """돌고 도는 '움직이는 띠' 잡음: 두 바퀴 돌려 둘째 바퀴만 씀(이음매 없음)"""
    n = len(fc); x = np.tile(cn(d, [(60, -6), (300, 0), (3000, -6), (9000, -30)]), 2); return rmsn(sweep(x, np.tile(fc, 2), q, 'band')[n:])
def room(x, wet=.12, d=.35, tone=4500):
    """작은 방 울림(다시 만들어도 같게 이 파일의 난수로)"""
    ir = lp(noise(d) * np.exp(-T(d) * 7 / d), tone); y = sg.fftconvolve(x, ir / np.sqrt((ir ** 2).sum())) * wet; y[:len(x)] += x; return y
# ── 물방울·풍덩 ──
def splash(f, n):
    b = noise(.22) * swell(.22, .012, 3); b = nrm(sweep(b, curve(.22, [(0, 2200), (.05, 1400), (.22, 500)]), .8)); b = hp(b, 250)
    ev = [(b, 0, .34), (bub(f, 1.5, .55, .004), .035, 1), (bub(f * 1.5, 1.2, .8), .095, .4)]
    ev += [(drop(LU(900, 2400)), .08 + .3 * U(0, 1) ** 1.3, U(.08, .24)) for _ in range(n)]
    return room(mix(*ev), .08, .2, 2500)
def splashB(s, f):
    d = .7; b = nrm(hp(sweep(noise(d), curve(d, [(0, 1700), (.08, 1900), (.3, 1100), (d, 600)]), .7), 350)) * swell(d, .03, 3)
    ev = [(b, 0, .38), (bub(f, 1.3, .5, .006), .03, .9), (bub(f * 1.45, 1., .7, .004), .12, .5), (bub(f * 1.9, .9, .8), .2, .3)]
    ev += [(bub(LU(500, 1700), .5, 1), .06 + .45 * U(0, 1) ** 1.2, U(.05, .24)) for _ in range(30)]; ev += [(bub(LU(850, 2300), .35, 1.1), .3 + .74 * U(0, 1) ** .9, U(.08, .38)) for _ in range(s)]
    x = mix(*ev, (sil(1.12), 0, 0)); x = x[:int(1.12 * SR)]; return room(x * np.minimum(1, (1.12 - T(1.12)) / .12), .08, .2, 2600)
def drip(f):
    x = mix((tick(1900, .01), 0, .14), (bub(f * .8, .3, 1.6), .003, .25), (bub(f, 1.5, .5, .003), .034, 1)); return room(x, .3, .4, 3000)
def plop():
    d = .24; f = curve(d, [(0, 420), (.035, 210), (.08, 300), (.17, 780), (d, 980)]); g = np.sin(2 * np.pi * np.cumsum(f) / SR); g = (g + .18 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * env(d, .008, .05, p=1.7)
    s = nrm(lp(noise(.12) * env(.12, .004, 0, p=3), 1300))
    x = mix((s, 0, .22), (g, .01, 1), (bub(620, 1.2, .7), .29, .38), (bub(900, 1.2, .8), .37, .24), (drop(1500), .45, .14)); return room(x, .3, .35, 2200)
def flush():
    d = 2.3; t = T(d); e = np.interp(t, [0, .45, .8, 1.25, 1.7, d], [0, .6, 1, .6, .12, 0]) ** 1.3; fc = curve(d, [(0, 600), (.7, 1300), (1.2, 1000), (1.8, 550), (d, 450)])
    ev = [(rmsn(sweep(hp(hp(noise(d), 330), 330), fc, .7)) * e, 0, .12)]
    for _ in range(460): s = U(.02, 1.75); ev.append((bub(LU(420, 1600) * np.interp(s, [0, .7, 1.8], [1, 1.15, .8]), U(.3, .8), 1.1), s, U(.1, 1) ** 2 * .4 * np.interp(s, [0, .6, 1.2, 1.8], [.45, 1, .8, .3])))
    s = 1.3
    while s < 2.1: ev.append((bub(LU(260, 400), 1., .6, .006), s, np.interp(s, [1.3, 1.6, 2.1], [.3, .75, .5]))); s += U(.065, .12)   # 마지막 꾸르륵
    ev.append((bub(300, 1.7, .45, .007), 2.14, .6)); return room(mix(*ev)[:int(2.45 * SR)], .16, .25, 2000)
# ── 이어지는 물 ──
def faucet():
    d = 3.; ev = [(bub(LU(420, 2300), U(.2, .8), 1.05), U(0, d), U(.08, 1) ** 2.2) for _ in range(1900)] + [(bub(LU(260, 460), .6, .8, .005), U(0, d), U(.2, .75)) for _ in range(46)]
    b = cn(d, [(100, -26), (350, -7), (900, 0), (2000, -5), (3800, -18), (8000, -46)]) * wob(d, .8, 1.08, 14); return L(rmsn(ring(d, ev)) + b * .55)
def shower():
    d = 3.; b = cn(d, [(150, -30), (400, -8), (800, 0), (1500, -3), (2600, -12), (6000, -40)]) * wob(d, .92, 1.05, 4)
    ev = [(bub(LU(900, 2500), .35, 1.2), U(0, d), U(.1, 1) ** 1.7) for _ in range(320)]; return L(b * .8 + rmsn(ring(d, ev)) * .55, .055)
def drain():
    d = 3.2; ev = []; s = 0
    while s < d - .05: ev.append((bub(LU(240, 520), U(.4, 1.1), U(.5, .8), .006), s, U(.35, 1))); s += R().choice([U(.04, .08), U(.08, .15), U(.16, .26)], p=[.5, .38, .12])
    ev += [(bub(LU(450, 1700), .6), U(0, d), U(.1, 1) ** 2 * .6) for _ in range(420)]
    b = cn(d, [(150, -24), (400, -3), (800, 0), (1600, -10), (4000, -36)]) * wob(d, .35, 1, 9); return L(rmsn(ring(d, ev)) + b * .22, .11)
def fizz():
    d = 3.4; ev = [(bub(LU(1100, 2200), .3, 1.3), U(0, d), U(.05, 1) ** 3 * .4) for _ in range(420)]; s = 0
    while s < d - .03: ev.append((bub(LU(360, 1100), U(.3, .9), U(.7, 1.1), .003), s, U(.12, 1) ** 1.6)); s += R().exponential(.06) + .008
    return L(cfilt(rmsn(ring(d, ev)), [(200, 0), (1800, 0), (5000, -16)]), .08)
# ── 문지르기 ──
def grit(d, rate, f, q=5, jit=.25, amp=None):
    """뽀드득: 붙었다 미끄러졌다 하는 작은 알갱이가 rate(초당, 배열 가능)로 이어짐. f: 울리는 음(배열 가능)"""
    n = int(d * SR); rate = np.full(n, float(rate)) if np.isscalar(rate) else rate; f = np.full(n, float(f)) if np.isscalar(f) else f; o = np.zeros(n + SR // 4); i = 0
    while i < n:
        dm = np.pi * f[i] / q; m = min(int(5 / dm * SR), SR // 5); t = np.arange(m) / SR; g = np.sin(2 * np.pi * f[i] * U(.96, 1.04) * t) * np.exp(-t * dm) * np.minimum(t / .0006, 1)
        o[i:i + m] += g * U(.55, 1) * (1 if amp is None else amp[i]); i += max(8, int(SR / rate[i] * U(1 - jit, 1 + jit)))
    return o[:n]
def scrub():
    d = 8 / 3; ev = []
    for j in range(8):
        up = j % 2; m = .31 + U(-.02, .02); o = U(-.02, .02); g = U(.75, 1); n1 = rmsn(sweep(hp(noise(m), 350), curve(m, [(0, 700), (m / 2, 1250), (m, 800)] if up else [(0, 900), (m, 600)]), .9)) * swell(m, .15, 1.1); ev.append((n1, j / 3 + o, .2 * g))
        ev += [(bub(LU(600, 1700), .5, 1.1), j / 3 + .02 + U(0, .26), U(.05, .3)) for _ in range(16)]
        if j in (1, 4, 7): l = .1; f = curve(l, [(0, U(520, 600)), (l, U(720, 860))]); ev.append((osc(f) * swell(l, .04, 1), j / 3 + o + U(.06, .12), .2)); ev.append((osc(f * 1.12) * swell(l, .04, 1), j / 3 + o + .16, .12))
    return L(cfilt(ring(d, ev), [(200, 0), (1500, 0), (4000, -14), (10000, -40)]), .075)
def towel():
    d = 2.8; ev = []
    for j in range(8):
        m = .4 + U(-.04, .02); k = j % 2; x = rmsn(sweep(hp(noise(m), 450), curve(m, [(0, 800), (m * .5, 1500 if k else 1050), (m, 800)]), .7)) * (.25 + .75 * np.sin(np.pi * T(m) / m) ** 1.2) * np.minimum(1, np.minimum(T(m), m - T(m)) / .05); ev.append((x, j * .35 + U(-.03, .03), U(.7, 1)))
    return L(cfilt(ring(d, ev), [(300, 0), (1100, 0), (3000, -12), (8000, -40)]), .04)
def dryer():
    d = 3.; t = T(d); p = 2 * np.pi * 360 * t; w = .25 * np.sin(2 * np.pi * 4 * t / d); m = np.sin(p + w) + .35 * np.sin(2 * p + 2 * w) + .1 * np.sin(3 * p + 3 * w)
    b = cn(d, [(200, -34), (450, -8), (850, 0), (1500, -5), (2600, -18), (6000, -48)]) * wob(d, .97, 1.03, 4); return L(b * .7 + m * .3, .04)
def squeak(a, b, d1, d2):
    def one(d, pts, g):
        f = curve(d, pts); p = 2 * np.pi * np.cumsum(f) / SR; x = np.sin(p) + .22 * np.sin(2 * p) + .07 * np.sin(3 * p); return (x + lp(hp(noise(d), 300), 1200) * .08) * swell(d, .04, .9) * g
    return room(lp(mix((one(d1, [(0, a * .72), (d1 * .4, a), (d1, a * .8)], 1), 0, 1), (one(d2, [(0, b * .95), (d2, b * .72)], .4), d1 + .02, 1)), 1600), .08, .18, 1800)
def foampop():
    ev = []; s = 0
    while s < .85: ev.append((bub(LU(700, 1900), U(.8, 1.6), 1.1, .001), s, U(.3, 1) * (1 - .55 * s))); ev.append((tick(2400, .004), s, .1)); s += U(.02, .06) * (1 + 1.3 * s)
    return room(mix(*ev), .08, .15, 3000)
def blowbub():
    d = .6; b = nrm(sweep(hp(noise(d), 300), curve(d, [(0, 420), (.35, 620), (d, 460)]), 1.2)) * swell(d, .32, 1.1); ev = [(b, 0, .07)]; s = .4
    for i in range(9): ev.append((bub(LU(480, 640) * (1 + .07 * i), .5, .8, .003), s, .8 - .05 * i)); s += U(.045, .08)
    return room(mix(*ev), .14, .3, 2600)
def bubpop(f):
    return room(mix((tick(1500, .008, 1), 0, .2), (bub(f, 1.4, .6, .0015), .001, 1), (bub(f * 1.7, .5, 1), .022, .22), (bub(f * 2.3, .5, 1), .05, .1)), .2, .22, 2600)
def spout():
    d = .85; b = nrm(hp(sweep(noise(d), curve(d, [(0, 500), (.15, 1000), (.45, 1700), (d, 1000)]), .8), 300)) * swell(d, .2, 1.2)
    return room(mix((b, 0, .42), *[(bub(LU(500, 2000), .5, 1), .03 + .8 * U(0, 1), U(.1, 1) ** 2 * .5) for _ in range(150)], *[(drop(LU(1000, 2400)), U(.65, 1.05), U(.08, .28)) for _ in range(14)]), .08, .2, 2500)
def under():
    d = 3.6; ev = []; s = .05
    while s < d - .1:
        for _ in range(R().integers(3, 9)): ev.append((bub(LU(260, 620), U(.3, .9), U(.5, .8), .005), s, U(.3, 1))); s += U(.035, .1)
        s += U(.12, .38)
    ev += [(bub(LU(500, 1100), .5, .8), U(0, d), U(.05, .25)) for _ in range(70)]; b = cn(d, [(80, -4), (200, 0), (420, -8), (1000, -34), (4000, -70)]) * wob(d, .7, 1, 3); return L(cfilt(rmsn(ring(d, ev)) + .12 * b, [(200, 0), (800, 0), (2000, -12), (6000, -45)]), .1)
def wipe():
    def s(d, a, b, r): f = curve(d, [(0, a), (d, b)]) * (1 + .015 * nrm(lp(noise(d), 60))); p = 2 * np.pi * np.cumsum(f) / SR; am = .35 + .65 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, r), (d, r * 1.5)])) / SR) ** 2; return (np.sin(p) + .2 * np.sin(2 * p) + .05 * np.sin(3 * p)) * am * swell(d, .03, .8)
    return room(mix((s(.12, 600, 820, 20), 0, .75), (s(.22, 680, 1020, 18), .14, 1), (nrm(lp(hp(noise(.38), 500), 1500)) * swell(.38, .1, 1), 0, .08)), .08, .15, 2200)
# ── 땅 ──
def mud(f, k):
    a = nrm(sweep(noise(.16), curve(.16, [(0, 1300), (.04, 800), (.16, 350)]), 1)) * swell(.16, .006, 2.2); g = nrm(grit(.26, curve(.26, [(0, 38), (.26, 75)]), curve(.26, [(0, f), (.26, f * 2.3)]), 2.5, .5, swell(.26, .09, 1.1)))
    ev = [(a, 0, .75), (nrm(bp(noise(.12), 150, 360)) * swell(.12, .008, 2), 0, .5), (g, .09, .6)] + [(bub(LU(f, f * 3), .7, .9), .04 + .4 * U(0, 1), U(.08, .3)) for _ in range(k)]; return room(lp(mix(*ev), 2000), .05, .12, 1600)
def dig():
    a = nrm(sweep(hp(noise(.3), 220), curve(.3, [(0, 500), (.12, 1000), (.3, 700)]), .8)) * swell(.3, .09, 1.6); ev = [(a, 0, .8)]
    for _ in range(260): ev.append((gr(LU(600, 1700), U(.006, .014)), .03 + R().beta(2, 2.4) * .34, U(.05, .3)))
    for _ in range(230): ev.append((gr(LU(1100, 2400), .005), .36 + R().beta(1.3, 2.4) * .5, U(.03, .3) ** 1.1))
    x = room(lp(mix(*ev), 2300), .04, .1, 2000); return lambda n: save(n, x, peak=.45)
def shell():
    def c(f): return mix((bell(f, .1, 1, ((1, 1, 1), (1.52, .55, .7), (2.31, .25, .5))) * np.minimum(T(.1) / .001, 1), 0, 1), (gr(1500, .008), 0, .5))
    return room(lp(mix((c(760), 0, .8), (gr(1000), .03, .2), (gr(1200), .05, .22), (gr(1400), .07, .22), (c(1060), .1, 1), (c(980), .16, .35)), 3000), .1, .18, 2600)
def snowstep():
    d = .4; e = lambda s: np.interp(s, [0, .1, .16, .21, .3, d], [0, .8, .3, .35, 1, 0]); ev = []
    for _ in range(110): s = U(0, d); f = LU(750, 1300) * (1 + .5 * s / d); ev.append((nrm(res(gr(f, .006, 1.6), f, 4)), s, U(.1, 1) ** 1.6 * e(s)))
    for _ in range(160): s = U(0, d); ev.append((gr(LU(900, 2200), .004), s, U(.05, .4) * e(s)))
    x = room(lp(mix(*ev), 2800), .03, .08, 1800); return lambda n: save(n, x, peak=.5)
def icecrack():
    ev = [(gr(LU(900, 2600), U(.004, .012)), abs(R().normal(0, .018)), U(.3, .9)) for _ in range(26)]
    for i in range(34): s = .008 + .5 * U(0, 1) ** 1.8; ev.append((bell(LU(1300, 3600), U(.05, .17), 1, ((1, 1, 1), (1.47, .6, .7), (2.09, .35, .5))), s, U(.08, .42) * (1 - .8 * s)))
    x = room(lp(mix(*ev), 3800), .12, .25, 3500); return lambda n: save(n, x, peak=.5)
# ── 하늘 ──
def waves():
    d = 4.; u = T(d) / d; e = np.interp(u, [0, .15, .42, .6, .85, 1], [.16, .3, 1, .6, .22, .16]); w = np.hanning(12001) / np.hanning(12001).sum(); e = np.convolve(np.tile(e, 3), w, 'same')[len(e):2 * len(e)]
    lo = cn(d, [(100, -14), (250, 0), (500, -3), (1000, -13), (3000, -38)]); hi = cn(d, [(250, -30), (700, -3), (1200, 0), (2100, -9), (4000, -28), (9000, -54)]); ev = [(bub(LU(700, 1900), .5), (.42 + .45 * U(0, 1) ** 1.2) * d, U(.1, 1) ** 2) for _ in range(260)]
    return L(lo * e * .7 + hi * np.roll(e, int(.22 * SR)) ** 1.8 * .4 + rmsn(ring(d, ev)) * .1, .07)
def rain():
    d = 3.8; b = cn(d, [(120, -26), (350, -7), (800, 0), (1600, -4), (3000, -14), (7000, -40)]) * wob(d, .9, 1.06, 4); n, g = 95, 1.9
    ev = [(drop(LU(800, 2300)), U(0, d), U(.15, 1) ** 1.6) for _ in range(n)] + [(gr(LU(1000, 2000), .005), U(0, d), U(.1, .5) ** 1.5) for _ in range(260)]; return L(b * .6 + ring(d, ev) * g, .055)
def thunder():
    d = 1.7; ev = []; s = 0
    while s < 1.15: m = U(.12, .24); ev.append((nrm(lp(hp(noise(m), 120), LU(190, 320) * (1.1 - .3 * s))) * swell(m, .05, 1.6), s, U(.35, 1) * np.interp(s, [0, .35, .6, 1.15], [.15, .75, .85, .1]))); s += U(.05, .1)
    ev += [(np.sin(2 * np.pi * np.cumsum(curve(.3, [(0, 190), (.3, 140)])) / SR) * swell(.3, .03, 2), .12 + .13 * i + U(-.02, .02), .42 * g) for i, g in enumerate((.3, .5, .8, 1, .7, .5, .3, .15))]
    x = room(hp(mix(*ev, (sil(d), 0, 0)), 130), .2, .3, 600)[:int(1.6 * SR)]; return lambda n: save(n, x * np.minimum(1, (1.6 - T(1.6)) / .6), peak=.4)
def wind():
    d = 4.; a = wob(d, 0, 1, 2)
    x = cbp(d, 560 * 2 ** (a * .6), 3.) * (.4 + .6 * a); return L(cfilt(x, [(150, -40), (350, -14), (500, 0), (1200, 0), (2500, -18), (6000, -50)]), .04)
def birds():
    d = 4.; ev = []
    def ch(a, m, b, l): f = curve(l, [(0, a), (l * .4, m), (l, b)]) * .78; return osc(f) * np.sin(np.pi * np.linspace(0, 1, len(f))) ** 1.8
    for s0, f, g0, seq in ((.15, 1900, .8, 'abab'), (1.35, 1500, .6, 'ccd'), (2.2, 2150, .3, 'aaaa'), (3.0, 1750, .8, 'bdb')):
        s = s0
        for c in seq: q = {'a': (1, 1.3, .95, .085), 'b': (1.25, 1.05, 1.18, .11), 'c': (1, 1.12, 1.02, .17), 'd': (1.2, .95, 1.28, .14)}[c]; ev.append((ch(f * q[0], f * q[1], f * q[2], q[3] * U(.92, 1.08)), s, U(.6, 1) * g0)); s += q[3] + U(.045, .075)
    ir = lp(noise(.6) * np.exp(-T(.6) * 10), 2200); ir /= np.sqrt((ir ** 2).sum()); return L(ring(d, ev) * .65 + ring(d, [(sg.fftconvolve(x, ir), s, g * .6) for x, s, g in ev]), .035)
def crickets():
    d = 4.; ev = []
    for f, per, k, g0 in ((3300, 1.33, 26, 1), (3600, 2., 30, .5)):
        s = U(0, .4); e0 = s + d
        while s < e0 - per * .7:
            for j in range(k): m = .017; ev.append((osc(f * U(.995, 1.005), m) * np.sin(np.pi * T(m) / m) ** .8, s + j * .0265, g0 * U(.7, 1) * np.sin(np.pi * (j + 1.5) / (k + 2)) ** .7))
            s += per * U(.95, 1.05)
    ir = lp(noise(.5) * np.exp(-T(.5) * 11), 3800); ir /= np.sqrt((ir ** 2).sum()); return L(ring(d, ev) * .5 + ring(d, [(sg.fftconvolve(x, ir), s, g * .45) for x, s, g in ev]), .012)
J = dict(splash1=lambda: splash(430, 5), splash2=lambda: splash(540, 7), splash3=lambda: splash(350, 6), splashB1=lambda: splashB(30, 260), splashB2=lambda: splashB(38, 320),
    drip1=lambda: drip(820), drip2=lambda: drip(1080), plop=plop, flush=flush, faucet=faucet, shower=shower, drain=drain, fizz=fizz, scrub=scrub, towel=towel, dryer=dryer,
    squeak1=lambda: squeak(640, 560, .16, .13), squeak2=lambda: squeak(550, 470, .2, .13), foampop=foampop, blowbub=blowbub, bubpop1=lambda: bubpop(620), bubpop2=lambda: bubpop(820),
    spout=spout, under=under, wipe=wipe, mud1=lambda: mud(260, 8), mud2=lambda: mud(330, 12), dig=dig, shell=shell, waves=waves, rain=rain, thunder=thunder, wind=wind,
    snowstep=snowstep, icecrack=icecrack, birds=birds, crickets=crickets)
SEED = dict(shower='showerB', wind='windA', snowstep='snowstepA', dig='digA', towel='towelA', crickets='cricketsB', scrub='scrubA', rain='rainA', mud2='mudB')   # 귀로 골라 둔 씨앗
def job(n):
    def go():
        _L.r = np.random.default_rng(zlib.crc32(SEED.get(n, n).encode())); r = J[n](); return r(n) if callable(r) else save(n, r)
    return go
if __name__ == '__main__': run({n: job(n) for n in J})
