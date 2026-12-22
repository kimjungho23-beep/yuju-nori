import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *
# 되풀이되어도 편안한 소리 (종·쇠붙이·장치).  python tools/world/sfx_soft_c.py [이름,이름]
# 중심 200~700Hz, 2.5kHz 위는 거의 없음. 씨앗이 정해져 있어 언제 만들어도 같은 소리가 나와요.

# ── 손도구 ──
def G(s): return np.random.default_rng(s)
def modes(ps, d, a=.003):
    """울림 모음. ps=[(주파수, 세기, 사라지는 초)], a=둥글게 시작하는 초"""
    t = T(d); x = sum(g * np.sin(2 * np.pi * f * t) * np.exp(-t / k) for f, g, k in ps); n = int(a * SR); x[:n] *= .5 - .5 * np.cos(np.linspace(0, np.pi, n)); m = min(len(x), int(.012 * SR)); x[-m:] *= np.linspace(1, 0, m); return x
def puff(s, d, lo, hi, a=.01, p=2.):
    """폭 하는 짧은 공기"""
    x = lp(lp(hp(G(s).standard_normal(int(d * SR)), lo), hi), hi); return x / np.abs(x).max() * env(d, a, 0, None, p)
def soft_room(x, wet=.14, d=.22, tone=1800):
    n = int(d * SR); ir = hp(lp(G(3).standard_normal(n) * np.exp(-np.arange(n) * 7 / n), tone), 150); ir /= np.sqrt((ir ** 2).sum()); y = sg.fftconvolve(x, ir) * wet; y[:len(x)] += x; return y
def out(x, top=2000, wet=.08, d=.14, tone=1200, low=130):
    """마무리: 위를 둥글게 깎고, 태블릿 스피커가 못 내는 아주 낮은 소리도 덜어냄"""
    return hp(soft_room(lp(x, top), wet, d, tone), low)
def body(ps, d, c=.0012, con=.25, lo=300, hi=1800, seed=1):
    """진짜 물건: 고르지 않은 여러 울림 + 닿는 순간의 짧은 결. c=닿아 있는 초(길수록 말랑), con=닿는 결의 크기"""
    r = G(seed); t = T(d); x = sum(g * np.sin(2 * np.pi * f * t + r.uniform(-.5, .5)) * np.exp(-t / k) for f, g, k in ps); w = np.hanning(int(c * SR) + 2); w /= w.sum(); x = np.convolve(x, w)[:len(t)]
    n = lp(lp(hp(r.standard_normal(len(t)), lo), hi), hi) * np.exp(-t / .004) * np.minimum(t / .0006, 1); x = x / (np.abs(x).max() + 1e-9) + con * n / (np.abs(n).max() + 1e-9); m = int(.01 * SR); x[-m:] *= np.linspace(1, 0, m); return x
def dull(f, seed=1, k=1.3, c=.0032, con=.12, d=.14, br=.6):
    """천을 씌운 채로 두드린 나무"""
    return body([(f, 1, .018 * k), (f * 1.37, .6 * br, .014 * k), (f * 1.93, .55 * br, .010 * k), (f * 2.71, .4 * br, .007 * k), (f * .61, .45, .015 * k)], d, c, con, 250, 1200, seed)
def metal(f, seed=1, k=1., con=.15, d=.5, c=.0014, br=1.):
    """두꺼운 냄비·뚜껑을 말랑한 것으로 친 소리: 짝지은 울림이 조금씩 어른거림"""
    ps = []
    for m, g, t in ((1, 1, .10), (1.48, .7, .085), (2.09, .6, .07), (2.83, .42, .05), (3.67, .28, .035), (4.61, .16, .025)): ps += [(f * m, g * (br if m > 1 else 1), t * k), (f * m * 1.011 + 2, g * .6 * (br if m > 1 else 1), t * k * .9)]
    return body(ps, d, c, con, 300, 2200, seed)
