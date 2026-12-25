"""유주 놀이터 유아용 재밌는 효과음 리디자인 생성기 (FluidSynth 실제 악기 + 만화 DSP 하이브리드).

실행: python tools/world/sfx_fun.py [이름1,이름2,...]
"""
import math
import os
import subprocess
import sys
import tempfile
import wave

import mido
import numpy as np
from scipy import signal as sg

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snd import SR, T, sil, noise, pink, curve, env, osc, lp, hp, bp, res, sweep, mix, room, bell, loopable, save, run

SF2 = r"C:\Users\kimju\tools\soundfonts\MuseScore_General.sf2"
FLUIDSYNTH = r"C:\Users\kimju\tools\bin\fluidsynth.cmd"
TPB = 480


def render_midi(notes, bpm=120, rev_room=0.35, rev_level=0.30, tail=0.35, max_sec=None):
    """notes: list of (ch, prog, pitch, beat_start, beat_dur, vel) -> mono float array."""
    mid = mido.MidiFile(ticks_per_beat=TPB)
    tr = mido.MidiTrack()
    mid.tracks.append(tr)
    tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm), time=0))
    seen_ch = {}
    evs = []
    for ch, prog, pitch, b0, bd, vel in notes:
        if ch != 9 and ch not in seen_ch:
            seen_ch[ch] = prog
            tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=7, value=115, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=91, value=45, time=0))
        t0 = max(0, int(round(b0 * TPB)))
        t1 = max(t0 + 18, int(round((b0 + bd) * TPB)))
        v = max(1, min(127, int(vel)))
        evs.append((t0, 2, mido.Message("note_on", channel=ch, note=int(pitch), velocity=v)))
        evs.append((t1, 1, mido.Message("note_off", channel=ch, note=int(pitch), velocity=0)))
    evs.sort(key=lambda x: (x[0], x[1]))
    prev = 0
    for tk, _, m in evs:
        tr.append(m.copy(time=max(0, tk - prev)))
        prev = tk
    tr.append(mido.MetaMessage("end_of_track", time=int(TPB * tail * (bpm / 60.0))))

    with tempfile.TemporaryDirectory() as td:
        mp = os.path.join(td, "x.mid")
        wp = os.path.join(td, "x.wav")
        mid.save(mp)
        subprocess.run(
            [
                FLUIDSYNTH, "-ni", "-T", "wav", "-F", wp, "-r", str(SR), "-g", "0.9",
                "-R", "1", "-C", "0",
                "-o", f"synth.reverb.room-size={rev_room}",
                "-o", "synth.reverb.damp=0.55",
                "-o", f"synth.reverb.level={rev_level}",
                SF2, mp,
            ],
            check=True, capture_output=True,
        )
        with wave.open(wp, "rb") as w:
            ch = w.getnchannels()
            raw = w.readframes(w.getnframes())
        x = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
        if ch == 2:
            x = x.reshape(-1, 2).mean(axis=1)
        x = lp(x, 9500)
        if max_sec is not None and len(x) > int(max_sec * SR):
            x = x[:int(max_sec * SR)].copy()
            fo = min(int(0.18 * SR), len(x) // 4)
            x[-fo:] *= np.linspace(1.0, 0.0, fo)
        return x


# ---- 공통 만화 DSP 빌더 ----
def bub(f0, f1, d=0.075, p=1.8):
    """동글동글 만화 물방울/팝."""
    f = curve(d, [(0, f0), (d * 0.72, f1), (d, f1 * 1.06)])
    x = osc(f, kind="sin") + 0.22 * osc(f * 2.0, kind="sin")
    return lp(x * env(d, 0.004, 0, p=p), 4200)


def formant_voice(f0_arr, f1_arr, f2_arr, d, bright=0.35):
    """부드러운 만화 보컬/포먼트 파형(삼각+사인+배음 -> 이중 공명)."""
    src = osc(f0_arr, kind="tri") * 0.65 + osc(f0_arr, kind="sin") * 0.35
    if bright > 0:
        src += osc(f0_arr * 2.0, kind="sin") * bright
    y1 = sweep(src, f1_arr, q=3.5, kind="band")
    y2 = sweep(src, f2_arr, q=4.2, kind="band")
    return lp(y1 * 0.75 + y2 * 0.45 + src * 0.22, 3400)


def wood_pop(f0, d=0.065):
    """코코넛/우드블록 느낌의 동그란 타격."""
    f = curve(d, [(0, f0 * 1.18), (0.015, f0), (d, f0 * 0.92)])
    x = osc(f, kind="sin") * env(d, 0.002, 0, p=2.8) + 0.32 * osc(f * 2.75, kind="sin") * env(d, 0.001, 0, p=5.0)
    return lp(x, 3800)


# =====================================================================
# 1. 실제 악기(FluidSynth) 축하 / 반짝임 / 마법 / 만화 악기 효과음 (14개)
# =====================================================================
def sfx_tada():
    """신나는 꼬마 축제 팡파레 (마림바+호른+글로켄슈필+트라이앵글!)."""
    # 160 BPM: 0.375s/beat
    notes = [
        # 짧은 두근 팀파니/마림바 예비타 + 밝은 팡파레(C5-G5 -> C6)
        (0, 12, 60, 0.00, 0.22, 95),   # Marimba C4
        (0, 12, 64, 0.16, 0.22, 100),  # E4
        (0, 12, 67, 0.32, 0.22, 105),  # G4
        (1, 60, 60, 0.00, 0.35, 78),   # French Horn warm C4
        (1, 60, 67, 0.35, 0.25, 86),   # G4
        # 팡파레 본 화음 (C5+E5+G5+C6)
        (1, 60, 60, 0.62, 1.35, 92),
        (1, 60, 64, 0.62, 1.35, 88),
        (1, 60, 67, 0.62, 1.35, 90),
        (0, 12, 72, 0.62, 0.90, 112),
        # 반짝반짝 글로켄슈필 상행 아르페지오!
        (2, 9, 72, 0.62, 0.65, 92),
        (2, 9, 76, 0.78, 0.65, 96),
        (2, 9, 79, 0.94, 0.70, 102),
        (2, 9, 84, 1.12, 1.15, 108),
        # 트라이앵글 딩!
        (9, 0, 81, 0.64, 0.80, 88),
        (9, 0, 81, 1.14, 0.90, 76),
    ]
    return render_midi(notes, bpm=160, rev_room=0.42, rev_level=0.30, tail=0.4, max_sec=1.55)


def sfx_yay():
    """만세! 실로폰+글로켄슈필 도-미-솔-도! + 꼬마 손뼉 짝짝짝!"""
    notes = [
        (0, 13, 72, 0.00, 0.25, 100),  # Xylophone C5
        (0, 13, 76, 0.20, 0.25, 105),  # E5
        (0, 13, 79, 0.40, 0.25, 110),  # G5
        (0, 13, 84, 0.60, 0.65, 118),  # C6
        (1, 9, 84, 0.60, 0.95, 102),   # Glockenspiel C6 sparkle
        (1, 9, 88, 0.74, 0.85, 84),    # E6
        (9, 0, 81, 0.62, 0.70, 75),    # Triangle
    ]
    mel = render_midi(notes, bpm=175, rev_room=0.38, rev_level=0.28, tail=0.35, max_sec=1.15)
    # 따뜻한 손뼉 3연타 (2명이 엇갈려 치듯 더블링)
    def clap():
        d = 0.075
        return lp(bp(noise(d), 750, 2600) * env(d, 0.003, 0, p=3.8) + osc(380, d) * env(d, 0.002, 0, p=6.0) * 0.25, 3200)
    claps = mix(
        (clap(), 0.02, 0.45), (clap(), 0.036, 0.35),
        (clap(), 0.14, 0.50), (clap(), 0.155, 0.38),
        (clap(), 0.26, 0.62), (clap(), 0.278, 0.48),
    )
    return mix((mel, 0.0, 1.0), (claps, 0.0, 0.55))


def sfx_sparkle():
    """요정 가루 흩날리는 하프+글로켄슈필 반짝임!"""
    notes = [
        (0, 46, 72, 0.00, 0.55, 86),  # Harp C5
        (0, 46, 74, 0.08, 0.55, 88),  # D5
        (0, 46, 76, 0.16, 0.55, 92),  # E5
        (0, 46, 79, 0.24, 0.65, 96),  # G5
        (0, 46, 84, 0.32, 0.85, 100), # C6
        (1, 9, 79, 0.14, 0.55, 82),   # Glock G5
        (1, 9, 84, 0.26, 0.65, 90),   # C6
        (1, 9, 88, 0.38, 0.75, 94),   # E6
        (1, 9, 91, 0.50, 0.90, 88),   # G6
    ]
    return render_midi(notes, bpm=180, rev_room=0.45, rev_level=0.34, tail=0.35, max_sec=1.15)


def sfx_star():
    """별똥별 반짝반짝 첼레스타+글로켄슈필 시머!"""
    notes = [
        (0, 8, 76, 0.00, 0.55, 90),   # Celesta E5
        (0, 8, 80, 0.11, 0.55, 94),   # G#5
        (0, 8, 83, 0.22, 0.60, 98),   # B5
        (0, 8, 88, 0.33, 0.90, 104),  # E6
        (1, 9, 88, 0.35, 0.95, 82),   # Glock E6
        (1, 9, 92, 0.48, 0.85, 72),   # G#6
    ]
    x = render_midi(notes, bpm=180, rev_room=0.48, rev_level=0.35, tail=0.35, max_sec=1.15)
    t = np.arange(len(x)) / SR
    return x * (0.90 + 0.10 * np.sin(2 * np.pi * 7.5 * t))


def sfx_magic():
    """요술봉 꿈결같은 하프+첼레스타 상승 스윕!"""
    scale = [67, 69, 71, 72, 74, 76, 79, 81, 83, 84, 88, 91]
    notes = []
    for i, p in enumerate(scale):
        b = i * 0.085
        vel = 68 + i * 3
        notes.append((0, 46, p, b, 0.65, vel))
        if i >= 4 and i % 2 == 0:
            notes.append((1, 8, p, b + 0.03, 0.75, vel - 6))
    # 마지막 반짝 3화음
    notes.extend([
        (1, 8, 84, 1.05, 1.1, 96),
        (1, 8, 88, 1.12, 1.1, 92),
        (2, 9, 91, 1.20, 1.2, 86),
    ])
    x = render_midi(notes, bpm=150, rev_room=0.50, rev_level=0.38, tail=0.45, max_sec=1.75)
    t = np.arange(len(x)) / SR
    return x * (0.92 + 0.08 * np.sin(2 * np.pi * 6.5 * t))


def sfx_heart():
    """사랑스러운 '두근- 띠링♥' 첼레스타+하프!"""
    notes = [
        (0, 8, 72, 0.10, 0.45, 92),   # Celesta C5
        (0, 8, 79, 0.34, 0.90, 102),  # G5
        (1, 46, 64, 0.10, 0.50, 74),  # Harp E4
        (1, 46, 72, 0.34, 0.85, 80),  # C5
        (2, 9, 91, 0.38, 0.85, 62),   # Soft high sparkle G6
    ]
    mel = render_midi(notes, bpm=130, rev_room=0.44, rev_level=0.32, tail=0.35, max_sec=1.05)
    # 아주 포근한 '두근' 저역+배음
    d = 0.08
    thump = (osc(curve(d, [(0, 150), (d, 95)])) + 0.45 * osc(curve(d, [(0, 300), (d, 190)]))) * env(d, 0.006, 0, p=3.0)
    return mix((thump, 0.0, 0.38), (mel, 0.0, 1.0))


def sfx_ding():
    """맑고 기분 좋은 '딩~동!' 첼레스타+마림바!"""
    notes = [
        (0, 8, 76, 0.00, 0.42, 96),   # E5
        (0, 8, 84, 0.24, 0.95, 106),  # C6
        (1, 12, 76, 0.00, 0.35, 86),  # Marimba warmth
        (1, 12, 84, 0.24, 0.55, 92),
        (2, 9, 84, 0.25, 0.90, 72),   # Glock sparkle
    ]
    return render_midi(notes, bpm=160, rev_room=0.42, rev_level=0.32, tail=0.35, max_sec=1.10)


def sfx_jingle():
    """찰랑찰랑 맑은 썰매방울 + 글로켄슈필!"""
    notes = [
        (9, 0, 83, 0.00, 0.25, 92),
        (9, 0, 83, 0.18, 0.25, 82),
        (9, 0, 83, 0.34, 0.35, 96),
        (9, 0, 83, 0.52, 0.45, 78),
        (0, 9, 86, 0.02, 0.45, 78),
        (0, 9, 91, 0.20, 0.55, 86),
        (0, 9, 95, 0.36, 0.70, 82),
    ]
    return render_midi(notes, bpm=150, rev_room=0.45, rev_level=0.36, tail=0.5)


def sfx_bellbig():
    """포근하게 울리는 마당 큰 종 '때앵~ 웅~'."""
    d = 1.55
    t = T(d)
    # 220Hz/440Hz/660Hz 따뜻한 맥놀이 + 나무망치 타격
    body = (
        osc(293.66, d) * np.exp(-t * 2.2) * 0.55
        + (osc(587.33, d) + 0.7 * osc(590.2, d)) * np.exp(-t * 2.8) * 0.45
        + osc(881.0, d) * np.exp(-t * 4.2) * 0.28
        + osc(1174.6, d) * np.exp(-t * 5.8) * 0.14
    )
    hit = wood_pop(260, 0.055) * 0.55
    return lp(room(mix((hit, 0.0, 1.0), (body, 0.002, 1.0)), wet=0.18, d=0.45), 4800)


def sfx_alarm():
    """장난감 시계가 몸을 흔들며 '따르르릉~ 딩!'."""
    notes = []
    # G5-B5-D6 통통 6연타
    seq = [79, 83, 79, 83, 79, 86]
    for i, p in enumerate(seq):
        notes.append((0, 9, p, i * 0.16, 0.18, 92 + i * 3))
        notes.append((1, 13, p - 12, i * 0.16, 0.16, 86))
    notes.append((9, 0, 81, 0.80, 0.65, 82))
    return render_midi(notes, bpm=175, rev_room=0.35, rev_level=0.28, tail=0.45)


def sfx_dizzy():
    """만화 별이 핑~ 빙글빙글! 실로폰+글로켄슈필+와블 휘슬."""
    seq = [79, 83, 86, 83, 79, 82, 85, 82, 77, 81, 84, 79]
    notes = [(0, 13, p, i * 0.14, 0.18, 86 - i * 2) for i, p in enumerate(seq)]
    notes += [(1, 9, p, i * 0.14 + 0.03, 0.22, 62) for i, p in enumerate(seq[::2])]
    xylo = render_midi(notes, bpm=170, rev_room=0.42, rev_level=0.32, tail=0.4)
    # 핑~ 도는 만화 사인 와블
    d = 0.82
    t = T(d)
    lfo = np.sin(2 * np.pi * curve(d, [(0, 5.5), (d, 9.5)]) * t)
    f = curve(d, [(0, 880), (d, 560)]) * (1.0 + 0.11 * lfo)
    wob = lp(osc(f, kind="sin") * env(d, 0.04, 0.3, p=1.8), 2600)
    return mix((xylo, 0.0, 0.85), (wob, 0.0, 0.42))


def sfx_scale():
    """체중계 바늘 톡톡톡 흔들리다 '딩~!'."""
    ticks = []
    f_seq = [420, 540, 460, 520, 480, 505, 492, 500]
    t = 0.0
    for i, f in enumerate(f_seq):
        ticks.append((wood_pop(f, 0.045), t, 0.65 - i * 0.04))
        t += 0.075 + i * 0.008
    ding = render_midi([(0, 8, 79, 0, 0.25, 88), (0, 8, 84, 0.18, 0.75, 102), (9, 0, 81, 0.18, 0.6, 75)], bpm=165, tail=0.4)
    return mix(*ticks, (ding, t + 0.03, 0.95))


def sfx_drumroll():
    """서커스 두구두구두구 가속 드럼롤 + 톡!"""
    notes = []
    b = 0.0
    step = 0.18
    for i in range(18):
        vel = int(52 + i * 3.5)
        notes.append((9, 0, 38 if i % 2 == 0 else 40, b, 0.12, min(112, vel)))
        b += step
        step = max(0.085, step * 0.93)
    notes.append((9, 0, 49, b + 0.04, 0.8, 76))  # 부드러운 심벌 챵!
    notes.append((0, 12, 72, b + 0.04, 0.4, 95))
    return lp(render_midi(notes, bpm=165, rev_room=0.32, rev_level=0.22, tail=0.35, max_sec=1.85), 6500)


def sfx_firework():
    """피유우우~ 펑! 반짝반짝반짝~ 꼬마 폭죽!"""
    # 1. 피유우~ 상승 휘슬 (0.0 ~ 0.42s)
    d1 = 0.42
    f1 = curve(d1, [(0, 420), (0.36, 1550), (d1, 1780)])
    whistle = (osc(f1) * 0.65 + bp(pink(d1), 1000, 2600) * 0.22) * env(d1, 0.03, 0.15, p=1.5)
    # 2. 둥근 펑! 폭죽 펀치 (0.40s)
    d2 = 0.35
    boom = (osc(curve(d2, [(0, 190), (0.06, 85), (d2, 50)])) * 0.75
            + osc(curve(d2, [(0, 380), (0.06, 170), (d2, 100)])) * 0.35
            + lp(pink(d2), 1400) * 0.65) * env(d2, 0.004, 0.02, p=3.0)
    # 3. 반짝반짝 별빛 글로켄슈필+하프 (0.45s~)
    notes = [
        (0, 9, 84, 0.00, 0.5, 96), (0, 9, 88, 0.09, 0.5, 92), (0, 9, 91, 0.18, 0.5, 98),
        (0, 9, 96, 0.27, 0.6, 88), (0, 9, 86, 0.36, 0.5, 84), (0, 9, 93, 0.46, 0.6, 80),
        (1, 46, 79, 0.04, 0.6, 84), (1, 46, 84, 0.14, 0.6, 88), (1, 46, 88, 0.24, 0.7, 86),
    ]
    spark = render_midi(notes, bpm=165, rev_room=0.58, rev_level=0.45, tail=0.6)
    return mix((whistle, 0.0, 0.65), (boom, 0.40, 0.95), (spark, 0.44, 0.95))


# =====================================================================
# 2. 웃음 (giggle1~3) — 기계 알림음 탈피! 까르륵 통통 아기 웃음
# =====================================================================
def _giggle(pitches, gaps, end_lift=1.18):
    parts = []
    t = 0.0
    for i, (f0, g) in enumerate(zip(pitches, gaps)):
        d = 0.095 if i < len(pitches) - 1 else 0.145
        # 각 음절 '히!' 피치 아치 (살짝 튀어 올랐다 내려옴, 마지막은 위로 치켜올림)
        if i == len(pitches) - 1:
            fc = curve(d, [(0, f0 * 0.92), (d * 0.38, f0 * 1.15), (d, f0 * end_lift)])
        else:
            fc = curve(d, [(0, f0 * 0.90), (d * 0.35, f0 * 1.18), (d, f0 * 0.96)])
        f1 = np.full(len(fc), 460.0 + i * 25.0)
        f2 = np.full(len(fc), 1750.0 + i * 60.0)
        # 'ㅎ' 부드러운 숨결 어택 + 밝은 '이/히' 모음 포먼트
        breath = bp(pink(0.032), 650, 2100) * env(0.032, 0.004, 0, p=2.2) * 0.32
        vox = formant_voice(fc, f1, f2, d, bright=0.30) * env(d, 0.010, 0.015, p=2.0)
        # 아주 여린 장난감 물방울 광택
        pop_hint = bub(f0 * 1.2, f0 * 1.8, 0.045) * 0.16
        syl = mix((breath, 0.0, 1.0), (vox, 0.012, 1.0), (pop_hint, 0.018, 1.0))
        parts.append((syl, t, 0.92 + (i % 2) * 0.10))
        t += g
    return lp(room(mix(*parts), wet=0.10, d=0.22), 3800)


def sfx_giggle1():
    return _giggle([520, 620, 560, 690], [0.095, 0.088, 0.105, 0.12], end_lift=1.22)


def sfx_giggle2():
    return _giggle([590, 510, 660, 740], [0.088, 0.102, 0.085, 0.12], end_lift=1.25)


def sfx_giggle3():
    return _giggle([480, 580, 650, 540, 710], [0.082, 0.078, 0.096, 0.086, 0.12], end_lift=1.20)


# =====================================================================
# 3. 방귀(fart1~3) & 트림(burp1~2) — 애들 최애 개그 사운드!
# =====================================================================
def _raspberry(d, rate_pts, body_pts, jitter=0.18, seed=1):
    """만화 방귀(고무풍선/입술 떨림) 물리 합성: 태블릿 스피커용 배음 풍성."""
    r = np.random.default_rng(seed)
    t = T(d)
    rate = curve(d, rate_pts)
    phase = np.cumsum(rate / SR)
    # 펄스 열 생성 + 미세 랜덤 흔들림
    idx = np.where(np.floor(phase[1:]) > np.floor(phase[:-1]))[0]
    imp = np.zeros(len(t))
    for k in idx:
        w = int(r.uniform(-jitter, jitter) * SR / max(rate[k], 30))
        j = np.clip(k + w, 0, len(t) - 1)
        imp[j] += r.uniform(0.75, 1.25)
    # 둥글고 통통한 저·중역 포먼트 공명 (태블릿 스피커 160~550Hz 핵심!)
    fc = curve(d, body_pts)
    x = sweep(imp, fc, q=2.6, kind="band") * 1.4 + sweep(imp, fc * 1.85, q=3.2, kind="band") * 0.75
    # 따뜻한 풍선 막 진동 톤 보강
    x += lp(osc(rate, kind="tri") * 0.35 + osc(rate * 2.0, kind="sin") * 0.25, 900)
    return lp(np.tanh(x * 1.4), 2100)


def _zero_align(y):
    """루프 파형을 가장 조용한 0교차점으로 원형 시프트해 루프 이음매와 원샷 시작·끝 모두 클릭 0으로."""
    idx = int(np.argmin(np.abs(y)))
    return np.roll(y, -idx)


def sfx_fart1():
    """루프 겸용 말랑 풍선 방귀 '뿌르르르~' (S.keep 루프 호환)."""
    d = 0.78
    # 루프가 자연스럽게 이어지도록 시작/끝 유사하게
    x = _raspberry(d, [(0, 88), (0.25, 98), (0.55, 84), (d, 88)], [(0, 260), (0.3, 340), (0.6, 250), (d, 260)], jitter=0.14, seed=11)
    y = _zero_align(loopable(x, fade=0.14))
    return save("fart1", y, rms=0.22, trim=False)


def sfx_fart2():
    """익살 대왕 방귀 '뿌우우웅~ 뚝-뚝-뽕!' (떨림 감속 + 끝 뽕!)."""
    d = 0.74
    main = _raspberry(
        d,
        [(0, 118), (0.18, 96), (0.38, 72), (0.56, 48), (d, 38)],
        [(0, 380), (0.20, 290), (0.45, 220), (d, 190)],
        jitter=0.20, seed=22,
    ) * env(d, 0.015, 0.45, p=1.6)
    tail_pop = bub(150, 340, 0.095, p=1.6)
    return mix((main, 0.0, 1.0), (tail_pop, 0.66, 0.65))


def sfx_fart3():
    """앙증맞은 아기 방귀 '삐이이익~?' (끝이 질문하듯 올라감!)."""
    d = 0.34
    main = _raspberry(
        d,
        [(0, 145), (0.14, 185), (0.26, 265), (d, 340)],
        [(0, 420), (0.18, 620), (d, 920)],
        jitter=0.12, seed=33,
    ) * env(d, 0.010, 0.18, p=1.4)
    squeak_end = bub(320, 720, 0.08, p=1.5)
    return lp(mix((main, 0.0, 0.95), (squeak_end, 0.25, 0.55)), 2400)


def sfx_burp1():
    """우스꽝스러운 '꺼어억~ 뾱!' 트림."""
    d = 0.54
    f0 = curve(d, [(0, 108), (0.12, 132), (0.32, 96), (d, 72)])
    f1 = curve(d, [(0, 420), (0.18, 680), (0.38, 480), (d, 320)])
    f2 = curve(d, [(0, 950), (0.20, 1320), (0.42, 920), (d, 760)])
    # 트림 특유의 낮은 펄스 진동 + 포먼트 '어->아->오'
    x = formant_voice(f0, f1, f2, d, bright=0.45) * env(d, 0.025, 0.28, p=1.6)
    # 뱃속 거품 2알 + 끝에 수줍은 '뾱!'
    b1 = bub(240, 460, 0.06)
    b2 = bub(310, 560, 0.055)
    shy = bub(360, 620, 0.065)
    return lp(mix((x, 0.0, 1.0), (b1, 0.06, 0.38), (b2, 0.26, 0.30), (shy, 0.50, 0.42)), 2600)


def sfx_burp2():
    """아기 동물의 짧은 '끄억~!' 트림."""
    d = 0.34
    f0 = curve(d, [(0, 128), (0.10, 168), (0.24, 118), (d, 96)])
    f1 = curve(d, [(0, 480), (0.14, 760), (d, 410)])
    f2 = curve(d, [(0, 1080), (0.16, 1480), (d, 880)])
    x = formant_voice(f0, f1, f2, d, bright=0.40) * env(d, 0.015, 0.16, p=1.8)
    b1 = bub(290, 540, 0.055)
    return lp(mix((x, 0.0, 1.0), (b1, 0.04, 0.35)), 2800)


# =====================================================================
# 4. 탄성 / 점프 / 충돌 / 미끄럼틀 (19개)
# =====================================================================
def sfx_boing():
    """진짜 만화 용수철 '띠요요요용~!' (탱글탱글 탄성!)."""
    d = 0.62
    t = T(d)
    # 급강하 후 2단 탄성 바운스 + 가속 비브라토
    base = curve(d, [(0, 460), (0.045, 195), (0.13, 410), (0.22, 310), (0.34, 460), (d, 510)])
    wob_f = curve(d, [(0, 11.0), (d, 19.0)])
    lfo = np.sin(2 * np.pi * np.cumsum(wob_f / SR))
    depth = np.exp(-t * 3.0) * 0.24
    f = base * (1.0 + depth * lfo)
    body = (osc(f, kind="tri") * 0.65 + osc(f, kind="sin") * 0.35 + osc(f * 2.0, kind="sin") * 0.22) * env(d, 0.004, 0.18, p=1.6)
    am = 0.78 + 0.22 * np.sin(2 * np.pi * np.cumsum(wob_f / SR))
    punch = wood_pop(210, 0.045) * 0.55
    return lp(mix((punch, 0.0, 1.0), (body * am, 0.0, 1.0)), 3600)


def sfx_tramp():
    """트램펄린 대왕 스프링 '부우~ 띠요옹~!'."""
    d = 0.68
    t = T(d)
    # 푹 꺼졌다가 크게 솟구치는 스프링
    base = curve(d, [(0, 175), (0.07, 115), (0.20, 340), (0.34, 290), (0.48, 410), (d, 440)])
    lfo = np.sin(2 * np.pi * 14.0 * t) * np.exp(-t * 2.8)
    f = base * (1.0 + 0.20 * lfo)
    spring = (osc(f, kind="tri") * 0.6 + osc(f * 2.0, kind="sin") * 0.35 + osc(f * 3.0, kind="sin") * 0.15) * env(d, 0.008, 0.20, p=1.5)
    thump = (osc(curve(0.14, [(0, 160), (0.14, 75)])) + 0.5 * osc(curve(0.14, [(0, 320), (0.14, 150)]))) * env(0.14, 0.004, 0, p=2.5)
    spark = bell(880, 0.28, v=0.22)
    return lp(mix((thump, 0.0, 0.72), (spring, 0.015, 0.95), (spark, 0.14, 0.55)), 3800)


def _squish(f0, fmid, fhi, d=0.19, seed=1):
    """말랑 젤리/슬라임 '말랑~ 쫍!'."""
    r = np.random.default_rng(seed)
    f = curve(d, [(0, f0), (d * 0.28, fmid), (d * 0.62, fhi), (d * 0.85, fmid * 1.15), (d, fhi * 1.08)])
    body = (osc(f, kind="tri") * 0.55 + osc(f, kind="sin") * 0.45 + osc(f * 2.0, kind="sin") * 0.18) * env(d, 0.008, 0.04, p=1.8)
    # 촉촉한 폼런트 공기 + 미니 거품 3알
    air_f = curve(d, [(0, 360), (d * 0.5, 920), (d, 520)])
    wet = sweep(pink(d), air_f, q=2.8, kind="band") * env(d, 0.012, 0.02, p=2.0) * 0.38
    b1 = bub(f0 * 1.6, fhi * 2.2, 0.045)
    b2 = bub(f0 * 2.0, fhi * 2.6, 0.040)
    b3 = bub(f0 * 1.3, fhi * 1.9, 0.050)
    return lp(mix((body, 0.0, 0.92), (wet, 0.0, 0.65), (b1, 0.03, 0.42), (b2, 0.075, 0.36), (b3, 0.115, 0.32)), 3000)


def sfx_squish1():
    return _squish(240, 165, 310, 0.19, seed=1)


def sfx_squish2():
    return _squish(285, 200, 365, 0.17, seed=2)


def sfx_squish3():
    return _squish(195, 138, 255, 0.21, seed=3)


def sfx_pop():
    """볼 튕기는 만화 '뾱!'."""
    d = 0.095
    f = curve(d, [(0, 290), (0.035, 920), (0.065, 1380), (d, 1180)])
    body = (osc(f, kind="sin") * 0.85 + osc(f * 2.0, kind="sin") * 0.20) * env(d, 0.003, 0.005, p=2.5)
    click = bp(pink(0.028), 1100, 2600) * env(0.028, 0.002, 0, p=3.5) * 0.40
    return lp(mix((body, 0.0, 1.0), (click, 0.018, 0.85)), 3800)


def sfx_boop():
    """코나 배를 콕! '뿝~!'."""
    d = 0.145
    f = curve(d, [(0, 260), (0.03, 520), (0.075, 420), (d, 780)])
    body = (osc(f, kind="sin") * 0.72 + osc(f, kind="tri") * 0.28 + osc(f * 2.0, kind="sin") * 0.15) * env(d, 0.004, 0.02, p=2.0)
    lip = bub(480, 920, 0.042)
    return lp(mix((body, 0.0, 0.95), (lip, 0.012, 0.40)), 3400)


def _hop(f0, f1, d=0.135):
    """깡충 점프 '톡-뿅!'."""
    kick = wood_pop(f0 * 1.4, 0.035) * 0.55
    f = curve(d, [(0, f0), (d * 0.45, f1 * 0.95), (d, f1)])
    jump = (osc(f, kind="sin") * 0.70 + osc(f, kind="tri") * 0.30 + osc(f * 2.0, kind="sin") * 0.18) * env(d, 0.006, 0.015, p=2.2)
    return lp(mix((kick, 0.0, 0.75), (jump, 0.012, 0.95)), 3200)


def sfx_hop1():
    return _hop(220, 460, 0.135)


def sfx_hop2():
    return _hop(265, 550, 0.125)


def sfx_hop3():
    return _hop(190, 395, 0.145)


def sfx_flop():
    """엉덩방아 '철썩-부웅~' (물풍선 흔들림!)."""
    d1 = 0.14
    land = (osc(curve(d1, [(0, 210), (d1, 82)])) * 0.75 + osc(curve(d1, [(0, 420), (d1, 164)])) * 0.35 + lp(pink(d1), 700) * 0.45) * env(d1, 0.004, 0.01, p=2.6)
    d2 = 0.24
    t2 = T(d2)
    wob = osc(curve(d2, [(0, 190), (0.09, 255), (0.16, 175), (d2, 220)]) * (1 + 0.08 * np.sin(2 * np.pi * 16 * t2)), kind="tri") * env(d2, 0.012, 0.04, p=1.8)
    return lp(mix((land, 0.0, 1.0), (wob, 0.10, 0.62)), 2400)


def sfx_bonk():
    """고무망치/코코넛 '통~ 뽕?' (아프지 않고 우스꽝스러움!)."""
    hit = wood_pop(360, 0.085)
    hit2 = wood_pop(220, 0.075)
    d = 0.16
    f = curve(d, [(0, 290), (0.05, 250), (d, 480)])
    boop_tail = (osc(f, kind="sin") * 0.75 + osc(f * 2.0, kind="sin") * 0.18) * env(d, 0.008, 0.02, p=1.8)
    return lp(mix((hit, 0.0, 0.95), (hit2, 0.0, 0.55), (boop_tail, 0.045, 0.58)), 3400)


def sfx_whee():
    """미끄럼틀/그네 '휘이이잉~!' (슬라이드 휘슬 + 끝 요들 꺾임!)."""
    d = 0.56
    t = T(d)
    base = curve(d, [(0, 380), (0.16, 760), (0.34, 1280), (0.43, 1140), (d, 1460)])
    vib = np.where(t > 0.28, np.sin(2 * np.pi * 9.5 * t) * 0.055, 0.0)
    f = base * (1.0 + vib)
    whistle = (osc(f, kind="sin") * 0.78 + osc(f, kind="tri") * 0.22) * env(d, 0.025, 0.28, p=1.6)
    breeze = sweep(pink(d), base * 1.15, q=3.0, kind="band") * env(d, 0.04, 0.2, p=1.8) * 0.22
    glint = bell(1396.9, 0.25, v=0.16)
    return lp(mix((whistle, 0.0, 0.95), (breeze, 0.0, 0.50), (glint, 0.34, 0.65)), 3800)


def sfx_slide():
    """미끄럼틀 내려오기 '슈우우웅~ 톡!' (바닥 착지 바운스!)."""
    d = 0.52
    f = curve(d, [(0, 1220), (0.28, 560), (d, 260)])
    whistle = (osc(f, kind="sin") * 0.75 + osc(f, kind="tri") * 0.25) * env(d, 0.02, 0.25, p=1.5)
    breeze = sweep(pink(d), f * 1.2, q=2.5, kind="band") * env(d, 0.03, 0.2, p=1.8) * 0.25
    land = bub(260, 440, 0.075, p=2.0)
    return lp(mix((whistle, 0.0, 0.92), (breeze, 0.0, 0.48), (land, 0.49, 0.72)), 3600)


def sfx_grow():
    """풍선/친구 '쑤우욱~ 뽕!' 커짐."""
    d = 0.58
    t = T(d)
    base = curve(d, [(0, 190), (0.42, 680), (0.50, 820), (d, 740)])
    pulse = 1.0 + 0.06 * np.sin(2 * np.pi * 8.0 * t)
    f = base * pulse
    body = (osc(f, kind="tri") * 0.6 + osc(f, kind="sin") * 0.4) * env(d, 0.02, 0.36, p=1.6)
    top = bub(660, 1020, 0.08)
    return lp(mix((body, 0.0, 0.90), (top, 0.48, 0.65)), 3400)


def sfx_shrink():
    """쪼르륵 작아지다 '뾱!'."""
    d = 0.46
    t = T(d)
    vib_r = curve(d, [(0, 8.0), (d, 17.0)])
    base = curve(d, [(0, 820), (0.34, 240), (d, 210)])
    f = base * (1.0 + 0.08 * np.sin(2 * np.pi * np.cumsum(vib_r / SR)))
    body = (osc(f, kind="sin") * 0.75 + osc(f, kind="tri") * 0.25) * env(d, 0.015, 0.22, p=1.8)
    end_pop = bub(520, 920, 0.065)
    return lp(mix((body, 0.0, 0.90), (end_pop, 0.37, 0.75)), 3400)


def sfx_stretch():
    """고무줄/치즈 '찌이이이익~ 웅!'."""
    d = 0.44
    t = T(d)
    f = curve(d, [(0, 185), (0.28, 410), (0.36, 355), (d, 385)]) * (1.0 + 0.05 * np.sin(2 * np.pi * 13 * t))
    body = (osc(f, kind="tri") * 0.55 + osc(f * 2.0, kind="sin") * 0.25) * env(d, 0.015, 0.26, p=1.8)
    rub = sweep(pink(d), curve(d, [(0, 480), (d, 1380)]), q=4.5, kind="band") * env(d, 0.02, 0.22, p=1.8) * 0.35
    b = bub(340, 620, 0.06)
    return lp(mix((body, 0.0, 0.92), (rub, 0.0, 0.58), (b, 0.36, 0.45)), 3000)


def sfx_toast():
    """토스터 식빵 '보잉~! 푹!' 튀어 오름."""
    d = 0.36
    t = T(d)
    f = curve(d, [(0, 260), (0.08, 660), (0.18, 540), (d, 620)]) * (1.0 + 0.09 * np.sin(2 * np.pi * 18 * t) * np.exp(-t * 6))
    spring = (osc(f, kind="tri") * 0.65 + osc(f * 2.0, kind="sin") * 0.25) * env(d, 0.004, 0.12, p=2.0)
    clink = bell(1180, 0.18, v=0.35)
    puff = lp(pink(0.10), 900) * env(0.10, 0.008, 0, p=2.5) * 0.40
    return lp(mix((clink, 0.0, 0.75), (spring, 0.01, 0.95), (puff, 0.24, 0.70)), 3800)


def sfx_appledrop():
    """사과 '통! 뽀잉~ 톡-톡'."""
    b1 = mix((wood_pop(260, 0.06), 0.0, 0.9), (bub(220, 420, 0.08), 0.01, 0.7))
    b2 = mix((wood_pop(340, 0.05), 0.0, 0.7), (bub(300, 520, 0.065), 0.008, 0.55))
    b3 = wood_pop(420, 0.04) * 0.5
    b4 = wood_pop(480, 0.035) * 0.35
    return lp(mix((b1, 0.0, 1.0), (b2, 0.17, 0.80), (b3, 0.29, 0.65), (b4, 0.38, 0.50)), 3400)


# =====================================================================
# 5. 재채기 / 하품 / 뽀뽀 / 파티 나팔 / 배꼬르륵 / 코킁 (7개)
# =====================================================================
def sfx_sneeze():
    """귀여운 만화 '흐읍- 에취~!'."""
    # 들숨 준비 (0.0 ~ 0.11s)
    d0 = 0.11
    inhale = (osc(curve(d0, [(0, 420), (d0, 880)])) * 0.35 + bp(pink(d0), 700, 1900) * 0.50) * env(d0, 0.02, 0.03, p=1.8)
    # '에-' 짧은 고음 (0.14s)
    d1 = 0.075
    eh = formant_voice(curve(d1, [(0, 520), (d1, 760)]), np.full(int(d1 * SR), 680.0), np.full(int(d1 * SR), 1850.0), d1, 0.25) * env(d1, 0.008, 0.02, p=1.8)
    # '취~!' 부드러운 파열 + 귀여운 하강 톤 (0.20s)
    d2 = 0.24
    burst = lp(bp(pink(d2), 900, 3200), 2800) * env(d2, 0.006, 0.04, p=2.2) * 0.85
    choo = formant_voice(curve(d2, [(0, 920), (0.08, 620), (d2, 340)]), curve(d2, [(0, 520), (d2, 320)]), curve(d2, [(0, 1900), (d2, 1100)]), d2, 0.20) * env(d2, 0.006, 0.05, p=2.2)
    return lp(mix((inhale, 0.0, 0.55), (eh, 0.13, 0.72), (burst, 0.19, 0.82), (choo, 0.19, 0.85)), 3400)


def sfx_ah():
    """재채기 전 기대감 '하아~앗!'."""
    d = 0.44
    f0 = curve(d, [(0, 340), (0.22, 460), (0.34, 520), (d, 680)])
    vox = formant_voice(f0, np.full(len(f0), 720.0), np.full(len(f0), 1350.0), d, 0.22) * env(d, 0.05, 0.22, p=1.8)
    air = sweep(pink(d), curve(d, [(0, 500), (d, 1300)]), q=2.0, kind="band") * env(d, 0.04, 0.20, p=1.8) * 0.35
    return lp(mix((vox, 0.0, 0.90), (air, 0.0, 0.55)), 3000)


def sfx_yawn():
    """아기 동물 포근한 '하아아~암~'."""
    d = 0.96
    t = T(d)
    f0 = curve(d, [(0, 360), (0.24, 510), (0.58, 430), (d, 255)]) * (1.0 + 0.025 * np.sin(2 * np.pi * 5.0 * t))
    f1 = curve(d, [(0, 680), (0.45, 760), (d, 340)])
    f2 = curve(d, [(0, 1280), (0.45, 1150), (d, 780)])
    vox = formant_voice(f0, f1, f2, d, bright=0.15) * env(d, 0.14, 0.42, p=1.8)
    sigh = lp(bp(pink(d), 260, 820), 900) * env(d, 0.12, 0.40, p=1.6) * 0.28
    return lp(mix((vox, 0.0, 0.95), (sigh, 0.0, 0.55)), 2400)


def sfx_kiss():
    """사랑스러운 '음~ 쪽!' 뽀뽀."""
    # 입술 모으기 '음~'
    d0 = 0.07
    mm = osc(curve(d0, [(0, 270), (d0, 440)]), kind="tri") * env(d0, 0.012, 0.02, p=2.0) * 0.35
    # 촉촉한 입술 떼기 '쪽-뽀!'
    p1 = bub(480, 1380, 0.065, p=2.2)
    p2 = bub(720, 1650, 0.050, p=2.6)
    smack = bp(pink(0.032), 1100, 2500) * env(0.032, 0.002, 0, p=3.8) * 0.45
    return lp(mix((mm, 0.0, 1.0), (p1, 0.055, 0.95), (smack, 0.060, 0.72), (p2, 0.088, 0.55)), 3400)


def sfx_toot():
    """만화 파티 나팔 '뿌! 뿌우우~왝!' (장난기 가득!)."""
    # 짧은 첫 음 '뿌!'
    d1 = 0.14
    f1 = curve(d1, [(0, 390), (0.04, 460), (d1, 440)])
    n1 = lp(osc(f1, kind="saw") * 0.55 + osc(f1, kind="tri") * 0.45, 1650) * env(d1, 0.010, 0.08, p=2.0)
    # 익살스러운 둘째 음 '뿌우우~왝!' (위로 꺾였다 우스꽝스럽게 내려감!)
    d2 = 0.46
    t2 = T(d2)
    f2 = curve(d2, [(0, 440), (0.07, 560), (0.24, 585), (0.34, 650), (d2, 370)]) * (1.0 + 0.035 * np.sin(2 * np.pi * 11 * t2))
    fc2 = curve(d2, [(0, 950), (0.18, 1750), (0.35, 1950), (d2, 900)])
    n2 = sweep(osc(f2, kind="saw") * 0.52 + osc(f2, kind="tri") * 0.48, fc2, q=1.8, kind="low") * env(d2, 0.012, 0.30, p=1.6)
    return lp(mix((n1, 0.0, 0.82), (n2, 0.18, 1.0)), 2500)


def sfx_tummy():
    """배고픈 뱃속 '꼬르륵~ 꾸르륵~' (루프 겸용)."""
    d = 1.10
    parts = [
        (bub(170, 340, 0.16, p=1.6), 0.04, 0.80),
        (bub(220, 410, 0.13, p=1.7), 0.18, 0.72),
        (bub(310, 175, 0.18, p=1.5), 0.34, 0.85),
        (bub(190, 360, 0.15, p=1.6), 0.58, 0.78),
        (bub(280, 155, 0.20, p=1.5), 0.74, 0.82),
    ]
    rumble = lp(osc(curve(d, [(0, 95), (0.5, 125), (d, 95)]), kind="tri") * 0.25, 320)
    x = mix((rumble, 0.0, 1.0), *parts)
    y = loopable(x, fade=0.16)
    return save("tummy", y, rms=0.18, trim=False)


def sfx_snort():
    """돼지/아기 웃음 '킁~!'."""
    d = 0.28
    x = _raspberry(d, [(0, 62), (0.14, 88), (d, 130)], [(0, 380), (0.16, 560), (d, 720)], jitter=0.15, seed=77)
    x *= env(d, 0.012, 0.14, p=1.8)
    end = bub(360, 640, 0.055)
    return lp(mix((x, 0.0, 0.95), (end, 0.22, 0.45)), 2400)


# =====================================================================
# 6. 물놀이 / 비눗방울 / 고무오리 / 진흙 (17개)
# =====================================================================
def _splash(big=False, seed=1):
    r = np.random.default_rng(seed)
    d = 0.52 if big else 0.34
    # 둥근 물풍선 '풍덩!' 펀치 + 거친 노이즈 줄인 부드러운 물보라
    p_d = 0.16 if big else 0.10
    punch = (osc(curve(p_d, [(0, 280 if not big else 190), (0.04, 150 if not big else 95), (p_d, 480 if not big else 360)])) * 0.75
             + osc(curve(p_d, [(0, 560 if not big else 380), (p_d, 720 if not big else 540)])) * 0.25) * env(p_d, 0.004, 0.01, p=2.2)
    wash = sweep(pink(d), curve(d, [(0, 1800), (d, 520)]), q=1.2, kind="low") * env(d, 0.008, 0.05, p=2.4) * 0.65
    # 펜타토닉 맑은 물방울들이 뽀글뽀글 튀어오름!
    pent = [523, 587, 659, 784, 880, 1046]
    parts = [(punch, 0.0, 0.92), (wash, 0.008, 0.78)]
    n_bub = 7 if big else 4
    for i in range(n_bub):
        f0 = pent[(i + seed) % len(pent)] * r.uniform(0.92, 1.08)
        t0 = 0.04 + i * (0.052 if big else 0.048) + r.uniform(0, 0.015)
        parts.append((bub(f0 * 0.72, f0 * 1.35, 0.065), t0, 0.55 - i * 0.04))
    return lp(mix(*parts), 3400)


def sfx_splash1(): return _splash(False, 1)
def sfx_splash2(): return _splash(False, 2)
def sfx_splash3(): return _splash(False, 3)
def sfx_splashB1(): return _splash(True, 4)
def sfx_splashB2(): return _splash(True, 5)


def sfx_plop():
    """물방울/풍덩 '뽕~ 뽀로롱!'."""
    d = 0.22
    f = curve(d, [(0, 380), (0.045, 165), (0.14, 920), (d, 1180)])
    body = (osc(f, kind="sin") * 0.78 + osc(f, kind="tri") * 0.22) * env(d, 0.004, 0.04, p=2.2)
    b2 = bub(640, 1280, 0.065)
    return lp(mix((body, 0.0, 1.0), (b2, 0.11, 0.45)), 3400)


def sfx_bubpop1():
    """비눗방울 보석처럼 '뽀옹!'."""
    p = bub(560, 1420, 0.075, p=2.2)
    glint = bell(1318.5, 0.12, v=0.26)
    return lp(mix((p, 0.0, 1.0), (glint, 0.015, 0.55)), 4000)


def sfx_bubpop2():
    """비눗방울 '뾰로롱!' 2연속 튕김."""
    p1 = bub(680, 1620, 0.068, p=2.3)
    p2 = bub(920, 1850, 0.055, p=2.5)
    glint = bell(1568.0, 0.12, v=0.22)
    return lp(mix((p1, 0.0, 1.0), (p2, 0.028, 0.52), (glint, 0.020, 0.45)), 4000)


def sfx_foampop():
    """거품 뽀록뽀록 뾱! 연쇄 팝."""
    parts = [
        (bub(420, 920, 0.045), 0.00, 0.72),
        (bub(520, 1120, 0.042), 0.055, 0.80),
        (bub(480, 1020, 0.040), 0.115, 0.70),
        (bub(620, 1340, 0.055), 0.185, 0.95),
    ]
    return lp(mix(*parts), 3600)


def sfx_blowbub():
    """후~ 불며 비눗방울 뽀글뽀글 뾰옹!"""
    d = 0.62
    breath = (sweep(pink(d), curve(d, [(0, 480), (d, 1050)]), q=1.8, kind="band") * 0.45
              + osc(curve(d, [(0, 320), (d, 520)]), kind="sin") * 0.15) * env(d, 0.05, 0.30, p=1.8)
    parts = [(breath, 0.0, 0.70)]
    freqs = [380, 460, 520, 620, 740, 880, 1120]
    for i, f0 in enumerate(freqs):
        parts.append((bub(f0 * 0.78, f0 * 1.45, 0.060), 0.08 + i * 0.072, 0.55 + i * 0.06))
    return lp(mix(*parts), 3600)


def _squeak(f0, f1, f2):
    """러버덕 고무오리 '삑-뾱!' (압착 + 복원 2단 애교!)."""
    d1 = 0.13
    t1 = T(d1)
    s1 = curve(d1, [(0, f0), (0.055, f1), (d1, f1 * 0.86)]) * (1 + 0.04 * np.sin(2 * np.pi * 24 * t1))
    a = (osc(s1, kind="tri") * 0.65 + osc(s1 * 2.0, kind="sin") * 0.25) * env(d1, 0.008, 0.05, p=2.0)
    d2 = 0.11
    s2 = curve(d2, [(0, f2 * 0.85), (0.045, f2 * 1.18), (d2, f2 * 0.94)])
    b = (osc(s2, kind="tri") * 0.65 + osc(s2, kind="sin") * 0.35) * env(d2, 0.008, 0.03, p=2.2)
    return lp(mix((a, 0.0, 0.95), (b, 0.135, 0.78)), 2800)


def sfx_squeak1(): return _squeak(520, 860, 680)
def sfx_squeak2(): return _squeak(410, 690, 540)


def _mud(f_base, seed=1):
    """진흙/젤리 '철퍼덕-쩍! 뽀글!'."""
    d = 0.26
    thump = (osc(curve(0.11, [(0, f_base), (0.11, f_base * 0.48)])) * 0.75
             + osc(curve(0.11, [(0, f_base * 2), (0.11, f_base * 0.96)])) * 0.35) * env(0.11, 0.004, 0, p=2.6)
    suck = sweep(pink(d), curve(d, [(0, 260), (0.09, 860), (0.18, 340), (d, 720)]), q=3.2, kind="band") * env(d, 0.015, 0.08, p=2.0) * 0.75
    b1 = bub(220 + seed * 30, 520 + seed * 40, 0.065)
    b2 = bub(340 + seed * 20, 680 + seed * 30, 0.055)
    return lp(mix((thump, 0.0, 0.90), (suck, 0.02, 0.85), (b1, 0.11, 0.65), (b2, 0.18, 0.55)), 2600)


def sfx_mud1(): return _mud(175, 1)
def sfx_mud2(): return _mud(215, 2)


def sfx_splat():
    """만화 슬랩스틱 '철퍼덕! 쫍-뽀글!'."""
    d = 0.28
    hit = np.tanh((osc(curve(0.12, [(0, 240), (0.12, 72)])) * 0.9 + lp(pink(0.12), 1100) * 0.65) * 1.4) * env(0.12, 0.003, 0.01, p=2.8)
    b1 = bub(480, 210, 0.08, p=1.6)   # 아래로 꺼지는 버블
    b2 = bub(260, 620, 0.07, p=1.8)   # 위로 튀는 버블
    b3 = bub(380, 860, 0.06, p=2.0)
    return lp(mix((hit, 0.0, 1.0), (b1, 0.05, 0.62), (b2, 0.11, 0.68), (b3, 0.18, 0.52)), 2800)


def sfx_wipe():
    """유리/얼굴 '뽀득-뽀도독 반짝!' (루프 겸용)."""
    d = 0.68
    s1 = osc(curve(0.15, [(0, 560), (0.09, 980), (0.15, 840)]), kind="tri") * env(0.15, 0.012, 0.05, p=2.0)
    s2 = osc(curve(0.17, [(0, 660), (0.10, 1240), (0.17, 1080)]), kind="tri") * env(0.17, 0.012, 0.06, p=2.0)
    glint = bell(1396.9, 0.14, v=0.22)
    x = lp(mix((s1, 0.05, 0.72), (s2, 0.28, 0.85), (glint, 0.42, 0.50), (sil(d), 0.0, 0.0)), 2600)
    return save("wipe", x, rms=0.14, trim=False)


def sfx_flush():
    """변기 물 내려가다 마지막에 '꾸르륵~ 꼴깍!'."""
    d = 1.95
    wash = sweep(pink(d), curve(d, [(0, 1400), (0.7, 900), (1.3, 600), (d, 380)]), q=1.2, kind="low") * env(d, 0.08, 1.15, p=1.6) * 0.72
    # 마지막 1.15~1.85s 유쾌한 꾸르륵~ 꼴깍!
    parts = [
        (wash, 0.0, 1.0),
        (bub(240, 440, 0.12), 1.12, 0.65),
        (bub(340, 210, 0.14), 1.26, 0.70),
        (bub(260, 520, 0.13), 1.42, 0.75),
        (bub(420, 240, 0.16), 1.56, 0.72),
        (bub(360, 740, 0.11), 1.74, 0.82),
    ]
    return lp(mix(*parts), 2600)


# =====================================================================
# 7. 먹기 / 마시기 / 팝콘 / 씨뱉기 (17개)
# =====================================================================
def _bite(seed=1, small=False):
    """만화 과자 '와그작!' / 작은 한입 '오독오독!' (치찰음 없이 통통)."""
    r = np.random.default_rng(seed)
    scale = 1.28 if small else 1.0
    n_bits = 3 if small else 4
    parts = [
        # 입에 쏙 들어가는 작은 뾱 + 턱 맞물림 공명
        (bub(280 * scale, 520 * scale, 0.032), 0.0, 0.42),
        (wood_pop(210 * scale, 0.045), 0.015, 0.62),
    ]
    t = 0.018
    for i in range(n_bits):
        d = 0.034 if small else 0.044
        fc = r.uniform(620, 1650) * scale
        cr = bp(pink(d), fc * 0.65, min(2600, fc * 1.45)) * env(d, 0.002, 0, p=3.6) * 0.85
        wd = wood_pop(fc * 0.55, d) * 0.65
        parts.append((cr + wd, t, 0.88 - i * 0.08))
        t += r.uniform(0.028, 0.048) * (0.82 if small else 1.0)
    # 끝에 귀여운 오물 공명
    parts.append((bub(240 * scale, 160 * scale, 0.055), t, 0.36))
    return lp(mix(*parts), 2800)


def sfx_chomp(): return _bite(10, small=False)
def sfx_crunch1(): return _bite(11, small=False)
def sfx_crunch2(): return _bite(12, small=False)
def sfx_crunch3(): return _bite(13, small=False)
def sfx_crunch4(): return _bite(14, small=False)
def sfx_crunchS1(): return _bite(21, small=True)
def sfx_crunchS2(): return _bite(22, small=True)
def sfx_crunchS3(): return _bite(23, small=True)


def sfx_munch():
    """오물오물 아삭아삭 3연타 (리듬+피치 변주!)."""
    return mix(
        (_bite(31, small=True), 0.00, 0.90),
        (bub(420, 680, 0.04), 0.12, 0.35),
        (_bite(32, small=False), 0.17, 1.00),
        (bub(360, 580, 0.04), 0.31, 0.32),
        (_bite(33, small=True), 0.36, 0.85),
    )


def sfx_gulp():
    """'꿀꺽! 뾱!' 목 넘김 + 뱃속 도착 방울!"""
    b1 = bub(240, 560, 0.085, p=1.8)
    b2 = bub(440, 145, 0.115, p=1.7)
    th = (osc(curve(0.08, [(0, 130), (0.08, 85)])) + 0.5 * osc(curve(0.08, [(0, 260), (0.08, 170)]))) * env(0.08, 0.005, 0, p=2.5)
    arrive = bub(320, 580, 0.065, p=2.0)
    return lp(mix((b1, 0.0, 0.95), (b2, 0.08, 1.0), (th, 0.08, 0.55), (arrive, 0.23, 0.58)), 2800)


def sfx_glug():
    """꼴깍꼴깍꼴깍~ 뾱!"""
    parts = []
    gaps = [0.13, 0.11, 0.14, 0.11, 0.12]
    t = 0.0
    for i, g in enumerate(gaps):
        f = 240 + (i % 3) * 45
        parts.append((bub(f, f * 1.9, 0.075), t, 0.85))
        parts.append((bub(f * 1.6, f * 0.72, 0.085), t + 0.045, 0.75))
        t += g
    parts.append((bub(420, 780, 0.065), t + 0.02, 0.65))
    return lp(mix(*parts), 2800)


def sfx_slurp():
    """빨대 '쪼오옥~ 쪽!' 점점 빨라지는 거품 + 입술 쪽!"""
    d = 0.64
    air = sweep(pink(d), curve(d, [(0, 620), (d, 1950)]), q=2.4, kind="band") * env(d, 0.03, 0.42, p=1.6) * 0.45
    parts = [(air, 0.0, 0.85)]
    t = 0.02
    step = 0.055
    for i in range(13):
        f0 = 320 + i * 58
        parts.append((bub(f0, f0 * 1.55, 0.038), t, 0.52 + i * 0.03))
        t += step
        step = max(0.026, step * 0.93)
    end_kiss = bub(680, 1580, 0.065, p=2.2)
    parts.append((end_kiss, t + 0.01, 0.95))
    return lp(mix(*parts), 3400)


def sfx_honey():
    """꿀 쫀득하게 늘어나다 '톡-뽀옹!' (루프 겸용)."""
    d = 0.64
    t = T(d)
    f = curve(d, [(0, 210), (0.38, 420), (0.50, 320), (d, 210)]) * (1 + 0.05 * np.sin(2 * np.pi * 11 * t))
    goo = sweep(osc(f, kind="tri") * 0.65 + pink(d) * 0.25, curve(d, [(0, 360), (0.4, 880), (d, 360)]), q=3.0, kind="band")
    b1 = bub(360, 780, 0.065)
    b2 = bub(480, 960, 0.055)
    x = lp(mix((goo, 0.0, 0.85), (b1, 0.22, 0.52), (b2, 0.46, 0.58)), 2800)
    y = _zero_align(loopable(x, fade=0.14))
    return save("honey", y, rms=0.18, trim=False)


def sfx_popcorn():
    """팝콘 통통 '폭-폭-푱-폭!' (루프 겸용)."""
    pent = [523, 587, 659, 784, 880, 1046]
    parts = [(sil(1.15), 0.0, 0.0)]
    times = [0.06, 0.19, 0.28, 0.45, 0.56, 0.64, 0.82, 0.95, 1.04]
    for i, t0 in enumerate(times):
        f = pent[i % len(pent)]
        p = mix((bub(f * 0.55, f * 1.25, 0.042, p=2.6), 0.0, 1.0), (wood_pop(f * 0.9, 0.035), 0.0, 0.55))
        parts.append((p, t0, 0.72 + (i % 3) * 0.12))
    x = lp(mix(*parts), 3400)
    y = loopable(x, fade=0.12)
    return save("popcorn", y, rms=0.16, trim=False)


def sfx_popone():
    """팝콘 하나 '뽕! 통-통-톡!'."""
    p = mix((bub(300, 820, 0.055, p=2.2), 0.0, 1.0), (wood_pop(460, 0.045), 0.0, 0.6))
    b1 = wood_pop(520, 0.040) * 0.58
    b2 = wood_pop(600, 0.035) * 0.42
    b3 = wood_pop(690, 0.030) * 0.28
    return lp(mix((p, 0.0, 1.0), (b1, 0.09, 0.8), (b2, 0.16, 0.65), (b3, 0.22, 0.5)), 3400)


def _spit(hi=False):
    """만화 씨 뱉기 '퉤! 톡-톡-톡!'."""
    k = 1.25 if hi else 1.0
    d0 = 0.095
    t0 = T(d0)
    lip = (osc(curve(d0, [(0, 320 * k), (d0, 860 * k)]), kind="tri") * (0.7 + 0.3 * np.sin(2 * np.pi * 26 * t0))
           + bp(pink(d0), 900, 2400) * 0.45) * env(d0, 0.004, 0.02, p=2.4)
    seeds = [
        (wood_pop(520 * k, 0.035), 0.11, 0.68),
        (wood_pop(640 * k, 0.032), 0.16, 0.58),
        (wood_pop(760 * k, 0.028), 0.20, 0.45),
    ]
    return lp(mix((lip, 0.0, 1.0), *seeds), 3400)


def sfx_spit1(): return _spit(False)
def sfx_spit2(): return _spit(True)


JOBS = {
    # 실제 악기 + 반짝임 (14)
    "tada": sfx_tada, "yay": sfx_yay, "sparkle": sfx_sparkle, "star": sfx_star,
    "magic": sfx_magic, "heart": sfx_heart, "ding": sfx_ding, "jingle": sfx_jingle,
    "bellbig": sfx_bellbig, "alarm": sfx_alarm, "dizzy": sfx_dizzy, "scale": sfx_scale,
    "drumroll": sfx_drumroll, "firework": sfx_firework,
    # 웃음 (3)
    "giggle1": sfx_giggle1, "giggle2": sfx_giggle2, "giggle3": sfx_giggle3,
    # 방귀 & 트림 (5)
    "fart1": sfx_fart1, "fart2": sfx_fart2, "fart3": sfx_fart3,
    "burp1": sfx_burp1, "burp2": sfx_burp2,
    # 탄성 / 점프 / 충돌 / 미끄럼틀 (19)
    "boing": sfx_boing, "tramp": sfx_tramp,
    "squish1": sfx_squish1, "squish2": sfx_squish2, "squish3": sfx_squish3,
    "pop": sfx_pop, "boop": sfx_boop,
    "hop1": sfx_hop1, "hop2": sfx_hop2, "hop3": sfx_hop3,
    "flop": sfx_flop, "bonk": sfx_bonk, "whee": sfx_whee, "slide": sfx_slide,
    "grow": sfx_grow, "shrink": sfx_shrink, "stretch": sfx_stretch,
    "toast": sfx_toast, "appledrop": sfx_appledrop,
    # 재채기 / 하품 / 뽀뽀 / 나팔 / 배꼬르륵 / 코킁 (7)
    "sneeze": sfx_sneeze, "ah": sfx_ah, "yawn": sfx_yawn, "kiss": sfx_kiss,
    "toot": sfx_toot, "tummy": sfx_tummy, "snort": sfx_snort,
    # 물놀이 / 비눗방울 / 고무오리 / 진흙 (17)
    "splash1": sfx_splash1, "splash2": sfx_splash2, "splash3": sfx_splash3,
    "splashB1": sfx_splashB1, "splashB2": sfx_splashB2, "plop": sfx_plop,
    "bubpop1": sfx_bubpop1, "bubpop2": sfx_bubpop2, "foampop": sfx_foampop, "blowbub": sfx_blowbub,
    "squeak1": sfx_squeak1, "squeak2": sfx_squeak2,
    "mud1": sfx_mud1, "mud2": sfx_mud2, "splat": sfx_splat, "wipe": sfx_wipe, "flush": sfx_flush,
    # 먹기 / 마시기 / 팝콘 / 씨뱉기 (17)
    "chomp": sfx_chomp, "munch": sfx_munch,
    "crunch1": sfx_crunch1, "crunch2": sfx_crunch2, "crunch3": sfx_crunch3, "crunch4": sfx_crunch4,
    "crunchS1": sfx_crunchS1, "crunchS2": sfx_crunchS2, "crunchS3": sfx_crunchS3,
    "gulp": sfx_gulp, "glug": sfx_glug, "slurp": sfx_slurp, "honey": sfx_honey,
    "popcorn": sfx_popcorn, "popone": sfx_popone, "spit1": sfx_spit1, "spit2": sfx_spit2,
}

if __name__ == "__main__":
    print(f"총 {len(JOBS)}개 유아용 재밌는 효과음 생성 시작...")
    run(JOBS)
    print("완료!")
