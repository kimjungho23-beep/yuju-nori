# 부엌·침실·병원·마당·무대 효과음.  python tools/world/sfx_house.py [이름,이름]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *

# ── 도구: 소리마다 씨앗을 따로 써서, 일부만 다시 만들어도 늘 같은 소리가 나와요 ──
def G(s): return np.random.default_rng(s)
def nz(r, d): return r.standard_normal(int(d * SR))
def pk(r, d):
    n = int(d * SR); f = np.fft.rfftfreq(n, 1 / SR); y = np.fft.irfft(np.fft.rfft(nz(r, d)) / np.maximum(f, 40) ** .5, n); return y / y.std() * .3
def nm(x): return x / (np.abs(x).max() + 1e-9)
def hit(parts, d, a=.0008):
    """두드린 물건: parts=[(주파수, 크기, 사라지는 시간)...]"""
    t = T(d); return sum(np.sin(2 * np.pi * f * t) * g * np.exp(-t / k) for f, g, k in parts) * (1 - np.exp(-t / a)) * np.clip((d - t) / .01, 0, 1)
def thud(f0, f1, tg, tau, d, a=.002): t = T(d); return osc(f1 + (f0 - f1) * np.exp(-t / tg)) * np.exp(-t / tau) * (1 - np.exp(-t / a)) * np.clip((d - t) / .01, 0, 1)
def burst(r, lo, hi, tau, d, a=.001):
    t = T(d + .02); x = bp(nz(r, d + .02), lo, hi)[int(.02 * SR):]; t = t[:len(x)]; return x * np.exp(-t / tau) * (1 - np.exp(-t / a)) * np.clip((d - t) / .008, 0, 1)
def put(o, x, s, g=1., wrap=False):
    i = int(s * SR)
    if wrap: np.add.at(o, (i + np.arange(len(x))) % len(o), x * g)
    else: x = x[:max(0, len(o) - i)]; o[i:i + len(x)] += x * g
def bub(f, d, rise=.5): t = T(d); return osc(f * (1 + rise * (t / d) ** 1.5)) * (1 - np.exp(-t / .003)) * np.exp(-t / d * 4) * np.clip((d - t) / .006, 0, 1)
def slow(r, d, f):
    """천천히 흔들리는 값(평균 0, 크기 1)"""
    n = int(d * SR); x = lp(r.standard_normal(n + SR), f)[SR:]; return x / (x.std() + 1e-9)
