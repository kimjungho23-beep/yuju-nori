"""놀이터의 방울과 장면 전환음. python tools/world/sfx_play.py [alarm,jingle,...]"""
import numpy as np
from snd import curve, env, mix, osc, run, save
from sfx_soft_c import bel, brass, dull, modes, out, puff


def alarm():
    # 침대 옆 탁상시계. 양쪽 종을 번갈아 두드리고 한 번 쉬었다 다시 울린다.
    hits = []
    for i, t in enumerate([0, .096, .19, .286, .59, .688, .78, .878]):
        f = 676 if i % 2 else 598
        v = [1, .72, .92, .58][i % 4] * (1 if i < 4 else .82)
        hits.append((bel(f, .62, .87, .006), t, v))
        hits.append((dull(315, i, 1.4), t, .72 * v))
    return out(mix(*hits), 2200, .11)


def jingle():
    # 작은 방울 여러 개가 서로 부딪히며 두 번 흔들리는 소리
    hits = []
    for i, (t, f) in enumerate([(0, 790), (.026, 986), (.055, 1180),
                                (.154, 988), (.187, 786), (.23, 1176)]):
        v = [1, .65, .34, .8, .53, .29][i]
        hits.append((brass(f, 21 + i, .58, 1.23, .55, .006), t, v))
        hits.append((puff(15 + i, .08, 1200, 3000, .004), t, v * .19))
    return out(mix(*hits), 2800, .13)


def bead(f, d):
    # 겹친 유리알의 잔향. 높은 배음부터 살짝 먼저 사라진다.
    return modes([(f, 1, d * .21), (f * 1.004, .36, d * .18),
                  (f * 2.13, .17, d * .10), (f * .5, .33, d * .15)], d, .008)


def sparkle():
    return out(mix((bead(784, .45), 0, .86), (bead(1175, .6), .076, .53),
                   (bead(1568, .61), .138, .29), (puff(8, .32, 630, 2100, .09), 0, .08)),
               2600, .18, .23, 2100)


def drop(f, d):
    # 비눗막이 오므라지며 올라가는 짧은 퐁
    a = curve(d, [(0, f), (d * .18, f * 1.16), (d * .8, f * 2.55), (d, f * 2.7)])
    return (osc(a) + .13 * osc(a * 2.06)) * env(d, .005, .004, p=1.75)


def bubblewipe():
    air = puff(29, .32, 260, 1430, .082, 1.5)
    return out(mix((air, 0, .34), (drop(326, .099), .028, .89),
                   (drop(478, .084), .105, .61), (drop(592, .072), .17, .29)),
               2000, .09, .08)


def yay():
    # 까꿍 하고 뛰어오르는 순간. 둥근 미끄럼음 위에 가볍게 울리는 한 방울
    d = .305
    a = curve(d, [(0, 384), (.064, 479), (.18, 850), (.24, 810), (d, 770)])
    x = (osc(a) + .18 * osc(a * 2)) * env(d, .02, .047, p=1.2)
    return out(mix((x, 0, .85), (drop(280, .135), 0, .36),
                   (bead(812, .56), .19, .55), (dull(353, 12), .196, .35)), 2300, .11)


if __name__ == '__main__':
    def job(fn, peak):
        return lambda: save(fn.__name__, fn(), peak=peak)

    run({fn.__name__: job(fn, peak) for fn, peak in [
        (alarm, .59), (jingle, .53), (sparkle, .58), (bubblewipe, .57), (yay, .42)]})