def brass(f, seed, d=.45, k=1., br=1., a=.0025):
    """작은 놋쇠·도자기: 가락이 되지 않는 울림, 높은 울림일수록 빨리 사라짐"""
    r = G(seed); ps = []
    for m, g, t in ((1, 1, .11), (1.34, .6 * br, .08), (1.77, .55 * br, .06), (2.31, .35 * br, .045), (2.9, .2 * br, .03)): q = m * r.uniform(.98, 1.02); ps += [(f * q, g, t * k), (f * q * 1.012, g * .6, t * k * .9)]
    return modes(ps, d, a)
def bel(f, d=.8, k=1., a=.006): return modes([(f, 1, .16 * k), (f * 1.006, .45, .15 * k), (f * 1.5, .10, .07 * k), (f * 2.02, .14, .07 * k), (f * 2.8, .05, .03 * k), (f * .5, .25, .10 * k)], d, a)
def harp(f, d=.7, k=1.): return modes([(f, 1, .17 * k), (f * 1.004, .3, .17 * k), (f * 2., .10, .07 * k), (f * .5, .22, .10 * k)], d, .009)
def chip(f, seed, c, con, k):
    """유리·숟가락이 살짝 닿음(챙그랑이 되지 않게 말랑하게)"""
    return out(body([(f * m * q, g * h, t * k) for m, g, t in ((1, 1, .042), (1.6, .5, .029), (2.4, .2, .016), (.5, .5, .018)) for q, h in ((1, 1), (1.013, .5))], .25, c, con, 400, 1600, seed), 1700, .08, .12, 1300)

# ── 종·방울 ──
def roll(f, n, st, wf, b, k, seed):
    """나무 자명종: 나무 알이 구르는 결 위에 둥근 종이 옅게"""
    return out(mix(*[(dull(wf if i % 2 else wf * 1.13, seed + i, 2., .003, .1, .2), i * st, .5 + .4 * np.sin(np.pi * (i + 1) / (n + 1))) for i in range(n)], *[(bel(f, .8, k, .01), i * st, b * (1 - i / (n + 3))) for i in range(n)]), 1700, .12, .2, 1500)
def alarm(): return roll(392, 6, .095, 290, .22, 1.3, 3)
def jingle(): return out(mix(*[(brass(f, 15 + i, .45, .8, .5, .008), s, g) for i, (s, f, g) in enumerate(((0, 349, .6), (.026, 392, .4), (.12, 349, .22)))], (dull(260, 3, 1.5), 0, .5)), 1200, .14, .25, 1200)
def ding(): return out(mix((modes([(392, 1, .13), (393.5, .4, .13), (588, .12, .07), (196, .35, .09), (1080, .04, .03)], .6, .009), 0, 1), (dull(260, 4), 0, .35)), 1600, .12, .25, 1200, 90)
def clink1(): return chip(580, 3, .0022, .05, .9)
def clink2(): return mix((chip(620, 4, .002, .06, .8), 0, 1), (chip(560, 5, .0025, .03, .7), .07, .4))
def clink(): return clink1()
def star(): return soft_room(modes([(659.3, 1, .13), (661, .4, .13), (329.6, .35, .10), (988, .08, .05)], .5, .010), .2, .3)
# ── 하프 ──
def sparkle(): return out(mix((harp(392, .55, .8), 0, .6), (harp(523.3, .55, .7), .09, .32)), 1600, .14, .3, 1300, 90)
def magic(): return out(mix(*[(harp(f, .6, .9), s, g) for f, s, g in ((220, 0, .65), (277.2, .10, .55), (329.6, .20, .44), (440, .32, .26))]), 1500, .16, .3, 1200, 90)
# ── 태엽 ── (한 번짜리와 이어지는 것이 같은 결)
W5 = (.5, .75, 1, .85, .5)
def tooth(f, j, seed): r = G(seed); return out(dull((f + 9 * j) * r.uniform(.96, 1.04), seed * 20, 1.4, .0035, .1, .1), 1700, .08, .12, 1100)
def windup(): return mix(*[(tooth(270, j, 100 + j), j * .095, W5[j]) for j in range(5)])
def windupL():
    d = 3.2; n = int(d * SR); o = np.zeros(n); r = G(5)     # 둥근 테이프 위에 놓아서 처음과 끝이 저절로 이어짐
    for q in range(4):
        for j in range(5): x = tooth(270, j, 250 + q * 5 + j); np.add.at(o, (int((.03 + q * .8 + j * .095 + r.uniform(-.004, .004)) * SR) + np.arange(len(x))) % n, x * W5[j] * r.uniform(.85, 1))
    return save('windupL', o, peak=.6, trim=False)
