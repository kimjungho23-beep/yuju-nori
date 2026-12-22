import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *
# 되풀이해도 편안한 소리 ② 천·눈·유리·끓는 소리.  일부만: python tools/world/sfx_soft_b.py cloth,wipe
# 소리마다 씨앗(G)을 따로 써서 언제 다시 만들어도 똑같이 나와요. 아스트라에게 들려주고 여러 안 가운데 이긴 것만 남겼어요.

# ── 재료 ──
def G(s): return np.random.default_rng(s)
def nrm(x): return x / (np.abs(x).max() + 1e-9)
def LU(r, a, b): return float(np.exp(r.uniform(np.log(a), np.log(b))))
def put(o, x, s, g=1, wrap=False):
    """o의 s초 자리에 x를 얹음. wrap이면 끝을 넘은 꼬리를 처음으로 돌림(이음매 없음)"""
    i = int(s * SR)
    if wrap: np.add.at(o, (i + np.arange(len(x))) % len(o), x * g)
    else: m = max(0, min(len(x), len(o) - i)); o[i:i + m] += x[:m] * g
def ring(fn, x): n = len(x); return fn(np.tile(x, 3))[n:2 * n]   # 이어지는 소리에 거름망을 써도 이음매가 안 생김
def loop(name, o, a, b, rms): return save(name, ring(lambda x: lp(lp(x, a), b), o), rms=rms, trim=False)
def slow(r, n, f): x = lp(r.standard_normal(n + SR), f)[SR:]; return x / x.std()
def hump(d, c=.4, p=1.5): u = T(d) / d; u = np.where(u < c, u / c * .5, .5 + (u - c) / (1 - c) * .5); return np.sin(np.pi * u) ** p
def gr(f, tau, a=.0012): t = T(tau * 6 + a * 3); return np.sin(2 * np.pi * f * t) * np.exp(-t / tau) * (1 - np.exp(-t / a)) ** 2   # 둥근 알갱이 하나
def bub(f, d=.09, up=.6, a=.004): t = T(d); return osc(f * (1 + up * (t / d) ** 1.5)) * np.minimum(t / a, 1) * np.exp(-t * 5 / d) * np.minimum((d - t) / .01, 1)
def thump(f0, f1, d, k=5): return osc(curve(d, [(0, f0), (d * .5, f1), (d, f1)])) * np.exp(-T(d) * k / d) * np.minimum(T(d) / .004, 1) * np.minimum((d - T(d)) / .01, 1)
def pof(f=150, d=.13): return mix((thump(f, f * .68, d, 6), 0, 1), (thump(f * 2.1, f * 1.5, d * .6, 6), 0, .35))
def tex(r, d, a, b, rough=28, depth=.6): n = int(d * SR); x = lp(hp(r.standard_normal(n + SR // 5), a, 2), b, 3)[SR // 5:]; x /= x.std(); return x * np.clip(1 + depth * slow(r, n, rough), 0, 3) / 3
def slip(r, d, rate, freq, jit=.12, tau=.004, a=.0012, spread=.12, shape=None):
    """붙었다 미끄러짐: 1초에 rate번 톡톡 걸리는 짧은 울림(freq). jit가 클수록 불규칙해서 진짜 같음"""
    o = sil(d + .05); s = 0.; ra = curve(d, rate); fr = curve(d, freq); e = hump(d) if shape is None else shape
    while s < d - .003:
        i = int(s * SR); f = fr[i] * np.exp(spread * r.standard_normal()); x = mix((gr(f, tau, a), 0, 1), (gr(f * 1.62, tau * .7, a), 0, .35), (gr(f * .5, tau * 1.3, a), 0, .5))
        put(o, x, s, e[i] * np.exp(.35 * r.standard_normal())); s += max(.002, (1 + jit * r.standard_normal()) / ra[i])
    return o
def cloud(r, d, n, fa, fb, ta=.002, tb=.005):
    o = sil(d + .05)
    for _ in range(n): u = r.random(); f = LU(r, fa, fb); put(o, gr(f, r.uniform(ta, tb) * (700 / f) ** .3, .0008), u * d, np.exp(.7 * r.standard_normal()) * .4 * r.choice([-1, 1]))
    return o
def soft(r, d, a, b, tilt=1):
    """고른 부드러운 띠 잡음(a~b Hz). 높은 쪽으로 갈수록 완만히 줄어듦"""
    n = int(d * SR); m = n + SR // 2; f = np.fft.rfftfreq(m, 1 / SR); X = np.fft.rfft(r.standard_normal(m)); g = (1 / (1 + (a / np.maximum(f, 1)) ** 6)) * (1 / (1 + (f / b) ** 6)) * (np.maximum(f, 50) / np.sqrt(a * b)) ** (-tilt); x = np.fft.irfft(X * g, m)[:n]; return x / x.std() * .3
def pulses(r, d, rate, jit=.35, tau=.004, a=.0008, sig=.45, shape=None):
    n = int(d * SR); o = np.zeros(n); s = r.uniform(0, .006); ra = curve(d, rate); e = hump(d) if shape is None else shape; t = T(tau * 6); k = np.exp(-t / tau) * (1 - np.exp(-t / a))
    while s < d - .002: i = min(int(s * SR), n - 1); put(o, k, s, e[i] * np.exp(sig * r.standard_normal())); s += max(.0015, (1 + jit * r.standard_normal()) / ra[i])
    return o
def crunch(r, d, lo, hi, rate, **k): return soft(r, d, lo, hi, .8) * pulses(r, d, rate, **k)   # 잘게 부스러지는 결
def swish(r, e, c0, c1, c2, lo=300, hi=2200, pk=.45, p=2.2):
    """천이 스치는 둥근 '스윽': 높이가 부드럽게 올라갔다 내려옴"""
    return nrm(sweep(soft(r, e, lo, hi, .7), curve(e, [(0, c0), (e * pk, c1), (e, c2)]), .6) * hump(e, pk, p))
def nudge(r, d, f0, f1, k=.05, parts=((1, 1), (2, .25)), jit=45):
    """손끝이 살짝 걸리며 미끄러지는 둥근 음(높이가 미세하게 흔들려 전자음 같지 않음)"""
    n = int(d * SR); f = curve(d, [(0, f0), (d * .6, f1), (d, f1 * .97)]) * (1 + k * slow(r, n, jit) * .5); return sum(g * osc(f * m) for m, g in parts) * (1 + .3 * slow(r, n, jit * 1.6)) * hump(d, .3, 1.4)
def rubber(f0, f1, d, bright=.5, a=.006, k=5):
    """고무줄을 퉁기는 둥근 소리: 높은 배음일수록 빨리 사라짐"""
    t = T(d); f = curve(d, [(0, f0), (d, f1)]); o = 0
    for m in range(1, 6): o = o + osc(f * m * (1 + .0008 * m * m)) * bright ** (m - 1) * np.exp(-t * k * (1 + .55 * (m - 1)) / d)
    return o * np.minimum(t / a, 1) * np.minimum((d - t) / .03, 1)

# ── 눈 ──
def snowrub():
    """눈 문지르기(이어짐): 뽀득 … 뽀득, 사이를 띄워서"""
    r = G(109); d = 3.4; o = sil(d)
    for k, s in enumerate([0, .46, 1.0, 1.42, 1.98, 2.4, 2.92]):
        c = (1.06, .9)[k % 2] * r.uniform(.95, 1.05); x = mix((slip(r, .07, [(0, 85), (.07, 110)], [(0, 420 * c), (.07, 500 * c)], .25, .007, .003, .15), 0, .7), (slip(r, .1, [(0, 110), (.1, 80)], [(0, 560 * c), (.1, 480 * c)], .25, .007, .003, .15), .09, 1), (crunch(r, .18, 300, 900, [(0, 80), (.18, 80)], tau=.008, a=.003), 0, .4))
        put(o, x, s, (1, .75)[k % 2] * r.uniform(.8, 1), True)
    return loop('snowrub', o, 1500, 2300, .09)
def step(alt):
    r = G(121 + alt * 50); k = 1 + .1 * alt; x = mix((slip(r, .15, [(0, 75), (.15, 120)], [(0, 560 * k), (.15, 820 * k)], .14, .0045, .0016), 0, .8), (cloud(r, .15, 45, 300, 1100), 0, .6), (thump(130, 85, .12), 0, .9)); return lp(lp(x, 1900), 2800)
def snowhit(): r = G(144); return lp(lp(mix((thump(200, 120, .1), 0, .25), (crunch(r, .24, 400, 1700, [(0, 170), (.24, 50)], tau=.005, a=.0015, shape=np.exp(-T(.24) * 13)), 0, 1)), 2400, 1), 3200)

# ── 천 ──
def cloth():
    """이불 한 번 펄럭: 둥근 결 하나 + 낮은 '폭'"""
    r = G(171); x = mix((swish(r, .4, 340, 760, 260, 260, 1150, .42), 0, .7), *[(gr(LU(r, 380, 700), r.uniform(.006, .011), .003), .36 * r.beta(2, 2.4), r.uniform(.3, 1) * .28) for _ in range(10)], (pof(180, .11), .27, .45)); return save('cloth', lp(lp(x, 1500), 2400), peak=.55)
def clothL():
    """이불·커튼 끌기(이어짐): 길고 짧은 결이 불규칙하게, 사이에 쉼"""
    r = G(192); d = 3.8; o = sil(d)
    for s, e, q in ((0, .55, 1), (.62, .42, .7), (1.3, .62, .95), (2.05, .4, .65), (2.62, .58, .9), (3.3, .4, .6)): put(o, mix((swish(r, e, 330, r.uniform(520, 640), 290, 280, 850, .45, 2), 0, .7), (nudge(r, e * .6, r.uniform(290, 330), r.uniform(340, 380), .07, ((1, 1),), 30), e * .18, .16)), s, q, True)
    return loop('clothL', o, 1300, 2000, .065)
def rustle():
    """나뭇잎·커튼 스침: 둥근 알갱이 스무 개 + 아주 옅은 결"""
    r = G(330); x = mix(*[(gr(LU(r, 360, 760), r.uniform(.006, .01), .003), .34 * u, r.uniform(.3, .9) * np.sin(np.pi * min(1, u * .75 + .2)) ** 1.5) for u in np.sort(r.beta(1.3, 1.6, 20))], (swish(r, .36, 350, 760, 300, 280, 1200, .35), 0, .3)); return save('rustle', lp(lp(x, 1500), 2500), peak=.5)
def paper():
    """도톰한 종이: 다섯 번 접히는 알갱이 뭉치"""
    r = G(301)
    def fold(f, n, sp):
        x = sil(sp + .05); [put(x, gr(LU(r, f * .6, f * 1.7), r.uniform(.0025, .006), .0008), abs(r.normal(0, sp * .4)), r.uniform(.3, 1) * r.choice([-1, 1])) for _ in range(n)]; return x
    return lp(lp(mix(*[(fold(LU(r, 450, 1100), 14, .03), s + r.uniform(-.008, .008), g) for s, g in ((.01, .6), (.05, 1), (.1, .7), (.145, .9), (.19, .4))], (tex(r, .2, 200, 800, 50) * hump(.2), 0, .3)), 1800), 2800)

# ── 유리·고무 ──
def squeakL():
    """젖은 유리 문지르기(이어짐): 뽀득, 뽀드득이 섞여 불규칙하게"""
    r = G(210); d = 3.6; o = sil(d)
    for s, f0, f1, e, g in ((0, 310, 350, .1, .8), (.16, 380, 430, .09, 1), (.74, 330, 390, .13, .9), (1.36, 300, 340, .09, .75), (1.5, 350, 390, .08, .9), (1.63, 410, 440, .1, .95), (2.3, 320, 370, .13, .9), (2.86, 340, 360, .09, .75), (3.02, 390, 420, .1, .9)):
        m = r.uniform(.96, 1.04); put(o, slip(r, e, [(0, 120), (e, 165)], [(0, f0 * m * 1.15), (e, f1 * m * 1.2)], .2, .009, .003, .07, hump(e, .35, 1.3)), s, g, True)
    return loop('squeakL', o, 1200, 2000, .085)
def wipe():
    """김 서린 유리 닦기(이어짐): 스윽스윽"""
    r = G(288); d = 3.0; o = sil(d)
    for k in range(4): up = k % 2 == 0; put(o, mix((swish(r, .36, 340, 800 if up else 650, 300, 260, 1300, .45), 0, .8), (nudge(r, .24, 330 if up else 300, 430 if up else 350, .05, ((1, 1),), 30), .06, .4)), k * .75, 1 if up else .8, True)
    return loop('wipe', o, 1500, 2300, .07)
def stretchL():
    """늘이는 동안(이어짐): 고무줄이 뚜웅 … 뚜웅"""
    o = sil(3.2)
    for k, c in enumerate((1, 1.12, 1, 1.06)): put(o, rubber(170 * c, 215 * c, .6, .5, .03, 3.5), k * .8, 1, True)
    return loop('stretchL', o, 1100, 1800, .085)
def stretch(): r = G(252); return save('stretch', lp(lp(mix((rubber(200, 285, .36, .4, .025, 3.5), 0, .9), (crunch(r, .32, 250, 800, [(0, 40), (.32, 70)], tau=.008, a=.004, shape=hump(.32, .5, 1.3)), 0, .3)), 1200), 2000), peak=.65)

# ── 물·거품·진흙 ──
def blob(r, f, d, up):
    t = T(d); w = osc(f * (1 + up * (t / d) ** 2)) * np.exp(-t * 4.5 / d) + .35 * osc(f * 1.53 * (1 + up * (t / d) ** 2)) * np.exp(-t * 9 / d); return mix((w * np.minimum(t / .006, 1) * np.minimum((d - t) / .015, 1), 0, 1), (soft(r, .05, 200, 900) * hump(.05, .2, 1.5), 0, .35))
def boil():
    """냄비(이어짐): 굵은 방울이 한두 알씩 드문드문"""
    r = G(264); d = 3.9; o = sil(d); s = 0
    while s < d - .12:
        for j in range(r.integers(1, 4)): put(o, blob(r, LU(r, 190, 330) * (1 + .12 * j), r.uniform(.09, .13), r.uniform(.1, .25)), s + j * r.uniform(.08, .12), r.uniform(.5, 1), True)
        s += r.uniform(.3, .62)
    return loop('boil', o, 1000, 1700, .09)
def foampop(): r = G(347); x = mix(*[(gr(LU(r, 320, 720) * (1 - .25 * u), r.uniform(.006, .011), .002), .36 * u, (1 - .65 * u) * r.uniform(.35, .9)) for u in np.sort(r.random(18) ** 1.15)]); return save('foampop', lp(lp(x, 1500), 2500), peak=.6)
def squel(r, d, f, rate): return nrm(sweep(slip(r, d, rate, [(0, 300), (d, 300)], .45, .006, .002, .4)[:int(d * SR)] + tex(r, d, 80, 700, 50, .8) * hump(d) * .5, curve(d, f), 3, 'band'))   # 질척
def mud1():
    r = G(363); x = mix((thump(150, 75, .14), 0, .9), (tex(r, .12, 100, 600, 60, .8) * hump(.12, .12, 1.3), 0, 1), *[(bub(LU(r, 170, 420), .07, .7), s, g) for s, g in ((.06, .6), (.1, .5), (.14, .7), (.18, .4))], (squel(r, .2, [(0, 300), (.2, 550)], [(0, 40), (.2, 90)]), .03, .5)); return lp(lp(x, 1500), 2500)
def mud2(): r = G(411); return lp(lp(mix((squel(r, .22, [(0, 220), (.14, 420), (.22, 700)], [(0, 28), (.22, 75)]), 0, 1), (bub(190, .1, .8, .01), .16, .8), (thump(120, 80, .12), 0, .6)), 1500), 2500)

if __name__ == '__main__':
    run({'snowrub': snowrub, 'snowstep': lambda: save('snowstep', step(0), peak=.7), 'snowstep1': lambda: save('snowstep1', step(0), peak=.7), 'snowstep2': lambda: save('snowstep2', step(1), peak=.7), 'snowhit': snowhit,
         'cloth': cloth, 'clothL': clothL, 'rustle': rustle, 'paper': paper, 'squeakL': squeakL, 'wipe': wipe, 'stretchL': stretchL, 'stretch': stretch, 'boil': boil, 'foampop': foampop, 'mud1': mud1, 'mud2': mud2})
