# 몸·만화 소리(말랑한 점토 장난감 느낌).  python tools/world/sfx_body.py [이름,이름]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *

# ── 이 파일만의 도구 ─────────────────────────────
def R(seed): return np.random.default_rng(seed)          # 소리마다 씨앗을 따로: 다시 만들어도 똑같이
def nz(d, seed): return R(seed).standard_normal(int(d * SR))
def unit(x): return x / (np.abs(x).max() + 1e-9)
def soft(x, k=1.5): return np.tanh(unit(x) * k) / np.tanh(k)
def hit(f, d, a=.002, drop=0., dt=.02):
    """둥근 두드림 하나: 음이 drop배만큼 높은 데서(음수면 낮은 데서) 내려앉음"""
    t = T(d); return osc(f * (1 + drop * np.exp(-t / dt))) * np.minimum(t / a, 1) * np.exp(-t * 6 / d)
def modal(parts, d, a=.0008):
    """나무·껍질: (주파수, 크기, 사라지는 초)"""
    t = T(d); return sum(np.sin(2 * np.pi * f * t) * g * np.exp(-t / dc) for f, g, dc in parts) * np.minimum(t / a, 1)
def form(x, fs):
    """입 모양(포먼트): (주파수, 폭, 크기)"""
    return sum(res(x, f, f / bw) * g for f, bw, g in fs)
def room(x, wet=.12, d=.35, tone=4500):
    """snd.room과 같지만 울림 씨앗을 고정(늘 같은 결과)"""
    ir = lp(nz(d, 9) * np.exp(-T(d) * 7 / d), tone); ir /= np.sqrt((ir ** 2).sum()); y = sg.fftconvolve(x, ir); y[:len(x)] = x + y[:len(x)] * wet; y[len(x):] *= wet; return y
def air(d, pts, seed, bw=.9):
    """쉬익 하지 않는 부드러운 바람: 가운데 음이 움직이는 넓은 띠"""
    c = curve(d, pts); x = pink_(d, seed); return unit(sweep(sweep(x, c * (1 + bw), .6), c * (1 - bw * .55), .6, 'high'))
def bub(f, d=.05, up=.6):
    """물거품 한 알: 짧게 올라가는 음"""
    t = T(d); return osc(f * (1 + up * t / d)) * np.sin(np.pi * np.minimum(t / d, 1) ** .45) * np.exp(-t * 3 / d)