# ── 부엌 ──
def rattle(ev): return out(mix(*[(metal(f, s, k, .05, .16, .003, .8), t, g) for f, s, k, t, g in ev]), 1300, .03, .07, 1000)      # 1초에 네다섯 번 되풀이되니 아주 짧게
def lid1(): return rattle(((230, 35, .30, 0, 1),))
def lid2(): return rattle(((265, 36, .28, 0, .45), (240, 37, .30, .05, .9)))
def pan(): return out(mix((metal(205, 11, 1.1, .12, .5, .004, .7), 0, 1), (dull(170, 5, 1.8, .004), 0, .5)), 1400, .1, .18, 1500)
def tub(f, k, seed): return out(mix((modes([(f, 1, .030 * k), (f * 1.58, .55, .022 * k), (f * 2.35, .3, .014 * k), (f * 3.4, .12, .008 * k)], .2, .003), 0, 1), (puff(seed, .03, 200, 1100, .002), 0, .2)), 1600, .1, .1, 1000)
def can1(): return tub(175, 1.5, 3)
def can2(): return tub(205, 1.3, 5)
def cup1(): return out(dull(360, 5, 1., .002, .3), 1700, .06, .1)                                                     # 톡: 나무 식탁
def cup2(): return out(modes([(310, 1, .028), (750, .32, .0154), (1271, .10, .0084), (161, .35, .025)], .14, .002), 1700, .08, .1, 1400)   # 통: 두꺼운 식탁
def cup3(): return out(mix((dull(430, 6, 1., .0016, .3, .12), 0, 1), (brass(430, 5, .2, .22, .6, .0025), 0, .4)), 1500, .06, .1)                # 탁: 도자기 접시
# ── 여닫기 ──
def lidopen(): return out(mix((dull(210, 4, 1.8, .004), 0, .9), (dull(260, 5, 1.5), .10, .6), *[(dull(f, 6 + i, 1.2), s, g) for i, (f, s, g) in enumerate(((300, .26, .22), (330, .32, .18), (350, .375, .12)))]), 1300, .08, .14, 1500)
def fridge1(): return out(mix((dull(260, 3, 1., .003), 0, .35), (modes([(180, 1, .032), (290, .5, .02)], .16, .010), .035, 1), (puff(5, .12, 200, 700, .02), .035, .15)), 1100, .08, .14, 900)
def fridge2(): return out(mix((puff(4, .09, 180, 600, .05, 1.), 0, .22), (modes([(125, 1, .05), (210, .8, .035), (330, .35, .02)], .25, .006), .05, 1), (puff(7, .06, 200, 900, .003), .05, .3)), 1100, .08, .16, 800, 110)
def click(): return out(mix((dull(420, 1, .6, .002, .15, .09), 0, .45), (dull(330, 2, .8, .0022, .12, .10), .03, 1)), 1700, .06, .07)

if __name__ == '__main__': run({f.__name__: f for f in (alarm, jingle, ding, clink1, clink2, clink, star, sparkle, magic, windup, windupL, lid1, lid2, pan, can1, can2, cup1, cup2, cup3, lidopen, fridge1, fridge2, click)})
