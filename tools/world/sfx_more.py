# 나중에 더 만든 소리: 하품·콧노래·웃음·뽀뽀·철퍽·종·눈 쓸기 등.  python tools/world/sfx_more.py [이름,이름]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *
from sfx_body import R, nz, unit, soft, hit, modal, form, room, air, bub, toy, pink_, flaps, warm

def voice(d, f, shapes, br=.05, seed=5):
    """둥근 만화 목소리. shapes: [(초, ((주파수,폭,크기),...)), ...] 입 모양이 시간에 따라 바뀜"""
    t = T(d); s = osc(f, kind='saw') + br * nz(d, seed); o = np.zeros(len(t))
    for i, (s0, fs) in enumerate(shapes):
        w = np.interp(t, [p for p, _ in shapes], [1. if k == i else 0. for k in range(len(shapes))]); o += form(s, fs) * w
    return o
A_, O_, M_, I_ = ((820, 110, 1), (1250, 130, .7), (2700, 220, .25)), ((470, 90, 1), (850, 110, .6), (2500, 220, .12)), ((280, 60, 1), (1050, 160, .12), (2200, 260, .05)), ((330, 60, 1), (2300, 180, .5), (3000, 240, .28))
def yawn():
    """졸린 피리: 살짝 올라갔다가 느긋하게 내려와요(목소리 흉내는 무섭게 들려서 안 씀)"""
    d = .95; t = T(d); f = curve(d, [(0, 440), (.24, 560), (.40, 540), (d, 330)]); return room((osc(f) + .10 * osc(f * 2) + .05 * lp(pink_(d, 12), 1500)) * env(d, .10, .35, p=1.6), .16, .35, 2200)
def hum():
    p = []
    for f, s, d in ((392, 0, .20), (523.3, .19, .40)): t = T(d); p.append((unit(voice(d, f * (1 + .012 * np.sin(2 * np.pi * 6 * t)), [(0, M_), (d, M_)], .02)) * env(d, .03, d * .5, p=1.4), s, .8))
    return room(mix(*p), .16, .35, 2200)
def giggle():
    p = []
    for k in range(5): d = .10; f = curve(d, [(0, 560 - k * 22), (.04, 640 - k * 26), (d, 520 - k * 24)]); p.append((unit(voice(d, f, [(0, I_), (d, I_)], .16, 20 + k)) * env(d, .018, .03, p=1.8), k * .115, 1 - k * .12))
    return room(lp(mix(*p), 3400), .12, .25, 2800)
def ah():
    p = []
    for k, f in enumerate((370, 415, 480)): d = .13 if k < 2 else .22; p.append((unit(voice(d, curve(d, [(0, f * .94), (d, f * 1.08)]), [(0, A_), (d, A_)], .22, 30 + k)) * env(d, .03, d * .45, p=1.5), k * .15, .7 + .15 * k))
    return room(lp(mix(*p), 3000), .1, .25, 2600)
def kiss():
    d = .13; f = curve(d, [(0, 700), (.05, 1500), (d, 2300)]); x = osc(f) * env(d, .012, .03, p=2); n = lp(bp(nz(.05, 41), 900, 3200), 3400) * env(.05, .004, .008, p=2.2); return room(mix((x, 0, .7), (unit(n), .07, .4), (bub(900, .05, .9), .085, .7)), .12, .22, 3000)
def splat():
    r = R(51); p = [(hit(120, .22, .002, 1.1, .02), 0, .9), (unit(lp(nz(.2, 52), 1300)) * env(.2, .003, .02, p=2.6), 0, .75)]
    for k in range(9): p.append((bub(r.uniform(260, 700), r.uniform(.03, .06), .5), .03 + r.uniform(0, .24), r.uniform(.15, .45)))
    return room(mix(*p), .08, .2, 1800)
def snowhit():
    n = unit(lp(hp(nz(.22, 61), 300), 2600)) * env(.22, .002, .02, p=3); c = sil(.25); r = R(62)
    for k in range(26): g = modal([(r.uniform(900, 2600), 1, .002)], .02, .0004) * r.uniform(.1, .5); i = int(r.uniform(0, .16) * SR); c[i:i + len(g)] += g
    return lp(mix((n, 0, .6), (c, 0, .7), (hit(170, .12, .002, .5), 0, .7)), 3000)
def snowrub():
    """눈을 손으로 쓸어 내는 소리(이어짐): 폭신하게 사각, 사각"""
    d = 1.68; o = sil(d + .2)
    for k in range(7): e = .20; g = lp(hp(pink_(e, 700 + k), 260), 1500) * np.sin(np.pi * T(e) / e) ** 1.6; i = int(k * .24 * SR); o[i:i + len(g)] += unit(g) * (1 if k % 2 == 0 else .72)
    return save('snowrub', loopable(lp(lp(o[:int(d * SR)], 1000), 1300), .04), rms=.07, trim=False)
def stretchL():
    """늘어나는 소리(이어짐): 뾰뾰뾰뾰. 빠르기를 올리면 점점 팽팽하게 들림"""
    d = 1.2; p = []
    for k in range(15): p.append((bub(430 * (1 + .03 * (k % 2)), .055, .35), k * .08, 1 if k % 2 == 0 else .75))
    return save('stretchL', loopable(lp(mix(*p, (sil(d), 0, 1))[:int(d * SR)], 2200), .01), rms=.10, trim=False)
