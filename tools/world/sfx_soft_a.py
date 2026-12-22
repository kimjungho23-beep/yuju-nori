# 되풀이해도 편안한 몸·손 소리(낮고 짧고 둥글게).  python tools/world/sfx_soft_a.py [이름,이름]
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from snd import *

# ── 이 파일만의 도구 ─────────────────────────────
def R(seed): return np.random.default_rng(seed)          # 씨앗 고정: 다시 만들어도 늘 같은 소리
def nz(d, seed): return R(seed).standard_normal(int(d * SR))
def unit(x): return x / (np.abs(x).max() + 1e-9)
def soft_in(d, a): return np.sin(np.pi / 2 * np.minimum(T(d) / a, 1)) ** 2
def out(d, r): return np.sin(np.pi / 2 * np.minimum((d - T(d)) / r, 1)) ** 2
def modes(parts, d, a=.002):
    """물건 두드림: (주파수, 크기, 사라지는 초)"""
    t = T(d); return sum(np.sin(2 * np.pi * f * t) * g * np.exp(-t / dc) for f, g, dc in parts) * soft_in(d, a) * out(d, .01)
def body(f, d, dc, drop=.25, dt=.015, a=.004):
    """살·천에 닿는 둥근 몸통: 음이 살짝 '내려앉음'(올라가면 물방울이 됨)"""
    t = T(d); return osc(f * (1 + drop * np.exp(-t / dt))) * np.exp(-t / dc) * soft_in(d, a) * out(d, .015)
def cloth(d, seed, lo, hi, dc, a=.005):
    """천·솜: 낮게 거른 부드러운 바스락 한 덩이"""
    x = lp(lp(hp(nz(d + .05, seed), lo), hi), hi)[-int(d * SR):]; return unit(x) * soft_in(d, a) * np.exp(-T(d) / dc) * out(d, .02)
def slow(d, seed, hz=5): x = lp(nz(d + 1, seed), hz)[-int(d * SR):]; return unit(x)
def voice(f, fm, tilt, n, wob, seed, base=.05):
    """콧소리: 배음마다 입 모양(가운데, 폭, 크기)에 맞춰 크기를 줌. 필터가 없어 매끈함"""
    f = f * (1 + wob * slow((len(f) + .5) / SR, seed)[:len(f)]); p = 2 * np.pi * np.cumsum(f) / SR; o = np.zeros(len(f))
    for k in range(1, n + 1): o += np.sin(k * p + k * k * .7) * k ** -tilt * (base + sum(g / (1 + ((k * f - F) / bw) ** 2) for F, bw, g in fm)) * np.clip((3200 - k * f) / 800, 0, 1)
    return o
def mm(d, pts, tilt, seed, wob): return unit(voice(curve(d, pts), [(300, 220, 1), (900, 250, .1)], tilt, 5, wob, seed))   # 입 다문 '음'
def ocar(f, a, r, br, seed, vib):
    """오카리나: 거의 맨음 + 낮은 숨결 조금"""
    d = (len(f) + .5) / SR; n = len(f); t = T(d)[:n]; p = 2 * np.pi * np.cumsum(f * (1 + vib * np.sin(2 * np.pi * 5.5 * t))) / SR; b = lp(bp(nz(d, seed)[:n], 300, 900), 1200)
    return (np.sin(p) + .10 * np.sin(2 * p) + .05 * np.sin(3 * p) + br * unit(b)) * soft_in(d, a)[:n] * out(d, r)[:n]
def flat(f, l): return np.full(int(l * SR), f)
def even(x, ms):
    """잡음의 울퉁불퉁한 크기를 고르게(거친 마찰 느낌이 줄어듦)"""
    n = int(ms * SR / 1000) | 1; w = np.hanning(n + 2)[1:-1]; w /= w.sum(); return x / np.sqrt(sg.fftconvolve(x * x, w, 'same') + 1e-4 * (x * x).mean())
def puff(d, cut, seed, lo):
    """넓고 매끈한 바람: 울림(공명) 없이 위쪽 끝만 움직임"""
    x = hp(nz(d + .1, seed), lo); c = np.concatenate([np.full(len(x) - int(d * SR), float(cut[0][1])), curve(d, cut)])
    for _ in range(2): x = sweep(x, c, .6)
    return unit(even(x, 45)[-int(d * SR):])
def rm(x, wet, d, tone):
    """snd.room과 같지만 울림 씨앗을 고정"""
    ir = lp(nz(d, 9) * np.exp(-T(d) * 7 / d), tone); ir /= np.sqrt((ir ** 2).sum()); y = sg.fftconvolve(x, ir) * wet; y[:len(x)] += x; return y