def flaps(d, rate, seed, jit=.12, amp=.25, modes=((230, 1, .007), (470, .6, .005), (850, .25, .003))):
    """입술·살이 파르르 떨리는 소리: 떨림 한 번 = 짧게 울리는 알갱이 하나. rate: 시간마다의 초당 횟수"""
    r = R(seed); n = int(d * SR); o = np.zeros(n + SR // 10); t = 0.
    while t < d:
        g = 1 + amp * r.standard_normal(); m = modal([(f * (1 + .05 * r.standard_normal()), a, dc) for f, a, dc in modes], .05, .0012); i = int(t * SR); o[i:i + len(m)] += m * max(g, .15)
        t += (1 + jit * r.standard_normal()) / rate[min(i, n - 1)] if rate[min(i, n - 1)] > 0 else 1
    return o[:n]
def toy(f, d, v=1):
    """장난감 실로폰(둥근 채)"""
    return modal([(f, 1, d * .28), (f * 3.0, .16, d * .09), (f * 5.9, .05, d * .04)], d, .002) * v
def clap(seed, v=1):
    x = sil(.12)
    for k, s in enumerate((0, .009, .017)): i = int(s * SR); g = nz(.12 - s, seed + k); x[i:i + len(g)] += g * np.exp(-T(.12 - s)[:len(g)] / (.004 if k < 2 else .022))
    return lp(bp(x, 700, 2400), 3200) * v
def pad(x, d): return np.concatenate([x, sil(d)])

# ── 말랑한 몸 ────────────────────────────────────
def squish(seed, f, k):
    d = .17; t = T(d); w = osc(curve(d, [(0, f * .75), (.045, f * 1.25), (.09, f), (d, f * .7)]) * (1 + .03 * np.sin(2 * np.pi * 55 * t)), kind='tri')
    a = env(d, .012, .03, p=1.6); wet = mix(*[(bub(R(seed + j).uniform(350, 900), .03, .8), .008 + j * .016, .35) for j in range(k)])
    return room(mix((lp(w * a, 2600), 0, .8), (wet, 0, .6), (hit(170, .09, .004, .4), 0, .6)), .06, .15)
def pop():
    d = .11; x = osc(curve(d, [(0, 330), (.02, 620), (.05, 950), (d, 1000)])) * env(d, .002, .008, p=3)
    return room(mix((x, 0, 1), (hit(210, .08, .001, 1.2, .008), 0, .7), (lp(nz(.02, 3), 1800) * env(.02, .001, p=3), 0, .35)), .1, .2)
def whistle(pts, d, vib=.012, seed=5, br=.05, a=.03, h=None):
    t = T(d); f = curve(d, pts) * (1 + vib * np.sin(2 * np.pi * 7.5 * t)); p = 2 * np.pi * np.cumsum(f) / SR
    e = env(d, a, d * .55 if h is None else h, p=1.4); return (np.sin(p) + .12 * np.sin(2 * p) + .10 * np.sin(3 * p) + br * lp(hp(nz(d, seed), 500), 2200)) * e
def whee(): return room(whistle([(0, 480), (.1, 560), (.42, 1350), (.52, 1420)], .52), .14, .3, 3000)
def gust(d, pts, seed, peak, q=1.1):
    x = sweep(pink_(d, seed), curve(d, pts), q, 'band'); t = T(d); return x * np.where(t < peak, np.sin(np.pi / 2 * t / peak) ** 2, np.cos(np.pi / 2 * (t - peak) / (d - peak)) ** 2)
def pink_(d, seed):
    x = np.fft.rfft(nz(d, seed)); f = np.fft.rfftfreq(int(d * SR), 1 / SR); y = np.fft.irfft(x / np.maximum(f, 60) ** .5, int(d * SR)); return unit(y)
def whoosh():
    d = .42; t = T(d); e = np.where(t < .2, np.sin(np.pi / 2 * t / .2) ** 3, np.cos(np.pi / 2 * (t - .2) / (d - .2)) ** 2); return lp(air(d, [(0, 500), (.2, 1700), (d, 600)], 11) * e, 3200)
def boing():
    d = .72; t = T(d); w = np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 11), (d, 15)])) / SR) * np.minimum(t / .15, 1) * np.exp(-t * 2.2); f = curve(d, [(0, 520), (.09, 235), (.24, 430), (d, 470)]) * (1 + .13 * w)
    x = sum(np.sin(2 * np.pi * np.cumsum(f * m) / SR) * g * np.exp(-t * dc) for m, g, dc in ((1, 1, 0), (2, .5, 1), (3.01, .35, 3), (4.03, .22, 5), (5.06, .15, 7), (6.1, .1, 9)))
    return room(x * (1 + .25 * w) * env(d, .002, .06, p=1.9), .14, .3, 3500)
def hop(f): return mix((hit(f, .11, .004, .35, .018), 0, 1), (hit(f * 2.02, .05, .003), 0, .14))
def thud(): return room(mix((hit(105, .34, .003, 1.0, .03), 0, 1), (hit(210, .2, .003, .5, .025), 0, .7), (hit(330, .09, .002, .4), 0, .3), (unit(lp(nz(.16, 21), 600)) * env(.16, .002, p=3), 0, .5)), .14, .3, 1200)
def flop():
    p = []
    for s, f, g, c in ((0, 165, 1, 1300), (.13, 205, .5, 1000)): p += [(hit(f, .24, .004, .8, .03), s, g), (hit(f * 2, .12, .004, .5), s, .35 * g), (lp(air(.16, [(0, c), (.16, c * .5)], 31), 1600) * env(.16, .006, p=2.5), s, .4 * g)]
    return room(mix(*p), .1, .25, 1500)
def boop(): d = .16; f = curve(d, [(0, 420), (.05, 560), (d, 840)]); return room((osc(f) + .18 * osc(f * 2) + .06 * osc(f * 3)) * env(d, .006, .03, p=2.2), .1, .2, 2500)
def flap():
    x = lp(gust(.13, [(0, 500), (.04, 900), (.13, 300)], 41, .03, .8), 1700); y = lp(gust(.1, [(0, 350), (.1, 250)], 42, .03, .8), 1200)
    return mix((unit(x), 0, 1), (unit(y), .085, .5), (hit(150, .07, .006, .5), .005, .5))