def squeakL():
    """유리를 손으로 문지르는 소리(이어짐): 뽀득 뽀득"""
    d = 1.5; t = T(d); o = np.zeros(len(t)); r = R(91)
    for k in range(6): e = .20; tt = T(e); f = curve(e, [(0, 430 + r.uniform(-20, 20)), (.12, 640 + r.uniform(-40, 40)), (e, 600)]); x = (osc(f, kind='tri') + .2 * osc(f * 2)) * env(e, .03, .08, p=1.6); i = int((k * .25 + .02) * SR); o[i:i + len(x)] += x * r.uniform(.7, 1)
    return save('squeakL', loopable(lp(o + .012 * lp(nz(d, 92), 1800), 1900), .02), rms=.08, trim=False)
def stir():
    """냄비를 휘젓는 소리(이어짐): 찰랑찰랑 달그락"""
    d = 2.0; r = R(95); p = []
    for k in range(30): p.append((bub(r.uniform(480, 980), r.uniform(.03, .06), .6), r.uniform(0, d - .1), r.uniform(.12, .5)))
    for s in (.05, .55, 1.05, 1.55): p.append((modal([(720, 1, .012), (1240, .4, .007)], .08, .001), s, .35)); n = .34; p.append((unit(bp(nz(n, 97 + int(s * 10)), 500, 1700)) * np.sin(np.pi * T(n) / n) ** 2, s + .06, .16))
    x = mix(*p)[:int(d * SR)]; return save('stir', loopable(hp(x, 300), .1), rms=.08, trim=False)
def bellbig():
    """마당 종: 땡~"""
    return room(mix((modal([(660, 1, .55), (1322, .5, .35), (1790, .28, .2), (2650, .14, .12), (330, .35, .5)], 1.6, .002), 0, 1), (hit(500, .04, .001), 0, .25)), .2, .6, 3500)
def jingle():
    r = R(101); p = []
    for k in range(7):
        for f in (2350, 2790, 3140, 3520): p.append((modal([(f * r.uniform(.985, 1.015), 1, .05), (f * 1.5, .25, .03)], .22, .001), k * .115 + r.uniform(0, .012), .30 * (1 if k % 2 == 0 else .6)))
    return room(lp(mix(*p), 5200), .15, .35, 4500)
def honey():
    """꿀이 쭈우욱 늘어나다 톡"""
    d = .75; t = T(d); f = curve(d, [(0, 210), (.5, 420), (d, 520)]); w = osc(f * (1 + .02 * np.sin(2 * np.pi * 17 * t)), kind='tri') * env(d, .05, .5, p=1.2); return room(mix((lp(w, 1600), 0, .7), (flaps(d, curve(d, [(0, 22), (d, 46)]), 111, .1, .3, ((330, 1, .008), (620, .4, .005))) * env(d, .05, .5, p=1.2), 0, .5), (bub(620, .06, .9), d - .02, .8)), .08, .2, 2200)
def grab(): return mix((bub(420, .05, -.35), 0, .9), (hit(210, .07, .003, .4), 0, .5))
def ice():
    return room(mix(*[(modal([(f, 1, .035), (f * 1.71, .4, .02), (f * 2.6, .2, .012)], .2, .0005), s, g) for f, s, g in ((1900, 0, .8), (2350, .045, .5), (1650, .1, .6), (2800, .13, .3))], (unit(lp(nz(.12, 121), 3000)) * env(.12, .002, p=3), 0, .25)), .1, .25, 4000)
def pageturn(): return unit(lp(hp(nz(.26, 131), 400), 3200)) * np.interp(T(.26), [0, .04, .1, .15, .26], [0, .5, .25, .6, 0])
def door(): return room(mix((hit(150, .2, .002, .4), 0, 1), (modal([(420, 1, .02), (780, .4, .01)], .1), 0, .5), (bub(500, .05, .5), .09, .3)), .16, .3, 1600)
def zip(): 
    d = .5; r = R(141); o = sil(d + .05); s = 0.; c = curve(d, [(0, 700), (d, 1700)]); q = curve(d, [(0, 60), (d, 150)])
    while s < d - .02: i = int(s * SR); m = modal([(c[i], 1, .003), (c[i] * 1.8, .3, .002)], .02, .0006); o[i:i + len(m)] += m; s += 1 / q[i]
    return lp(o, 3600)
def glug():
    r = R(151); p = []
    for k in range(5): p.append((osc(curve(.12, [(0, 190 + 25 * k), (.05, 330 + 30 * k), (.12, 210 + 25 * k)])) * env(.12, .012, .03, p=1.7), k * .15 + r.uniform(0, .01), .9))
    return room(mix(*p), .1, .2, 1400)

if __name__ == '__main__': run({k: v for k, v in dict(yawn=yawn, hum=hum, giggle=giggle, ah=ah, kiss=kiss, splat=splat, snowhit=snowhit, snowrub=snowrub, stretchL=stretchL, squeakL=squeakL, stir=stir, bellbig=bellbig, jingle=jingle, honey=honey, grab=grab, ice=ice, pageturn=pageturn, door=door, zip=zip, glug=glug).items()})
