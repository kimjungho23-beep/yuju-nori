"""유주 놀이터 남은 핵심 효과음 28종 유아용 리디자인 (FluidSynth + 만화 DSP).

대상:
- 고빈도 기본 조작음: tok1~3, tap1~3, pick, grab, whoosh, poof, click, hum
- 치찰음/고주파 순화 + 재미 강화: spray, sizzle, rip, stick, chug, blow, icecrack, freeze
- 태블릿 스피커 저음 배음 보강: thud, heartbeat
- 물방울/늘이기/전자음/환경음: bubble, stretchL, beep, rain, crickets, thunder

실행: python tools/world/sfx_fun2.py [이름1,이름2,...]
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snd import SR, T, sil, noise, pink, curve, env, osc, lp, hp, bp, sweep, mix, loopable, save, run
from sfx_fun import render_midi, bub, formant_voice, wood_pop


def _zero_align(x):
    """루프 배열을 진폭이 가장 0에 가까운 지점으로 원형 회전해 시작/끝 클릭을 없앤다."""
    n = len(x)
    if n < 32:
        return x
    w = np.abs(x) + np.abs(np.roll(x, -1))
    idx = int(np.argmin(w))
    return np.roll(x, -idx)


def _norm_loop(x, name, rms=0.14, fade=0.12):
    y = _zero_align(loopable(x, fade=fade))
    return save(name, y, rms=rms, trim=False)


# ---- 1. 고빈도 기본 터치 / 착지 / 집기 / 이동 ----
def _tok(midi_note, base_hz):
    """따스한 장난감 나무 마림바 + 동그란 우드 팝."""
    m = render_midi(
        [(0, 12, midi_note, 0.0, 0.28, 102)],
        bpm=180, rev_room=0.22, rev_level=0.18, tail=0.12, max_sec=0.16,
    )
    body = wood_pop(base_hz, 0.060)
    return lp(mix((m, 0.0, 0.92), (body, 0.0, 0.65)), 3800)


def sfx_tok1(): return _tok(72, 430)
def sfx_tok2(): return _tok(74, 480)
def sfx_tok3(): return _tok(76, 535)


def _tap(f0, f1, midi_note):
    """손맛 좋은 말랑한 톡/뾱 소리."""
    m = render_midi(
        [(0, 12, midi_note, 0.0, 0.16, 86)],
        bpm=200, rev_room=0.18, rev_level=0.14, tail=0.08, max_sec=0.11,
    )
    pop = bub(f0, f1, 0.052, p=2.4)
    return lp(mix((pop, 0.0, 0.95), (m, 0.0, 0.55)), 3800)


def sfx_tap1(): return _tap(360, 560, 72)
def sfx_tap2(): return _tap(410, 630, 74)
def sfx_tap3(): return _tap(465, 710, 76)


def sfx_pick():
    """물건/친구 집어 들 때 귀여운 '뾱↑!'."""
    m = render_midi(
        [(0, 45, 76, 0.0, 0.18, 92)],  # Pizzicato Strings E5
        bpm=200, rev_room=0.20, rev_level=0.15, tail=0.10, max_sec=0.14,
    )
    p = bub(390, 820, 0.072, p=2.0)
    return lp(mix((p, 0.0, 1.0), (m, 0.008, 0.52)), 3800)


def sfx_grab():
    """포근하게 쏙 잡기."""
    p = bub(260, 520, 0.078, p=2.0)
    w = wood_pop(320, 0.055)
    soft = bp(pink(0.065), 350, 1300) * env(0.065, 0.006, 0.01, p=2.4)
    return lp(mix((p, 0.0, 0.9), (w, 0.0, 0.55), (soft, 0.0, 0.30)), 3200)


def sfx_whoosh():
    """만화 속도감 '휘이익~!' (부드러운 바람 스윕 + 귀여운 휘슬)."""
    d = 0.34
    t = T(d)
    w_freq = curve(d, [(0, 260), (d * 0.42, 1350), (d, 420)])
    air = sweep(pink(d), w_freq, q=2.2, kind="band") * env(d, 0.035, 0.04, p=1.5)
    wh_f = curve(d, [(0, 340), (d * 0.45, 860), (d, 440)])
    whistle = (osc(wh_f, kind="sin") + 0.16 * osc(wh_f * 2.0, kind="sin")) * env(d, 0.035, 0.03, p=1.8)
    y = lp(air * 0.72 + whistle * 0.38, 3000)
    return save("whoosh", _zero_align(y), rms=0.14, trim=False)


def sfx_poof():
    """변신/등장 '뽕~ 뾰롱!' (푹신 쿠션 팝 + 작은 첼레스타 반짝)."""
    m = render_midi(
        [(0, 8, 79, 0.06, 0.32, 84), (0, 8, 84, 0.18, 0.45, 88)],  # Celesta G5 -> C6
        bpm=180, rev_room=0.35, rev_level=0.28, tail=0.20, max_sec=0.42,
    )
    puff = bp(pink(0.24), 240, 1300) * env(0.24, 0.010, 0.02, p=2.2)
    pop = bub(210, 480, 0.095, p=1.9)
    return lp(mix((pop, 0.0, 0.95), (puff, 0.015, 0.65), (m, 0.02, 0.75)), 4000)


def sfx_click():
    """경쾌한 장난감 스위치 '딸-깍!'."""
    a = wood_pop(620, 0.032)
    b = wood_pop(920, 0.036)
    snap = bp(noise(0.018), 1200, 2800) * env(0.018, 0.001, 0, p=3.5)
    return lp(mix((a, 0.0, 0.85), (snap, 0.0, 0.30), (b, 0.038, 0.95)), 3600)


def sfx_hum():
    """쓰다듬을 때 포근하고 귀여운 '음~♪' 허밍."""
    d = 0.46
    t = T(d)
    f0 = curve(d, [(0, 290), (d * 0.38, 355), (d * 0.72, 342), (d, 315)]) * (1.0 + 0.012 * np.sin(2 * np.pi * 5.2 * t))
    f1 = curve(d, [(0, 420), (d * 0.5, 520), (d, 440)])
    f2 = curve(d, [(0, 1100), (d * 0.5, 1320), (d, 1120)])
    y = formant_voice(f0, f1, f2, d, bright=0.20) * env(d, 0.045, 0.08, p=1.4)
    return save("hum", lp(y, 2600), rms=0.13)


# ---- 2. 치찰음/고주파 순화 + 재미 강화 ----
def sfx_spray():
    """보들보들 분무기 '쉬익~ 쉬익~' (귀 쏘이는 2.5kHz↑ 대폭 순화)."""
    d = 0.82
    x = sil(d)
    for st in (0.04, 0.43):
        sd = 0.25
        ff = curve(sd, [(0, 1450), (sd * 0.35, 1950), (sd, 1050)])
        jet = sweep(pink(sd), ff, q=1.5, kind="band") * env(sd, 0.018, 0.04, p=1.8)
        drop1 = bub(620, 1150, 0.035, p=2.6)
        drop2 = bub(780, 1350, 0.030, p=2.8)
        x = mix((x, 0.0, 1.0), (jet, st, 0.95), (drop1, st + 0.05, 0.24), (drop2, st + 0.13, 0.18))
    return _norm_loop(lp(x, 2600), "spray", rms=0.12, fade=0.06)


def sfx_sizzle():
    """따뜻한 프라이팬 '지글보글~' (치찰음 없이 포근한 요리 소리)."""
    rng = np.random.default_rng(707)
    d = 2.6
    base = bp(pink(d), 450, 2100) * 0.48
    # 느린 기름결 흔들림
    t = T(d)
    base *= 0.82 + 0.18 * np.sin(2 * np.pi * 2.3 * t)
    ev = [(base, 0.0, 1.0)]
    for _ in range(95):
        pos = float(rng.uniform(0.02, d - 0.08))
        f0 = float(rng.uniform(550, 1400))
        if rng.random() < 0.45:
            ev.append((bub(f0 * 0.65, f0 * 1.18, 0.026, p=2.8), pos, float(rng.uniform(0.14, 0.32))))
        else:
            cr = bp(pink(0.022), 700, 2300) * env(0.022, 0.002, 0, p=3.2)
            ev.append((cr, pos, float(rng.uniform(0.20, 0.45))))
    return _norm_loop(lp(mix(*ev), 2500), "sizzle", rms=0.12, fade=0.14)


def sfx_rip():
    """포장지/종이 찢기 '찌이익!' (중역대 바삭함 살리고 고역 순화)."""
    rng = np.random.default_rng(811)
    d = 0.28
    ff = curve(d, [(0, 900), (d * 0.65, 1750), (d, 1100)])
    base = sweep(pink(d), ff, q=1.8, kind="band") * env(d, 0.010, 0.04, p=1.6)
    ev = [(base, 0.0, 0.85)]
    for i in range(14):
        pos = i * (d - 0.04) / 14.0 + float(rng.uniform(0, 0.008))
        c = bp(pink(0.018), 600, 2200) * env(0.018, 0.001, 0, p=3.0)
        ev.append((c, pos, float(rng.uniform(0.35, 0.72))))
    return lp(mix(*ev), 2600)


def sfx_stick():
    """찰싹/쫍! 만화 붙기 소리 (거친 노이즈 대신 귀여운 흡착 팝)."""
    p1 = bub(480, 210, 0.065, p=2.2)
    p2 = bub(260, 640, 0.058, p=2.3)
    body = wood_pop(290, 0.055)
    soft = bp(pink(0.05), 400, 1400) * env(0.05, 0.004, 0, p=2.6)
    return lp(mix((p1, 0.0, 0.85), (body, 0.01, 0.60), (soft, 0.015, 0.30), (p2, 0.052, 0.88)), 2800)


def sfx_chug():
    """장난감 증기기관차 '칙-칙-폭-폭!' 루프 (부드러운 스팀 + 나무 바퀴)."""
    d = 1.60
    beats = [
        (0.02, 720, 1.00, 320),   # 칙! (강)
        (0.42, 920, 0.68, 390),   # 칙
        (0.82, 620, 0.92, 280),   # 폭! (중강)
        (1.22, 860, 0.65, 360),   # 폭
    ]
    ev = []
    for pos, fc, amp, wh in beats:
        sd = 0.24
        st = bp(pink(sd), fc * 0.55, min(2200, fc * 2.1)) * env(sd, 0.012, 0.03, p=2.0)
        tk = wood_pop(wh, 0.045)
        ev.append((st, pos, amp))
        ev.append((tk, pos, amp * 0.42))
    return _norm_loop(lp(mix(*ev), 2400), "chug", rms=0.14, fade=0.10)


def sfx_blow():
    """입으로 '후우~' 부드러운 바람 불기."""
    d = 0.46
    ff = curve(d, [(0, 420), (d * 0.35, 820), (d * 0.8, 680), (d, 380)])
    air = sweep(pink(d), ff, q=2.4, kind="band") * env(d, 0.05, 0.12, p=1.4)
    wh = osc(curve(d, [(0, 460), (d * 0.4, 620), (d, 420)]), kind="sin") * env(d, 0.05, 0.10, p=1.6)
    return lp(air * 0.9 + wh * 0.18, 2200)


def sfx_icecrack():
    """얼음 '쩌적-쨍!' (귀 안 찌르는 맑은 유리·얼음 3연타)."""
    m = render_midi(
        [
            (0, 8, 84, 0.00, 0.18, 88),   # Celesta C6
            (0, 8, 88, 0.08, 0.18, 94),   # E6
            (0, 8, 91, 0.15, 0.32, 98),   # G6
        ],
        bpm=180, rev_room=0.30, rev_level=0.25, tail=0.16, max_sec=0.34,
    )
    c1 = wood_pop(1150, 0.030)
    c2 = wood_pop(1520, 0.028)
    cr = bp(pink(0.05), 1100, 2600) * env(0.05, 0.002, 0, p=3.0)
    return lp(mix((c1, 0.0, 0.72), (cr, 0.02, 0.35), (c2, 0.065, 0.68), (m, 0.01, 0.85)), 3800)


def sfx_freeze():
    """반짝 얼어붙는 '샤라랑~ 꽁!' (첼레스타 반짝 아르페지오)."""
    m = render_midi(
        [
            (0, 8, 84, 0.00, 0.25, 84),
            (0, 8, 88, 0.10, 0.25, 86),
            (0, 8, 91, 0.20, 0.25, 88),
            (0, 8, 96, 0.30, 0.55, 92),
        ],
        bpm=200, rev_room=0.38, rev_level=0.30, tail=0.25, max_sec=0.62,
    )
    shimmer = bp(pink(0.32), 1400, 3000) * env(0.32, 0.04, 0.05, p=1.8)
    return lp(mix((m, 0.0, 1.0), (shimmer, 0.03, 0.25)), 4200)


# ---- 3. 태블릿 스피커 저역 배음 보강 ----
def sfx_thud():
    """푹신하지만 태블릿 스피커에서도 또렷한 '쿵!' (150~350Hz 배음 보강)."""
    d = 0.28
    f = curve(d, [(0, 155), (0.035, 96), (d, 64)])
    low = (
        osc(f, kind="sin") * 0.70
        + osc(f * 2.0, kind="sin") * 0.55     # 190~310Hz: 태블릿 스피커 핵심 대역
        + osc(f * 3.0, kind="tri") * 0.22     # 285~465Hz: 따스한 타격감
    ) * env(d, 0.004, 0.015, p=2.4)
    cush = bp(pink(0.10), 180, 750) * env(0.10, 0.004, 0.01, p=2.8)
    return lp(mix((low, 0.0, 1.0), (cush, 0.0, 0.42)), 1600)


def sfx_heartbeat():
    """청진기 '두근-두근!' (태블릿 소형 스피커에서도 또렷하게 들리는 배음 보강)."""
    def beat(scale=1.0):
        d = 0.16
        f = curve(d, [(0, 95 * scale), (0.045, 72 * scale), (d, 58 * scale)])
        y = (
            osc(f, kind="sin") * 0.60
            + osc(f * 2.0, kind="sin") * 0.75   # 144~190Hz
            + osc(f * 3.0, kind="sin") * 0.48   # 216~285Hz
            + osc(f * 4.0, kind="sin") * 0.20   # 288~380Hz
        ) * env(d, 0.008, 0.02, p=2.4)
        return lp(y, 700)
    return lp(mix((beat(1.0), 0.02, 1.0), (beat(1.12), 0.21, 0.78)), 750)


# ---- 4. 물방울 / 늘이기 / 전자음 / 환경음 ----
def sfx_bubble():
    """다채롭고 귀여운 뽀글뽀글 물방울 루프."""
    rng = np.random.default_rng(909)
    d = 2.0
    ev = []
    # 18개 물방울을 리듬감 있게 배치
    for i in range(18):
        pos = i * (d / 18.0) + float(rng.uniform(0.0, 0.045))
        if pos > d - 0.10:
            pos -= d - 0.12
        f0 = float(rng.choice([240, 290, 340, 410, 480])) * float(rng.uniform(0.92, 1.08))
        bd = float(rng.uniform(0.055, 0.095))
        ev.append((bub(f0, f0 * float(rng.uniform(1.85, 2.35)), bd, p=1.9), pos, float(rng.uniform(0.55, 0.95))))
    water = bp(pink(d), 260, 1100) * 0.16
    ev.append((water, 0.0, 1.0))
    return _norm_loop(lp(mix(*ev), 3200), "bubble", rms=0.14, fade=0.14)


def sfx_stretchL():
    """말랑말랑 고무줄 늘이기 루프 (단조롭지 않게 부드러운 탄성 굴곡)."""
    d = 2.4
    t = T(d)
    # 4번의 부드러운 탄성 물결
    f0 = 185.0 + 48.0 * np.sin(2 * np.pi * (2.0 / d) * t) + 18.0 * np.sin(2 * np.pi * (4.0 / d) * t + 0.6)
    f1 = f0 * 2.2 + 90.0
    f2 = f0 * 4.0 + 180.0
    y = formant_voice(f0, f1, f2, d, bright=0.22) * (0.72 + 0.28 * np.sin(2 * np.pi * (2.0 / d) * t + 0.3))
    return _norm_loop(lp(y, 2000), "stretchL", rms=0.13, fade=0.14)


def sfx_beep():
    """귀여운 체온계/장난감 '띠-링! 띠-링!' (따뜻한 첼레스타)."""
    m = render_midi(
        [
            (0, 8, 76, 0.00, 0.22, 86),   # Celesta E5
            (0, 8, 81, 0.24, 0.34, 92),   # A5
        ],
        bpm=180, rev_room=0.25, rev_level=0.18, tail=0.18, max_sec=0.38,
    )
    return lp(m, 3400)


def sfx_rain():
    """포근한 빗소리 루프 (마당·기차 비 날씨 배경음 겸용)."""
    rng = np.random.default_rng(1204)
    d = 3.2
    t = T(d)
    bed = bp(pink(d), 320, 2200) * (0.85 + 0.15 * np.sin(2 * np.pi * (1.0 / d) * t))
    ev = [(bed, 0.0, 0.78)]
    for _ in range(36):
        pos = float(rng.uniform(0.02, d - 0.08))
        f0 = float(rng.uniform(520, 1050))
        ev.append((bub(f0, f0 * 1.45, 0.028, p=2.6), pos, float(rng.uniform(0.08, 0.22))))
    return _norm_loop(lp(mix(*ev), 2600), "rain", rms=0.11, fade=0.20)


def sfx_crickets():
    """여름밤 마당·기차 밤 풍경용 포근한 귀뚜라미 루프 (귀 안 찌르는 부드러운 톤)."""
    d = 3.2
    t = T(d)
    x = sil(d)
    # 멀리서 귀뚤-귀뚤- (2450Hz 부드러운 사인/삼각, 고역 3.5kHz↑ 차단)
    def chirp(pos, freq=2420.0, pulses=4, amp=0.65):
        nonlocal x
        for k in range(pulses):
            pd = 0.048
            pt = T(pd)
            f = curve(pd, [(0, freq * 0.98), (pd * 0.5, freq * 1.02), (pd, freq * 0.97)])
            p = (osc(f, kind="sin") * 0.85 + osc(f * 1.5, kind="sin") * 0.10) * env(pd, 0.008, 0.012, p=1.5)
            x = mix((x, 0.0, 1.0), (p, pos + k * 0.068, amp * (0.85 + 0.15 * (k % 2))))

    for pos, freq, amp in [
        (0.18, 2380, 0.75), (0.62, 2380, 0.70), (1.06, 2380, 0.68),
        (1.68, 2560, 0.52), (2.14, 2560, 0.55), (2.62, 2380, 0.72),
    ]:
        chirp(pos, freq=freq, pulses=4, amp=amp)
    night_air = bp(pink(d), 220, 850) * 0.12
    x = mix((x, 0.0, 0.85), (night_air, 0.0, 1.0))
    return _norm_loop(lp(x, 3400), "crickets", rms=0.095, fade=0.20)


def sfx_thunder():
    """유아가 안 놀라는 둥글고 포근한 먼 천둥 '우르릉~ 쿵~'."""
    d = 1.65
    t = T(d)
    # 부드러운 롤링 구름 울림 (태블릿 가청용 140~480Hz 중심)
    roll = bp(pink(d), 95, 520) * (
        0.55 * np.exp(-((t - 0.28) / 0.22) ** 2)
        + 0.85 * np.exp(-((t - 0.62) / 0.30) ** 2)
        + 0.45 * np.exp(-((t - 1.12) / 0.35) ** 2)
    )
    f = curve(d, [(0, 125), (0.5, 95), (d, 72)])
    hum_low = (osc(f, kind="sin") * 0.5 + osc(f * 2.0, kind="sin") * 0.55 + osc(f * 3.0, kind="sin") * 0.22)
    hum_low *= np.exp(-((t - 0.55) / 0.42) ** 2) * 0.45
    y = lp((roll + hum_low) * env(d, 0.08, 0.20, p=1.3), 780)
    return save("thunder", y, rms=0.14)


JOBS = {
    "tok1": sfx_tok1, "tok2": sfx_tok2, "tok3": sfx_tok3,
    "tap1": sfx_tap1, "tap2": sfx_tap2, "tap3": sfx_tap3,
    "pick": sfx_pick, "grab": sfx_grab, "whoosh": sfx_whoosh,
    "poof": sfx_poof, "click": sfx_click, "hum": sfx_hum,
    "spray": sfx_spray, "sizzle": sfx_sizzle, "rip": sfx_rip,
    "stick": sfx_stick, "chug": sfx_chug, "blow": sfx_blow,
    "icecrack": sfx_icecrack, "freeze": sfx_freeze,
    "thud": sfx_thud, "heartbeat": sfx_heartbeat,
    "bubble": sfx_bubble, "stretchL": sfx_stretchL, "beep": sfx_beep,
    "rain": sfx_rain, "crickets": sfx_crickets, "thunder": sfx_thunder,
}

if __name__ == "__main__":
    print(f"총 {len(JOBS)}개 핵심 효과음 리디자인 시작...")
    run(JOBS)
    print("완료!")