# ── 가장 자주 나는 것 ─────────────────────────────
def squish(f, s):
    """폭신한 몸통 하나 + 천 한 덩이 + 솜 알갱이 18개"""
    r = R(s); o = [(body(f, .12, .026, .12, .02, .014), 0, .75), (cloth(.12, s, 200, 800, .03, .018), 0, .35)]
    for k in range(18): u = r.uniform(0, 1) ** 1.2; g = r.uniform(220, 620); o.append((modes([(g, 1, .005), (g * 1.43, .6, .004)], .04, .003), u * .1, r.uniform(.1, .32) * (1 - .6 * u)))
    return rm(lp(mix(*o), 1200), .04, .1, 1000)
def hop(f, s): return mix((cloth(.08, s, 180, 600, .013, .006), 0, .7), (body(f, .08, .015, .1, .01, .006), 0, .75))
def tap(f, s): return mix((cloth(.06, s, 200, 900, .009, .002), 0, .7), (modes([(f, 1, .011)], .06, .002), 0, .6))

# ── 웃음: 칼림바 세 음 ────────────────────────────
C4, D4, E4, F4, G4, A4 = 261.6, 293.7, 329.6, 349.2, 392., 440.
def kal(f, d=.34): return modes([(f, 1, .085 * (400 / f) ** .5), (f * 2.0, .08, .04), (f * .5, .12, .04)], d, .005) + .06 * cloth(d, int(f), 200, 800, .008, .003)
def giggle(*m): return rm(mix(*[(kal(f), s, g) for (f, s), g in zip(m, (.9, .8, .7))]), .06, .2, 1500)[:int(.47 * SR)] * out(.47, .14)
def giggle1(): return giggle((C4, 0), (E4, .075), (G4, .15))

# ── 숨과 목소리 ───────────────────────────────────
def yawn():
    """졸린 오카리나가 '하아~암' 하고 내려앉는 세 음(목소리·바람으로 만들면 소·자동차로 들려서 바꿈)"""
    return rm(mix(*[(ocar(flat(f, l), .09, l * .7, .12, 90 + k, .003), s, g) for k, (f, s, l, g) in enumerate(((F4, 0, .4, .6), (G4, .22, .4, .7), (D4, .46, .6, .55)))]), .1, .25, 1300)
def snore():
    """작게 들이쉬고(.46초) 조금 길게 '푸우~'(.74초)"""
    a, c = .46, .74; return rm(mix((mm(a, [(0, 349), (a, 370)], 2.6, 7, .005) * soft_in(a, .28) * out(a, .16), 0, .32), (mm(c, [(0, 330), (c, 294)], 2.6, 6, .005) * soft_in(c, .2) * out(c, .5), .56, .4)), .06, .2, 1300)
def hum():
    d = .5; e = soft_in(d, .1) * out(d, .32); w = voice(curve(d, [(0, 294), (d, 247)]), [(300, 220, 1), (900, 250, .1)], 1.8, 6, .008, 10); return rm(unit(w) * e + .05 * unit(bp(nz(d, 61), 400, 850)) * e, .06, .2, 1500)

# ── 만화 소리 ─────────────────────────────────────
def boop(): d = .15; return rm(voice(curve(d, [(0, 294), (.06, 349), (d, 330)]), [(420, 220, 1), (850, 200, .15)], 1.6, 4, 0, 1) * soft_in(d, .016) * np.exp(-T(d) / .055) * out(d, .05), .05, .12, 1300)
def whee(): d = .46; return rm(ocar(curve(d, [(0, 294), (.24, 415), (d, 392)]), .07, .33, .2, 84, .003), .08, .25, 1400)
def whoosh(): d = .27; return puff(d, [(0, 450), (.13, 850), (d, 450)], 282, 280) * soft_in(d, .13) * out(d, .14)

if __name__ == '__main__':
    run({'squish1': lambda: squish(215, 11), 'squish2': lambda: squish(245, 12), 'squish3': lambda: squish(192, 13),
         'hop1': lambda: hop(262, 21), 'hop2': lambda: hop(294, 22), 'hop3': lambda: hop(240, 23),
         'tap1': lambda: tap(344, 31), 'tap2': lambda: tap(384, 32), 'tap3': lambda: tap(308, 33),
         'giggle1': giggle1, 'giggle2': lambda: giggle((G4, 0), (E4, .07), (A4, .15)), 'giggle3': lambda: giggle((E4, 0), (A4, .08), (G4, .16)), 'giggle': giggle1,
         'yawn': yawn, 'snore': snore, 'hum': hum, 'boop': boop, 'whee': whee, 'whoosh': whoosh})