def ringf(fn, x): return fn(np.concatenate([x, x]))[len(x):]          # 고리 모양 소리에 거르개 걸기(이음매 없음)
def creaky(r, d, f, amp, modes, jit=.13, top=4200):
    """끼익: 나무가 걸렸다 풀렸다 하는 작은 튕김들(하나하나 들릴 만큼 성글게) → 나무통 울림"""
    n = int(d * SR); o = np.zeros(n + SR // 10); fc = curve(d, f); ac = curve(d, amp); p = 0.
    while p < n - 1:
        i = int(p); w = sg.windows.hann(16) * (1 + .3 * r.standard_normal()) * ac[i]; o[i:i + 16] += w
        if r.random() < .5: j = i + int(r.uniform(.002, .006) * SR); o[j:j + 16] += w * .5
        p += SR / fc[i] * max(.4, 1 + jit * r.standard_normal())
    return nm(lp(sum(res(o, m, q) * g for m, g, q in modes), top))
def add(*xs):
    o = np.zeros(max(map(len, xs)))
    for x in xs: o[:len(x)] += x
    return o
def wood(f, r, d=.16, k=1., click=.25):
    """나무: 가까이 붙은 울림 여러 개 + 짧은 딱"""
    m = [(f * a, g * r.uniform(.8, 1.2), t * k) for a, g, t in ((1, 1, .022), (1.47, .7, .016), (2.09, .75, .012), (2.71, .45, .009), (3.6, .3, .006), (.55, .4, .02))]; return add(hit(m, d, .0004), burst(r, 1000, 4000, .0025, .02, .0003) * click * 2)
def tink(f, d, k=1.): return hit([(f, 1, .22 * k), (f * 1.006, .5, .2 * k), (f * 2.32, .38, .10 * k), (f * 3.9, .12, .05 * k)], d, .0015)

# ── 부엌 ──
def fridge1():
    r = G(1); o = sil(.95); s = 0.
    while s < .13: put(o, burst(r, 500, 2200, .004, .02), s, .15 + 4 * s); s += .014 - .07 * s          # 고무 자석이 떨어지는 결
    put(o, hit([(140, 1, .05), (235, .6, .03)], .2), .13, .9); put(o, burst(r, 300, 2000, .02, .12), .13, 1.4); put(o, bp(pk(r, .4), 300, 1500) * env(.4, .05, 0, None, 2), .14, .4)
    for s, f, g in ((.24, 1180, .13), (.285, 1470, .1), (.35, 1260, .1), (.42, 1480, .06), (.50, 1190, .04)): put(o, tink(f, .15, .22), s, g); put(o, wood(f * .8, r, .08), s, g)   # 문에 든 병이 달그락
    return room(lp(o, 4200), .14, .25, 2500)
def fridge2():
    r = G(2); o = sil(.8); put(o, hit([(98, 1, .07), (160, .7, .05), (260, .4, .03)], .35, .003), .0, 1.2); put(o, burst(r, 200, 1300, .025, .15, .002), 0, 1.5); put(o, burst(r, 300, 1200, .02, .12, .004), .05, .5)
    for s, f, g in ((.03, 1520, .2), (.075, 1890, .18), (.13, 1500, .13), (.19, 1870, .07)): put(o, tink(f, .2, .3), s, g)
    return room(lp(o, 4200), .14, .25, 2000)
def sizzle():
    r = G(3); d = 3.2; o = sil(d); n = int(d * SR); b = loopable(bp(pk(r, d + .25), 1800, 6500, 1), .25)[:n]
    a = .8 + .2 * np.sin(2 * np.pi * 13 * np.arange(n) / n + 1.5 * np.sin(2 * np.pi * 3 * np.arange(n) / n))    # 지글·지글 일렁임
    for _ in range(4200): f = r.uniform(2200, 6500); s = r.uniform(0, d); put(o, burst(r, f * .7, f * 1.4, r.uniform(.0005, .0018), .009, .0002), s, np.exp(r.normal(-2.4, .7)) * a[int(s * SR) % n], True)
    for _ in range(60): put(o, bub(r.uniform(500, 1100), r.uniform(.015, .04), .7), r.uniform(0, d), r.uniform(.03, .14), True)     # 기름 방울
    return save('sizzle', ringf(lambda x: lp(x, 5200, 1), o + b * a * .5), rms=.07)
def boil():
    r = G(4); d = 3.2; o = sil(d)
    for _ in range(105):
        f = np.exp(r.uniform(np.log(210), np.log(680))); put(o, bub(f, r.uniform(.05, .12), r.uniform(.4, 1.1)), r.uniform(0, d), r.uniform(.3, 1) * (260 / f) ** .4, True)
    for _ in range(9):   # 큰 방울 뽀글
        s = r.uniform(0, d); f = r.uniform(170, 260)
        for j in range(3): put(o, bub(f * (1 + .22 * j), .1, .8), s + j * .055, 1.1, True)
    b = loopable(bp(pk(r, d + .25), 120, 500), .25)[:len(o)]
    return save('boil', ringf(lambda x: lp(x, 2600), o + b * .45), rms=.13)
def blender():
    r = G(5); d = 3.; x = d + .25; w = 1 + .006 * slow(r, x, 4)
    m = lp(osc(220 * w, kind='saw'), 1000) + .5 * lp(osc(331.5 * w, kind='saw'), 1200) + .25 * osc(882 * w)
    y = loopable(m * .6 + bp(pk(r, x), 500, 2600, 1) * .5 * (1 + .12 * slow(r, x, 8)), .25); o = np.zeros(len(y))
    for _ in range(20): put(o, wood(r.uniform(380, 640), r, .08), r.uniform(0, d), r.uniform(.1, .4), True)    # 과일 조각이 통에 톡톡
    for _ in range(34): put(o, bub(r.uniform(280, 620), .07, .9), r.uniform(0, d), r.uniform(.25, .7), True)
    return save('blender', ringf(lambda x: lp(x, 2800), y + o), rms=.09)
def pour():
    r = G(6); d = 1.15; o = sil(d + .15)
    for _ in range(210):
        s = r.uniform(0, 1) * d; f = (500 + 430 * s / d) * np.exp(r.normal(0, .38)); put(o, bub(f, r.uniform(.018, .055), r.uniform(.1, .6)), s, np.exp(r.normal(-1.1, .6)))
    e = env(d, .05, d - .2, .15, 1); b = sweep(pk(r, d), curve(d, [(0, 480), (d, 1050)]), 2, 'band') * e
    put(o, b, 0, 1.2); put(o, bub(660, .08, .6), d, .5); put(o, bub(850, .06, .6), d + .08, .35); return room(lp(o, 2800), .1, .2, 2500)
def fire():
    r = G(7); d = 1.; e = curve(d, [(0, .001), (.1, .2), (.32, 1), (.55, .75), (d, .001)]); f = curve(d, [(0, 260), (.32, 760), (.6, 620), (d, 280)])
    y = sweep(pk(r, d), f, 1.2, 'band') * (1 + .25 * slow(r, d, 12)) * 1.4 + osc(curve(d, [(0, 150), (.32, 290), (d, 170)]) * (1 + .02 * slow(r, d, 14))) * .22
    for _ in range(9): put(y, burst(r, 600, 1800, .004, .03, .001), r.uniform(.25, .8), r.uniform(.05, .15))
    return hp(lp(y * e, 1700), 130)
def freeze():
    r = G(8); o = sil(1.4); sc = [1047, 1175, 1319, 1568, 1760, 2093]
    for i in range(60): s = .7 * (i / 60) ** .8 + r.uniform(0, .02); f = r.uniform(900, 1500) * (1 + .7 * i / 60); put(o, hit([(f, 1, .010), (f * 1.71, .5, .006), (f * 2.4, .2, .004)], .06, .0004), s, r.uniform(.15, .7) * (.5 + .5 * np.sin(np.pi * (i + 6) / 66)))   # 얼음이 자작자작 번짐
    for i, k in enumerate((0, 3, 1, 4, 2, 5)): put(o, hit([(sc[k], 1, .22), (sc[k] * 1.004, .6, .2), (sc[k] * 2.3, .1, .06)], .8, .012), .12 + .1 * i, .24)
    return room(lp(o, 3800), .25, .5, 3000)
def pop1(r, f=620, k=1.): return add(hit([(f, .8, .012 * k), (f * 1.5, .5, .009 * k), (f * .5, .7, .025 * k)], .1, .0004), burst(r, 500, 2800, .007, .04, .0003) * 2.2)
def popcorn():
    r = G(9); o = sil(1.35)
    for s in (.0, .17, .25, .39, .46, .505, .60, .655, .70, .77, .81, .90, 1.0, 1.17):
        s += r.uniform(-.008, .008); put(o, pop1(r, r.uniform(430, 820)), max(0, s), r.uniform(.5, 1)); put(o, tink(r.uniform(1300, 1700), .1, .12), max(0, s) + .012, r.uniform(.03, .12))
    return room(o, .16, .18, 3000)
def popone():
    r = G(10); o = sil(.4); put(o, pop1(r, 600, 1.4), 0, 1)
    for s, g in ((.10, .3), (.155, .2), (.19, .1)): put(o, pop1(r, 480, .7), s, g)     # 냄비 바닥에 통통
    return room(o, .25, .2, 3000)
def clink():
    o = sil(.9); p = lambda k: hit([(1980, 1, .16 * k), (2003, .5, .15 * k), (3150, .5, .09 * k), (4620, .35, .05 * k), (6100, .15, .03 * k), (820, .4, .012)], .8, .0005)
    put(o, p(1), 0, 1); put(o, p(.8), .10, .5); put(o, p(.6), .165, .22); return room(lp(o, 6500), .12, .25, 5000)
def plate(k=1.): return hit([(690, .7, .03 * k), (1130, 1, .05 * k), (1710, .9, .045 * k), (2480, .7, .035 * k), (3370, .5, .025 * k), (4300, .3, .015 * k)], .4, .0003)
def dish():
    r = G(12); o = sil(.8)
    for s, g in ((0, 1), (.10, .62), (.165, .45), (.21, .33), (.243, .25), (.268, .19), (.288, .14), (.304, .10)): put(o, plate(r.uniform(.8, 1.1) if g == 1 else .55), s, g); put(o, burst(r, 700, 4000, .003, .02, .0003), s, g * .9); put(o, hit([(190, 1, .03), (310, .6, .02)], .1), s, g * .7)
    return room(lp(o, 5500), .12, .22, 3000)
def ding():
    r = G(13); o = sil(1.3); put(o, hit([(1175, 1, .26), (1177.5, .4, .25), (2350, .22, .14), (3240, .12, .06), (590, .12, .1)], 1.2, .002), 0, 1); put(o, wood(700, r, .06), 0, .12); return room(lp(o, 4000), .14, .35, 3000)
def spit(seed, f0, g):
    r = G(seed); o = sil(.8); d = .17
    put(o, burst(r, 500, 2600, .005, .04, .0004), 0, 1.6); put(o, hit([(230, 1, .010)], .05), 0, .3)                          # 입술이 터짐
    n = pk(r, d); y = sweep(n, curve(d, [(0, 800 * g), (.05, 1700 * g), (d, 1300 * g)]), 2, 'band') + .5 * res(n, 560 * g, 2.5); put(o, nm(y) * env(d, .012, .03, None, 1.8), .008, .8)   # "퉤" 바람
    for s, a in ((.34, .9), (.43, .5), (.487, .26), (.52, .13)): put(o, plate(.5), s, a * .6); put(o, wood(900 * g, r, .08), s, a * .7)   # 씨가 접시에 톡, 톡
    return room(lp(o, 3800), .1, .2, 3000)
def spit1(): return spit(14, 300, 1.)
def spit2(): return spit(15, 370, 1.18)
def toast():
    r = G(16); o = sil(1.); put(o, wood(430, r, .1, 1.), 0, .9); put(o, burst(r, 700, 3500, .006, .04, .0003), 0, 1.2); put(o, hit([(1250, .5, .03), (2130, .5, .03), (3080, .3, .02)], .15), .004, .8)
    d = .4; t = T(d); put(o, sum(osc(f * (1 + .10 * np.exp(-t / .12) * np.sin(2 * np.pi * 21 * t))) * g for f, g in ((410, 1), (655, .5), (1120, .3))) * np.exp(-t / .10) * (1 - np.exp(-t / .003)), .012, .45)
    for s, g in ((.36, .5), (.44, .25)): put(o, burst(r, 300, 1800, .008, .05), s, g); put(o, hit([(210, 1, .02), (340, .6, .015)], .1), s, g)
    return room(lp(o, 5000), .1, .2, 3000)

# ── 나무 블록·문·상자 ──
def block(seed, f):
    r = G(seed); o = sil(.4)
    for s, m, g in ((0, 1, 1), (.075, 1.04, .32), (.118, 1.02, .12)): put(o, wood(f * m, r, .2, 2., .45), s, g); put(o, hit([(195, 1, .035), (320, .6, .02)], .15), s, g * .7)   # 톡, 하고 살짝 되튐
    return room(lp(o, 4000), .24, .2, 3000)
def wood1(): return block(17, 470)
def wood2(): return block(18, 570)
def wood3(): return block(19, 690)
def tumble():
    r = G(20); o = sil(1.45); n = 19
    for i in range(n):
        s = 1.1 * (i / n) ** 1.2 + r.uniform(0, .035); g = (1 - .6 * i / n) * r.uniform(.4, 1); put(o, wood(r.uniform(430, 800), r, .16, r.uniform(1.1, 1.6), .3), s, g)
        if i % 2 == 0: put(o, hit([(170, 1, .035), (290, .7, .025)], .15), s, .7 * g)
    return room(lp(o, 2500), .2, .22, 2200)
CUP = [(540, .9, 8), (890, 1, 11), (1370, .8, 12), (2150, .4, 11)]
def dooropen():
    r = G(21); o = sil(1.25); put(o, wood(520, r, .1, 1.3), 0, .6)
    put(o, creaky(r, .85, [(0, 24), (.3, 46), (.6, 78), (.85, 112)], [(0, .3), (.08, .9), (.45, 1), (.7, .5), (.85, .01)], CUP, .2, 2400), .12, .7); return room(lp(o, 3000), .2, .3, 2400)
def doorclose():
    r = G(22); o = sil(.8); put(o, hit([(112, 1, .08), (178, .9, .06), (285, .7, .045), (430, .5, .03), (720, .35, .02), (1150, .25, .012)], .4, .0006), 0, 1); put(o, burst(r, 300, 3000, .008, .06, .0004), 0, 1.5)
    put(o, wood(1100, r, .06, .6, .5), .055, .45); put(o, hit([(112, 1, .05), (178, .8, .04)], .2), .07, .25); return room(o, .25, .3, 2200)
def lidopen():
    r = G(23); o = sil(1.); put(o, wood(480, r, .15, 1.5), 0, .7)
    put(o, creaky(r, .36, [(0, 30), (.36, 82)], [(0, .4), (.1, 1), (.26, .7), (.36, .01)], CUP, .13, 2100), .07, .3)
    for s, g in ((.47, 1), (.58, .4), (.64, .18)): put(o, hit([(165, 1, .06), (270, .8, .045), (440, .6, .03), (760, .4, .015), (1180, .2, .01)], .3, .0008), s, g); put(o, burst(r, 400, 2200, .005, .04, .0005), s, g * .7)
    return room(lp(o, 3000), .22, .3, 2400)

# ── 침실·병원 ──
def alarm():
    r = G(24); o = sil(1.7); i = 0; s = 0.
    while s < 1.:
        f = (740, 831)[i % 2]; put(o, hit([(f, 1, .10), (f * 1.52, .12, .06), (f * 2.0, .10, .05)], .5, .006), s, r.uniform(.7, 1) * min(1, .6 + s * 3)); put(o, wood(520, r, .05), s, .12); s += .072 * r.uniform(.96, 1.04); i += 1
    return room(lp(o, 2200), .2, .4, 2200)
def windup():
    r = G(25); o = sil(1.6)
    for k, s0 in enumerate((0, .5, 1.)):
        s = s0
        for j in range(7):
            put(o, burst(r, 700, 2400, .003, .02, .0004), s, 1. * r.uniform(.7, 1)); put(o, hit([(980 + 25 * j, .5, .007), (1630, .3, .005), (440, .8, .012)], .06, .0005), s, r.uniform(.6, 1)); s += .046 + .002 * j + r.uniform(-.004, .004)
        put(o, wood(420, r, .1, 1.4), s + .01, .6)
    return room(lp(o, 2800), .18, .2, 2500)
def heartbeat():
    b = lambda f, k: hit([(f, 1, .055 * k), (f * 1.6, .6, .04 * k), (f * 2.4, .35, .025 * k), (f * 3.5, .15, .015)], .28, .008); return lp(mix((b(78, 1.1), 0, 1), (b(94, .8), .25, .8)), 380)
def beep():
    n = lambda f: hit([(f, 1, .05), (f * 2, .16, .03), (f * 3.9, .06, .01), (f * .5, .2, .03)], .2, .005); return room(mix((n(880), 0, .9), (n(880), .16, 1)), .18, .25, 2500)
def xray():
    r = G(28); d = 1.; t = T(d); o = sil(1.35); e = curve(d, [(0, .001), (.2, .4), (.55, 1), (.7, .7), (d, .001)])
    y = sum(osc(f * (1 + .002 * slow(r, d, 5)) ) * g for f, g in ((196, 1), (294, .7), (392, .6), (588, .25))) * (.7 + .3 * np.sin(2 * np.pi * np.cumsum(curve(d, [(0, 7), (d, 20)])) / SR))
    put(o, wood(480, r, .1, 1.4), 0, .7); put(o, y * e, .03, .3)
    for i, n in enumerate((392, 494, 587, 784, 988, 1175, 1568)): put(o, hit([(n, 1, .16), (n * 2, .15, .08)], .6, .008), .06 + i * .085, .42)
    return room(lp(o, 3200), .2, .35, 3000)
def stick():
    r = G(29); o = sil(.4); put(o, burst(r, 500, 6000, .009, .06, .0004), 0, 1.6); put(o, burst(r, 700, 4500, .012, .07, .0006), .009, 1.); put(o, burst(r, 220, 900, .018, .09, .0008), .002, 1.2)
    put(o, bp(pk(r, .16), 900, 5000, 1) * env(.16, .03, 0, None, 1.8), .07, .3); return save('stick', room(lp(o, 4500, 1), .15, .16, 3000), peak=.75)
def rip():
    r = G(30); d = .42; o = sil(d + .15); s = 0.
    while s < d:
        u = s / d; f = 1300 + 900 * u; put(o, burst(r, f * .6, f * 2.2, .0014, .008, .0002), s, (.45 + .55 * u) * r.uniform(.6, 1.1)); s += 1 / (170 + 330 * u) * max(.4, 1 + .10 * r.standard_normal())
    put(o, bp(pk(r, d), 1200, 6000, 1) * curve(d, [(0, .15), (d, .8)]), 0, .55); put(o, burst(r, 500, 4500, .007, .04, .0004), d, 1.1); return save('rip', room(lp(o, 4500, 1), .08, .15, 3000), peak=.65)
def spray():
    r = G(31); o = sil(1.)
    for s in (0, .42): x = .32; put(o, bp(pk(r, x), 1800, 8000, 1) * env(x, .02, .13, None, 1.6), s + .02, 1.); put(o, wood(520, r, .06), s, .10)
    return save('spray', lp(o, 6000, 1), peak=.5)
def scale():
    r = G(32); o = sil(1.1); s = 0.
    for i in range(11): put(o, hit([(620 + 48 * i, 1, .012), (1500 + 90 * i, .5, .007)], .08, .0005), s, .7); put(o, burst(r, 1200, 3800, .002, .012, .0002), s, .5); s += .03 + .0022 * i
    t = T(.6); put(o, sum(osc(f * (1 + .02 * np.exp(-t / .2) * np.sin(2 * np.pi * 10 * t))) * g for f, g in ((1175, 1), (1890, .3), (2960, .15))) * np.exp(-t / .13) * (1 - np.exp(-t / .001)), s, .7); return room(lp(o, 4500), .14, .25, 3500)
# ── 마당 ──
def tramp():
    d = .75; t = T(d); r = G(33); f = 100 + 95 * (1 - np.exp(-t / .2)) + 26 * np.exp(-t / .25) * np.sin(2 * np.pi * 11 * t); y = (osc(f) + .5 * osc(2 * f) + .28 * osc(3 * f) + .12 * osc(5 * f)) * np.exp(-t / .2) * (1 - np.exp(-t / .006))
    o = sil(.95); put(o, y, 0, .9); put(o, hit([(88, 1, .08), (141, .7, .06), (223, .4, .04)], .3, .002), 0, 1.3); put(o, burst(r, 200, 1200, .015, .1), 0, .9)
    for f, s in ((930, .04), (1120, .07), (1010, .12), (1180, .18), (960, .25)): put(o, hit([(f, 1, .05), (f * 1.7, .4, .03)], .2), s, .07)
    return room(lp(o, 3000), .14, .25, 2000)
def creak():
    r = G(34); o = sil(1.3)
    def sq(d, f): t = T(d); w = curve(d, f) * (1 + .012 * slow(r, d, 25)); return (osc(w, kind='tri') + .35 * osc(2 * w) + .2 * osc(3 * w)) * env(d, .05, d * .35, None, 1.3) * (1 + .28 * slow(r, d, 45))   # 쇠고리가 삐이
    def clk(s, f, g): put(o, wood(f, r, .15, 1.7), s, g); put(o, hit([(150, 1, .04), (240, .6, .03)], .15), s, g * .7)   # 그·덕
    put(o, sq(.3, [(0, 520), (.2, 760), (.3, 720)]), 0, .28); clk(.31, 520, .5); clk(.42, 400, .8); put(o, sq(.28, [(0, 640), (.28, 430)]), .60, .24); clk(.90, 440, .5); clk(1.0, 350, .7)
    return room(lp(o, 2800), .2, .25, 2400)
def rustle():
    r = G(35); d = 1.1; o = sil(d)
    for c, w, n, g in ((.16, .07, 45, .8), (.45, .09, 70, 1), (.80, .09, 40, .55)):
        put(o, bp(pk(r, d), 1500, 7000, 1) * np.exp(-((T(d) - c) / w) ** 2) * (1 + .3 * slow(r, d, 35)), 0, .5 * g)
        for _ in range(n): f = r.uniform(1800, 5500); put(o, burst(r, f * .6, f * 1.6, r.uniform(.001, .005), .025, .0008), np.clip(r.normal(c, w * .8), 0, 1), g * np.exp(r.normal(-1.5, .6)))
    return save('rustle', room(lp(o, 5000, 1), .06, .15, 3000), peak=.5)
def appledrop():
    r = G(36); o = sil(.75)
    for s, g in ((.0, 1), (.23, .38), (.36, .16)):
        put(o, thud(330, 165, .012, .035, .15), s, g); put(o, thud(150, 95, .02, .05, .2), s, g * .7); put(o, burst(r, 300, 1500, .007, .05), s, g * .6)
        for _ in range(int(14 * g)): put(o, burst(r, 1200, 3200, .003, .02), s + r.uniform(.005, .09), .1 * g * r.uniform(.4, 1))
    return room(lp(o, 3500), .08, .15, 2000)
def tootn(r, d):
    t = T(d); f = 1 - .10 * np.exp(-t / .035) + .003 * slow(r, d, 8) - .06 * np.clip((t - d + .08) / .08, 0, 1); e = env(d, .035, d - .15, .11, 1); b = pk(r, d)
    return (sum((osc(n * f) + .13 * osc(2 * n * f) + .05 * osc(3 * n * f)) * g + res(b, n, 14) * 1.6 for n, g in ((523, .8), (622, .75), (740, .6))) + bp(b, 700, 2600) * (.5 + 1.2 * np.exp(-t / .04))) * e
def toot():
    r = G(37); o = sil(1.15); put(o, tootn(r, .3), 0, .9); put(o, tootn(r, .62), .4, 1); return room(o, .16, .3, 2500)
def chug():
    r = G(38); d = 2.; o = sil(d)
    for i in range(8):       # 칙·칙·폭·폭 (1초에 한 묶음): 김이 부드럽게 나왔다 스러짐
        s = i * .25; hi = i % 4 < 2; x = .30; n = pk(r, x)
        put(o, (bp(n, 1600, 7000, 1) if hi else bp(n, 700, 4000, 1) * .9) * env(x, .022, .03, None, 2.2), s, .8 if i % 2 else 1, True)
        for q, g in ((.125, .10), (.155, .07)): put(o, wood(700, r, .06), s + q, g, True)      # 바퀴 달칵
    b = loopable(bp(pk(r, d + .25), 900, 4500, 1), .25)[:len(o)]
    return save('chug', ringf(lambda x: hp(lp(x, 4500, 1), 350), o + b * .07), rms=.08)

# ── 무대 ──
def crowd():
    r = G(39); o = sil(2.)
    for k in range(26):
        s = r.uniform(0, .3); per = r.uniform(.17, .26); f = r.uniform(1100, 2300); g = np.exp(r.normal(-.9, .5)); end = r.uniform(1.15, 1.65)
        while s < end: u = g * r.uniform(.7, 1) * (1 if s < 1. else max(.1, 1 - (s - 1.) * 1.5)); put(o, burst(r, f * .55, f * 1.9, .0045, .035, .0007), s, u); put(o, burst(r, f * .4, f * 1.2, .009, .05, .002), s + .003, u * .35); s += per * r.uniform(.92, 1.08)
    return save('crowd', hp(lp(room(o, .3, .25, 3000), 3800, 1), 450), peak=.7)
def firework():
    r = G(40); o = sil(2.1); d = .55; t = T(d); f = curve(d, [(0, 380), (d, 900)]) * (1 + .010 * np.sin(2 * np.pi * 13 * t))
    put(o, osc(f) * curve(d, [(0, .02), (.1, .6), (.4, .5), (d, .02)]), 0, .4); put(o, sweep(pk(r, d), f * 1.3, 1.5, 'band') * env(d, .1, .25), 0, .3)
    x = .5; put(o, hit([(130, 1, .06), (210, .7, .05), (330, .4, .035)], .4, .003), .6, .6); put(o, lp(pk(r, x), 1300) * np.exp(-T(x) / .08) * (1 - np.exp(-T(x) / .004)) * np.clip((x - T(x)) / .05, 0, 1), .6, 1.1)
    for i in range(16): s = .74 + .055 * i + r.uniform(0, .02); g = 1 - i / 17; n = [2093, 1760, 1568, 1319, 1175, 1047][min(5, i // 3)] * r.choice([1, 1, .75]); put(o, hit([(n, 1, .09), (n * 2, .1, .04)], .4, .003), s, .2 * g); put(o, burst(r, 800, 2200, .003, .02, .0006), s + .02, .25 * g)
    return room(lp(o, 3200), .28, .45, 2500)
def blow():
    r = G(41); d = .55; e = curve(d, [(0, .001), (.06, .35), (.14, 1), (.3, .65), (d, .001)]); n = pk(r, d); return save('blow', hp(lp((bp(n, 500, 5000, 1) + .35 * res(n, 750, 1.5)) * e, 2600, 1), 300), peak=.6)
def matchlit():
    r = G(42); o = sil(1.); d = .9; t = T(d); e = curve(d, [(0, .001), (.05, .3), (.13, 1), (.3, .5), (.6, .22), (d, .001)]) * np.clip(1 + .38 * slow(r, d, 17), .15, 2)
    put(o, bp(pk(r, d), 300, 4000, 1) * e, 0, 1.); put(o, bp(pk(r, .12), 1800, 7000, 1) * env(.12, .02), 0, .45)
    for _ in range(12): s = .1 + r.uniform(0, 1) * .65; put(o, burst(r, 1500, 5000, .0015, .012, .0003), s, r.uniform(.1, .35) * (1 - s))
    return save('matchlit', hp(lp(o, 3200, 1), 180), peak=.65)
def paper():
    r = G(43); o = sil(1.)
    for c, w, n in ((.09, .05, 90), (.30, .06, 130), (.54, .05, 95), (.76, .06, 80)):
        for _ in range(n): f = np.exp(r.uniform(np.log(1000), np.log(4200))); put(o, burst(r, f * .5, f * 2, r.uniform(.0008, .0035), .02, .0003), np.clip(r.normal(c, w), 0, .95), np.exp(r.normal(-1.6, .65)))
        put(o, bp(pk(r, .24), 900, 5000, 1) * np.sin(np.pi * T(.24) / .24) ** 2, max(0, c - .1), .28)
    return save('paper', room(lp(o, 3800, 1), .06, .1, 2500), peak=.6)
def brush():
    r = G(44); d = 2.4; o = sil(d)
    for i, (s, x, g) in enumerate(((0, .46, 1), (.56, .5, .8), (1.17, .42, .95), (1.72, .55, .75))):
        q = np.sin(np.pi * (T(x) / x) ** .8) ** 1.5; c = curve(x, [(0, 700), (x / 2, 1200), (x, 800)] if i % 2 else [(0, 900), (x / 2, 1700), (x, 1100)])
        put(o, (bp(pk(r, x), 900, 4500, 1) * .5 + sweep(pk(r, x), c, .7, 'band') * .6) * (1 + .1 * slow(r, x, 40)) * q, s, g, True)
    return save('brush', ringf(lambda x: lp(x, 2800, 1), o), rms=.055)
def drumroll():
    r = G(45); o = sil(1.7); i = 0; s = 0.
    while s < 1.2:
        lo = i % 2 == 0; g = (.5 + .5 * s / 1.2) * (1 if i % 4 == 0 else .75 if lo else .6) * r.uniform(.9, 1.08); f = 150 if lo else 205
        put(o, hit([(f, 1, .045), (f * 1.59, .6, .03), (f * 2.14, .4, .02), (f * 2.9, .25, .014)], .2, .001), s, g); put(o, burst(r, 500, 2600, .006, .04, .0004), s, g * .55); s += .092 * r.uniform(.93, 1.07); i += 1
    return room(o, .16, .25, 2200)
def magic():
    r = G(46); o = sil(1.7); sc = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637]
    for i, f in enumerate(sc): put(o, hit([(f, 1, .16), (f * 2, .3, .1), (f * 3.01, .1, .05)], .6, .002), .042 * i * (1 + .012 * i), .55 + .02 * i)
    for i in range(12): s = .62 + .05 * i; put(o, tink(r.choice([2093, 2349, 2637, 3136, 3520]), .4, .4), s, .24 * (1 - i / 14))
    return room(lp(o, 6500), .25, .5, 5000)

# 불러오기만 해서는 파일을 쓰지 않아요. 뒤에 다른 도구(sfx_soft_*·sfx_last)에서 더 부드럽게 다시 만든 이름이 많으니, 새로 만들 때는 이름을 골라서: python sfx_house.py 이름들
if __name__ == '__main__': run({f.__name__: f for f in (fridge1, fridge2, sizzle, boil, blender, pour, fire, freeze, popcorn, popone, clink, dish, ding, spit1, spit2, toast, wood1, wood2, wood3, tumble, dooropen, doorclose, lidopen, alarm, windup, heartbeat, beep, xray, stick, rip, spray, scale, tramp, creak, rustle, appledrop, toot, chug, crowd, firework, blow, matchlit, paper, brush, drumroll, magic)})