def poof():
    d = .5; t = T(d); a = .07; x = air(d, [(0, 500), (.12, 1000), (d, 450)], 51)
    return mix((unit(lp(lp(x, 1500) * np.where(t < a, np.sin(np.pi / 2 * t / a) ** 2, np.exp(-(t - a) * 9)) * np.minimum((d - t) / .1, 1), 1800)), 0, 1), (hit(185, .12, .006, .5, .02), 0, .15))

# ── 먹기 ─────────────────────────────────────────
def crunch(d, n, seed, lo=1500, hi=4200, top=5000):
    """아삭: 크기가 제각각인 얇은 알갱이가 듬성듬성 부서짐(따로따로 들려야 진짜 같음)"""
    r = R(seed); o = sil(d + .06)
    for k in range(n):
        s = 0 if k == 0 else d * (k + r.uniform(-.4, .4)) / n; g = 1.1 if k == 0 else min(r.pareto(1.6) * .28 + .1, 1) * (1 - .55 * s / d); f = r.uniform(lo, hi); m = modal([(f, 1, r.uniform(.0008, .0025)), (f * .45, .5, .003)], .03, .0003) + .5 * nz(.03, seed * 50 + k) * np.exp(-T(.03) / .0015); i = int(s * SR); m = m[:len(o) - i]; o[i:i + len(m)] += m * g
    return hp(lp(o, top), 450)
def chomp(): return room(mix((unit(crunch(.27, 34, 61)), 0, .9), (unit(crunch(.05, 12, 62, 900, 2400)), 0, .6), (hit(300, .05, .001, .4), 0, .2)), .06, .12, 3500)
def munch(): return room(mix(*[(unit(crunch(.15, 15, 70 + k, 1100, 3000, 3800)), s, g) for k, (s, g) in enumerate(((0, .9), (.26, .75), (.52, .65)))], *[(bub(520, .04, -.3), s, .13) for s in (.17, .43, .69)]), .05, .12, 3000)
def gulp():
    a = osc(curve(.10, [(0, 210), (.10, 400)])) * env(.10, .012, .04, p=1.3); b = osc(curve(.15, [(0, 430), (.05, 260), (.15, 135)])) * env(.15, .004, .04, p=1.6); k = lp(nz(.02, 77), 1600) * env(.02, .001, p=2)
    return room(mix((np.tanh(1.8 * a), 0, .6), (unit(k), .15, .22), (np.tanh(1.8 * b), .152, 1), (hit(110, .1, .004, .5), .155, .5)), .08, .18, 1500)
def slurp():
    """쪼로로록: 빨대 끝에서 방울이 줄줄이 올라오고 마지막에 쪽"""
    d = .66; r = R(81); p = []; s = 0.; t = T(d); rt = 25
    while s < d: f = 520 * (2.6 ** (s / d)); p.append((bub(f * r.uniform(.93, 1.07), .048, .55), s, r.uniform(.6, .85) * min(1, .4 + s * 4))); s += r.uniform(.9, 1.1) / rt
    n = unit(lp(air(d, [(0, 900), (d, 1900)], 82), 2600)) * env(d, .08, .5, p=1); p += [(n, 0, .16), (osc(curve(.06, [(0, 900), (.06, 1700)])) * env(.06, .003, .01, p=2), d + .02, .7)]; return room(mix(*p), .05, .12, 3000)
def burp(seed, d, f0):
    r = R(seed); n = int(d * SR); x = np.zeros(n); t = .0; k = 0; rate = curve(d, [(0, f0 * .8), (d * .3, f0 * 1.3), (d * .75, f0 * 1.05), (d, f0 * .75)])
    while t < d - .004: x[int(t * SR)] = (1 if k % 2 else .5) * (1 + .3 * r.standard_normal()); t += (1 + .09 * r.standard_normal()) / rate[int(t * SR)]; k += 1
    pulse = np.exp(-T(.012) / .0025); g = sg.fftconvolve(np.abs(x), pulse)[:n]; x = lp(x, 3000, 1) + .10 * nz(d, seed + 1) * g * .25; t = T(d)
    a = form(x, ((420, 80, 1), (800, 100, .7), (2400, 200, .2))); b = form(x, ((760, 90, 1), (1220, 110, 1), (2650, 200, .5), (3500, 300, .25))); w = np.sin(np.pi * np.clip(t / d, 0, 1) ** .8) ** .6
    y = sweep(unit(a * (1 - w) + b * w), curve(d, [(0, 350), (.10, 2800), (d * .8, 3000), (d, 700)]), .8); return room(mix((soft(y * env(d, .03, d * .85, p=.7), 1.5), .03, 1), (bub(240, .05, .9), 0, .4)), .12, .25, 2600)
def fart(seed, d, pts, bright=1.):
    r = curve(d, pts); x = flaps(d, r, seed, .07, .22, ((210, 1, .006), (390, .9, .005), (720, .5 * bright, .003), (1250, .16 * bright, .002)))
    return room(soft(x * env(d, .012, d * .6, p=1.1), 1.5), .06, .18, 2200)
def tummy():
    d = 1.15; r = R(91); p = []; s = .02
    while s < 1.02: m = 210 + 190 * np.sin(np.pi * (s / d) * 1.6) ** 2; p.append((bub(m * r.uniform(.85, 1.25), r.uniform(.045, .08), r.uniform(.4, 1.)), s, r.uniform(.4, 1) * (.35 + .65 * np.sin(np.pi * s / d)))); s += r.uniform(.028, .058)
    return room(lp(mix(*p), 1500), .1, .2, 1200)

# ── 잠·재채기 ────────────────────────────────────
def snore():
    d1 = .75; t = T(d1); r = np.cumsum(curve(d1, [(0, 24), (.4, 33), (d1, 27)])) / SR; am = (.5 + .5 * np.cos(2 * np.pi * r)) ** 2.5
    n = pink_(d1, 101); x = form(n, ((280, 90, 1), (620, 160, .8), (1250, 300, .35))) * (.12 + am); x = lp(unit(x), 2000) * np.sin(np.pi * t / d1) ** .8
    d2 = .62; t2 = T(d2); e = np.sin(np.pi * (t2 / d2) ** .7) ** 1.2; wh = osc(curve(d2, [(0, 900), (.15, 980), (d2, 560)]) * (1 + .008 * np.sin(2 * np.pi * 6 * t2))) * e; y = lp(air(d2, [(0, 900), (d2, 500)], 103), 1500) * e
    return room(mix((unit(x), 0, .8), (unit(y), .8, .22), (wh, .8, .28)), .08, .25, 2000)
def snort():
    d = .30; t = T(d); r = np.cumsum(curve(d, [(0, 52), (d, 78)])) / SR; am = (.5 + .5 * np.cos(2 * np.pi * r)) ** 1.6; x = form(pink_(d, 111), ((480, 130, 1), (1150, 230, .8), (2100, 380, .3)))
    b = np.zeros(len(t)); b[np.where(np.diff(np.floor(r)) > 0)[0]] = 1; b = form(b, ((430, 110, 1), (1100, 200, .6))); return room(lp(unit(x) * (.35 + .65 * am) * .6 + unit(b) * .5, 2300) * np.sin(np.pi * (t / d) ** 1.3) ** .9, .06, .15, 2000)
def sneeze():
    d = .42; ch = lp(bp(nz(.13, 121), 1300, 3300), 3600) * env(.13, .006, .02, p=2.2); f = curve(d, [(0, 430), (.06, 520), (d, 250)]); v = osc(f, kind='saw') * env(d, .015, .09, p=1.8)
    v = form(v, ((370, 90, 1), (1250, 180, .4), (2300, 260, .15))); b = lp(form(pink_(d, 122), ((600, 300, 1), (1400, 500, .7))), 2200) * env(d, .02, .06, p=2.2)
    return room(mix((unit(ch), 0, .5), (unit(v), .045, .8), (unit(b), .03, .35)), .08, .2, 2500)

# ── 물건과 만화 ──────────────────────────────────
def clack(f): return room(mix((modal([(f, 1, .016), (f * 1.62, .55, .010), (f * 2.45, .2, .005), (f * .5, .35, .014)], .12), 0, 1)), .08, .15, 3000)
def slide():
    d = .6; n = lp(gust(d, [(0, 1100), (.25, 750), (d, 350)], 131, .12, 1.3), 2200); return mix((unit(n), 0, .45), (whistle([(0, 980), (.15, 820), (d, 330)], d, .006, 132, .0, .05, .15), 0, .5))
def bonk(): return room(modal([(410, 1, .04), (905, .5, .02), (1500, .16, .009)], .25, .001) + pad(hit(200, .1, .002, .5), .15), .1, .2, 2500)
def dizzy():
    p = []; ns = (0, 4, 7, 12, 7, 4)
    for k in range(13): p.append((toy(784 * 2 ** (ns[k % 6] / 12), .35), k * .068, .5 * (1 - .045 * k)))
    d = 1.05; t = T(d); w = osc(880 * (1 + .16 * np.sin(2 * np.pi * 4.9 * t)) * (1 - .12 * t / d)) * env(d, .06, .5, p=1.5); return room(mix(*p, (w, 0, .28)), .2, .5, 3500)
def grow():
    d = .62; t = T(d); f = curve(d, [(0, 250), (.15, 320), (.55, 820), (d, 860)]) * (1 + .03 * np.sin(2 * np.pi * 9 * t)); return room((osc(f) + .22 * osc(f * 2) + .08 * osc(f * 3)) * env(d, .03, .42, p=1.4), .12, .25, 2500)
def shrink():
    d = .42; t = T(d); f = curve(d, [(0, 800), (.28, 320), (d, 250)]) * (1 + .03 * np.sin(2 * np.pi * 10 * t)); return room(mix(((osc(f) + .22 * osc(f * 2) + .08 * osc(f * 3)) * env(d, .025, .2, p=1.6), 0, 1), (bub(520, .06, .8), .37, .7)), .12, .25, 2500)
def stretch():
    d = .75; r = R(141); t = T(d); o = sil(d + .06); s = .0; rate = curve(d, [(0, 34), (d, 95)]); c = curve(d, [(0, 520), (d, 1350)])
    while s < d - .02:
        i = int(s * SR); m = modal([(c[i], 1, .006), (c[i] * 1.9, .35, .003)], .035, .0012) * (1 + .3 * r.standard_normal()); o[i:i + len(m)] += m; s += (1 + .1 * r.standard_normal()) / rate[i]
    f = curve(d, [(0, 260), (.45, 420), (d, 675)]); v = (osc(f) + .3 * osc(2 * f)) ; e = env(d, .06, .55, p=1.2); return room(mix((unit(o[:len(t)]) * e, 0, .5), (v * e, 0, .42)), .06, .15, 2500)
def sparkle(): return room(mix(*[(bell(f, .55, 1, ((1, 1, 1), (2.76, .10, .35))), s, g) for f, s, g in ((1568, 0, .7), (2093, .06, .7), (2637, .12, .55), (3136, .19, .2))]), .22, .5, 4000)
def warm(f, d): t = T(d); return (np.sin(2 * np.pi * f * t + .5 * np.exp(-t * 9) * np.sin(2 * np.pi * f * t)) + .2 * np.sin(4 * np.pi * f * t) * np.exp(-t * 8)) * np.minimum(t / .012, 1) * np.exp(-t * 4.5 / d)
def heart(): return room(mix((warm(523.3, .5), 0, .8), (warm(261.6, .5), 0, .3), (warm(784, .65), .17, .8), (warm(392, .65), .17, .3)), .18, .45, 2500)
def yay():
    p = [(toy(f, .5), s, .8) for f, s in ((1046.5, 0), (1318.5, .13), (1568, .26))] + [(toy(523.3, .5), 0, .4), (toy(784, .5), .26, .45)]; p += [(unit(clap(150 + 5 * k)), s, .32) for k, s in enumerate((0, .13, .26))]; return room(mix(*p), .16, .35, 3500)
def brass(f, d, a=.02):
    t = T(d); x = osc(f * (1 + .006 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(t * 4, 1)), kind='saw'); return sweep(x, curve(d, [(0, 500), (.05, 1900), (d, 800)]), .8) * env(d, a, d * .45, p=1.6)
def tada():
    p = [(brass(f, .16), 0, .3) for f in (392, 493.9, 587.3)] + [(brass(f, .85), .2, .3) for f in (523.3, 659.3, 784)]; p += [(toy(784, .3), 0, .4), (toy(1046.5, .8), .2, .5), (toy(1568, .7), .26, .25), (toy(2093, .6), .32, .18), (hit(130, .2, .004, .5), .2, .5)]; return room(mix(*p), .15, .4, 3500)
def pick(): return mix((modal([(520, 1, .008), (1100, .3, .004)], .05), 0, .55), (osc(curve(.075, [(0, 480), (.075, 900)])) * env(.075, .006, .01, p=2), .012, .7))
def tok(f): return room(mix((modal([(f, 1, .022), (f * 2.3, .4, .010), (f * 4.1, .12, .005)], .13, .001), 0, 1), (hit(f * .45, .08, .002, .3), 0, .5)), .07, .15, 2200)
def click():
    c = lambda f, g: modal([(f, 1, .003), (f * 1.7, .45, .002), (f * .5, .4, .004)], .04, .0004) * g; return room(mix((c(2300, .6), 0, 1), (c(1750, 1), .075, 1)), .05, .1, 3500)
def bubble(): return room(mix((bub(380, .035, .6), 0, .35), (bub(470, .035, .6), .05, .45), (osc(curve(.12, [(0, 420), (.12, 1050)])) * env(.12, .004, .015, p=2.4), .105, 1)), .1, .2, 2500)
def unhappy():
    d = .56; t = T(d); f = curve(d, [(0, 330), (.12, 320), (.4, 235), (d, 205)]) * (1 + .02 * np.sin(2 * np.pi * 6 * t)); x = osc(f, kind='saw'); return room(sweep(x, curve(d, [(0, 450), (.1, 1100), (d, 380)]), 1.6) * env(d, .035, .3, p=1.4), .1, .2, 2000)
def shake():
    """귀와 털이 좌우로 펄럭펄럭 + 물방울이 튐"""
    p = []; r = R(161); s = 0.; k = 0; st, w = .078, .13
    while s < .64: t = T(w); p.append((unit(air(w, [(0, 600), (w * .4, 1250 if k % 2 else 850), (w, 500)], 170 + k)) * np.sin(np.pi * t / w) ** 2, s, .6 * (.55 + .45 * np.sin(np.pi * min(1, (s + .12) / .8))))); s += st * (1 + .4 * (s / .7) ** 2); k += 1
    x = lp(mix(*p), 1900); q = [(bub(r.uniform(900, 2000), r.uniform(.022, .04), .5), r.uniform(.08, .74), r.uniform(.12, .38)) for _ in range(24)]; return mix((x, 0, 1), *q)

if __name__ == '__main__': run({
    'squish1': lambda: squish(1, 620, 3), 'squish2': lambda: squish(12, 760, 4), 'squish3': lambda: squish(23, 520, 3), 'pop': pop, 'whee': whee, 'whoosh': whoosh, 'boing': boing,
    'hop1': lambda: hop(250), 'hop2': lambda: hop(280), 'hop3': lambda: hop(225), 'thud': thud, 'flop': flop, 'boop': boop, 'flap': flap, 'poof': poof, 'chomp': chomp, 'munch': munch, 'gulp': gulp, 'slurp': slurp,
    'burp1': lambda: burp(201, .6, 84), 'burp2': lambda: burp(208, .42, 112),
    'fart1': lambda: fart(211, .38, [(0, 95), (.1, 120), (.38, 80)]), 'fart2': lambda: fart(212, .62, [(0, 88), (.18, 108), (.42, 80), (.62, 66)], .9), 'fart3': lambda: fart(213, .3, [(0, 130), (.15, 170), (.3, 230)], 1.2),
    'tummy': tummy, 'snore': snore, 'snort': snort, 'sneeze': sneeze, 'clack1': lambda: clack(860), 'clack2': lambda: clack(1000), 'slide': slide, 'bonk': bonk, 'dizzy': dizzy, 'grow': grow, 'shrink': shrink, 'stretch': stretch,
    'sparkle': sparkle, 'heart': heart, 'yay': yay, 'tada': tada, 'pick': pick, 'tok1': lambda: tok(430), 'tok2': lambda: tok(490), 'tok3': lambda: tok(385), 'click': click, 'bubble': bubble, 'unhappy': unhappy, 'shake': shake})
