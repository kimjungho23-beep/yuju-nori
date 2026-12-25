"""유주 놀이터 오리지널 유아 배경음악 10곡 생성기.

FluidSynth + MuseScore_General.sf2 로 실제 어쿠스틱 악기 음색을 렌더링하고
따뜻한 마스터링(EQ, 소프트 리미터, 곡별 체감 음량 맞춤)을 거쳐 music/*.mp3 로 저장합니다.
"""
import math
import os
import random
import subprocess
import sys
import tempfile
import wave

import mido
import numpy as np
from scipy.signal import butter, sosfiltfilt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "music")
SF2 = r"C:\Users\kimju\tools\soundfonts\MuseScore_General.sf2"
FLUIDSYNTH = r"C:\Users\kimju\tools\bin\fluidsynth.cmd"
FFMPEG = r"C:\Users\kimju\tools\bin\ffmpeg.cmd"

TPB = 480  # ticks per beat
SR = 44100


# ---- 음계/코드 헬퍼 ----
NOTE_MAP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def n(name):
    """'C4', 'Bb3', 'F#5' 같은 음표 이름을 MIDI 번호로 변환."""
    if isinstance(name, int):
        return name
    base = NOTE_MAP[name[0].upper()]
    idx = 1
    if idx < len(name) and name[idx] in ("#", "b"):
        base += 1 if name[idx] == "#" else -1
        idx += 1
    octv = int(name[idx:])
    return (octv + 1) * 12 + base


def chord_notes(root, kind="maj", octv=4):
    """화음 음정 리스트 반환."""
    r = n(f"{root}{octv}")
    ivs = {
        "maj": [0, 4, 7],
        "min": [0, 3, 7],
        "7": [0, 4, 7, 10],
        "maj7": [0, 4, 7, 11],
        "min7": [0, 3, 7, 10],
        "add9": [0, 4, 7, 14],
        "6": [0, 4, 7, 9],
        "sus4": [0, 5, 7],
        "dim": [0, 3, 6],
    }[kind]
    return [r + i for i in ivs]


class Song:
    """간결하고 표현력 있는 다중 트랙 MIDI 빌더."""

    def __init__(self, bpm, beats_per_bar=4, seed=42):
        self.bpm = bpm
        self.bpb = beats_per_bar
        self.rng = random.Random(seed)
        self.events = []  # (tick, order, msg)
        self.channels = {}  # ch -> (program, vol, pan, rev)

    def setup(self, ch, program, vol=100, pan=64, rev=48, chorus=12):
        self.channels[ch] = (program, vol, pan, rev, chorus)

    def _t(self, beat, human=0.0):
        j = self.rng.uniform(-human, human) if human > 0 else 0.0
        return max(0, int(round((beat + j) * TPB)))

    def note(self, ch, pitch, beat, dur, vel=80, human=0.012, vjit=5):
        if pitch is None:
            return
        p = n(pitch) if isinstance(pitch, str) else int(pitch)
        v = max(12, min(124, int(vel + self.rng.randint(-vjit, vjit))))
        t0 = self._t(beat, human)
        t1 = max(t0 + 24, int(round((beat + dur) * TPB)))
        self.events.append((t0, 2, mido.Message("note_on", channel=ch, note=p, velocity=v)))
        self.events.append((t1, 1, mido.Message("note_off", channel=ch, note=p, velocity=0)))

    def perc(self, drum, beat, vel=65, human=0.01):
        v = max(10, min(120, int(vel + self.rng.randint(-4, 4))))
        t0 = self._t(beat, human)
        t1 = t0 + 120
        self.events.append((t0, 2, mido.Message("note_on", channel=9, note=drum, velocity=v)))
        self.events.append((t1, 1, mido.Message("note_off", channel=9, note=drum, velocity=0)))

    def strum(self, ch, pitches, beat, dur, vel=70, spread=0.045):
        for i, p in enumerate(pitches):
            self.note(ch, p, beat + i * spread, max(0.15, dur - i * spread), vel=vel - i * 2, human=0.006, vjit=3)

    def arp(self, ch, pitches, beat, step, dur, vel=66):
        for i, p in enumerate(pitches):
            self.note(ch, p, beat + i * step, dur, vel=vel - (i % 2) * 5, human=0.008, vjit=4)

    def melody(self, ch, phrase, start_beat, base_vel=88, leg=0.88):
        """phrase: [(pitch_or_None, dur_beats[, vel_mult]), ...]"""
        b = start_beat
        total = sum(item[1] for item in phrase)
        for item in phrase:
            p, d = item[0], item[1]
            vm = item[2] if len(item) > 2 else 1.0
            if p is not None:
                # 프레이즈 아치형 강약(가운데가 살짝 도톰하고 끝이 부드럽게)
                pos = (b - start_beat) / max(0.01, total)
                arch = 0.90 + 0.14 * math.sin(pos * math.pi)
                # 강박 강조
                in_bar = b % self.bpb
                accent = 1.06 if in_bar < 0.05 else (1.02 if abs(in_bar - 2.0) < 0.05 else 0.95)
                v = int(base_vel * vm * arch * accent)
                self.note(ch, p, b, max(0.1, d * leg), vel=v, human=0.012, vjit=4)
            b += d
        return b

    def save_midi(self, path):
        mid = mido.MidiFile(ticks_per_beat=TPB)
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        tr.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(self.bpm), time=0))
        tr.append(mido.MetaMessage("time_signature", numerator=self.bpb, denominator=4, time=0))
        for ch, (prog, vol, pan, rev, cho) in sorted(self.channels.items()):
            if ch != 9:
                tr.append(mido.Message("program_change", channel=ch, program=prog, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=7, value=vol, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=10, value=pan, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=91, value=rev, time=0))
            tr.append(mido.Message("control_change", channel=ch, control=93, value=cho, time=0))
        self.events.sort(key=lambda x: (x[0], x[1]))
        prev = 0
        for tick, _, msg in self.events:
            tr.append(msg.copy(time=max(0, tick - prev)))
            prev = tick
        # 잔향 여운 2초 확보
        tr.append(mido.MetaMessage("end_of_track", time=int(TPB * 3)))
        mid.save(path)


# ---- 마스터링 & MP3 출력 ----
def render_song(song, name, target_db=-16.0, warm_lp=9500, rev_room=0.45, rev_level=0.35):
    with tempfile.TemporaryDirectory() as td:
        mid_path = os.path.join(td, f"{name}.mid")
        wav_path = os.path.join(td, f"{name}.wav")
        master_wav = os.path.join(td, f"{name}_m.wav")
        song.save_midi(mid_path)

        cmd = [
            FLUIDSYNTH, "-ni",
            "-T", "wav",
            "-F", wav_path,
            "-r", str(SR),
            "-g", "0.65",
            "-R", "1", "-C", "1",
            "-o", f"synth.reverb.room-size={rev_room}",
            "-o", "synth.reverb.damp=0.45",
            "-o", f"synth.reverb.level={rev_level}",
            "-o", "synth.chorus.level=0.25",
            SF2, mid_path,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0 or not os.path.exists(wav_path):
            raise RuntimeError(f"FluidSynth failed for {name}: {res.stderr}")

        with wave.open(wav_path, "rb") as w:
            ch = w.getnchannels()
            sw = w.getsampwidth()
            sr = w.getframerate()
            raw = w.readframes(w.getnframes())
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
        if ch == 2:
            data = data.reshape(-1, 2)
        else:
            data = np.column_stack([data, data])

        # 앞뒤 무음 트리밍 (앞 15ms 여유, 끝 자연 잔향까지 보존 후 부드러운 페이드)
        env = np.max(np.abs(data), axis=1)
        nz = np.where(env > 1.5e-4)[0]
        if len(nz) > 0:
            i0 = max(0, nz[0] - int(sr * 0.02))
            i1 = min(len(data), nz[-1] + int(sr * 0.35))
            data = data[i0:i1]

        # 55Hz 하이패스 + 따뜻한 고역 롤오프 (유아 귀 보호)
        hp = butter(2, 55.0 / (sr / 2), btype="high", output="sos")
        lp = butter(2, warm_lp / (sr / 2), btype="low", output="sos")
        for c in range(2):
            data[:, c] = sosfiltfilt(hp, data[:, c])
            data[:, c] = sosfiltfilt(lp, data[:, c])

        # 페이드 인 25ms, 페이드 아웃 550ms
        fi = min(int(sr * 0.025), len(data) // 8)
        fo = min(int(sr * 0.55), len(data) // 4)
        if fi > 0:
            data[:fi] *= np.linspace(0.0, 1.0, fi)[:, None]
        if fo > 0:
            data[-fo:] *= np.linspace(1.0, 0.0, fo)[:, None]

        # 활동 구간 RMS 기준 음량 맞추기
        active = env[i0:i1] if len(nz) > 0 else env
        mask = active > 0.004
        rms = float(np.sqrt(np.mean(data[mask] ** 2))) if np.any(mask) else float(np.sqrt(np.mean(data ** 2)))
        target_lin = 10.0 ** (target_db / 20.0)
        if rms > 1e-6:
            data *= target_lin / rms

        # 부드러운 소프트 리미터 (MP3 인코딩 오버슈트 감안해 피크 <= -2.1 dBFS, 클리핑 0%)
        ceiling = 0.78
        data = ceiling * np.tanh(data / ceiling)

        # WAV 저장 후 MP3(128k stereo) 변환
        pcm = np.clip(data * 32767.0, -32768, 32767).astype(np.int16)
        with wave.open(master_wav, "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(pcm.tobytes())

        os.makedirs(OUT_DIR, exist_ok=True)
        out_mp3 = os.path.join(OUT_DIR, f"{name}.mp3")
        fres = subprocess.run(
            [FFMPEG, "-y", "-i", master_wav, "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", "44100", out_mp3],
            capture_output=True, text=True,
        )
        if fres.returncode != 0:
            raise RuntimeError(f"FFmpeg failed for {name}: {fres.stderr}")
        dur = len(data) / sr
        final_rms = 20 * math.log10(max(1e-7, float(np.sqrt(np.mean(data ** 2)))))
        peak = 20 * math.log10(max(1e-7, float(np.max(np.abs(data)))))
        print(f"  {name}.mp3 : {dur:5.1f}s | RMS {final_rms:5.1f} dB | Peak {peak:5.1f} dB | {os.path.getsize(out_mp3)//1024} KB")


# =====================================================================
# 1. sunshine.mp3 — 햇살 마당 / 홈 메인 테마 (C major, 108 BPM)
#    마림바 + 나일론 기타(우쿨렐레) + 피치카토 베이스 + 글로켄슈필 + 우드블록
# =====================================================================
def make_sunshine():
    s = Song(bpm=108, beats_per_bar=4, seed=101)
    s.setup(0, 12, vol=110, pan=62, rev=42)   # Marimba (lead)
    s.setup(1, 24, vol=82, pan=44, rev=48)    # Nylon Guitar (ukulele strum)
    s.setup(2, 45, vol=80, pan=64, rev=38)    # Pizzicato Bass
    s.setup(3, 9, vol=68, pan=84, rev=62)     # Glockenspiel (sparkle)
    s.setup(4, 73, vol=72, pan=74, rev=58)    # Flute (counter melody)
    s.setup(9, 0, vol=66, pan=64, rev=25)     # Light woodblock / shaker

    # A section chords (8 bars): C | G | Am | F | C | F | Dm7 | G7
    prog_A = [("C", "maj"), ("G", "maj"), ("A", "min"), ("F", "maj"),
              ("C", "maj"), ("F", "maj"), ("D", "min7"), ("G", "7")]
    prog_A2 = [("C", "maj"), ("G", "maj"), ("A", "min"), ("F", "maj"),
               ("C", "maj"), ("G", "maj"), ("C", "add9"), ("C", "maj")]
    # B section chords (8 bars): F | C | Dm7 | G | F | Em | Dm7 | G7
    prog_B = [("F", "maj"), ("C", "maj"), ("D", "min7"), ("G", "maj"),
              ("F", "maj"), ("E", "min"), ("D", "min7"), ("G", "7")]

    mel_A1 = [
        ("E5", 0.5), ("G5", 0.5), ("A5", 1.0), ("G5", 0.5), ("E5", 0.5), ("D5", 1.0),
        ("D5", 0.5), ("E5", 0.5), ("G5", 1.0), ("E5", 1.5), (None, 0.5),
        ("C5", 0.5), ("D5", 0.5), ("E5", 1.0), ("G5", 0.5), ("E5", 0.5), ("C5", 1.0),
        ("A4", 0.5), ("C5", 0.5), ("D5", 1.0), ("C5", 1.5), (None, 0.5),
        ("E5", 0.5), ("G5", 0.5), ("C6", 1.0), ("A5", 0.5), ("G5", 0.5), ("E5", 1.0),
        ("F5", 0.5), ("A5", 0.5), ("G5", 0.5), ("F5", 0.5), ("E5", 1.5), (None, 0.5),
        ("D5", 0.5), ("F5", 0.5), ("A5", 1.0), ("G5", 1.0), ("F5", 1.0),
        ("D5", 1.5), ("E5", 0.5), ("D5", 1.5), (None, 0.5),
    ]
    mel_A2 = [
        ("E5", 0.5), ("G5", 0.5), ("A5", 1.0), ("G5", 0.5), ("E5", 0.5), ("D5", 1.0),
        ("D5", 0.5), ("E5", 0.5), ("G5", 1.0), ("E5", 1.5), (None, 0.5),
        ("C5", 0.5), ("D5", 0.5), ("E5", 1.0), ("G5", 0.5), ("E5", 0.5), ("C5", 1.0),
        ("A4", 0.5), ("C5", 0.5), ("F5", 1.0), ("E5", 1.5), (None, 0.5),
        ("G5", 0.5), ("A5", 0.5), ("C6", 1.0), ("A5", 0.5), ("G5", 0.5), ("E5", 1.0),
        ("D5", 0.5), ("E5", 0.5), ("F5", 0.5), ("D5", 0.5), ("G5", 1.5), (None, 0.5),
        ("E5", 0.5), ("G5", 0.5), ("A5", 0.5), ("G5", 0.5), ("E5", 1.0), ("D5", 1.0),
        ("C5", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("A5", 1.0), ("G5", 0.5), ("F5", 0.5), ("A5", 1.0), ("F5", 1.0),
        ("G5", 1.0), ("E5", 0.5), ("D5", 0.5), ("E5", 1.5), (None, 0.5),
        ("F5", 0.5), ("E5", 0.5), ("D5", 1.0), ("A5", 1.0), ("F5", 1.0),
        ("G5", 2.0), ("D5", 1.5), (None, 0.5),
        ("A5", 1.0), ("G5", 0.5), ("F5", 0.5), ("C6", 1.0), ("A5", 1.0),
        ("G5", 1.0), ("E5", 0.5), ("G5", 0.5), ("E5", 1.5), (None, 0.5),
        ("F5", 0.5), ("G5", 0.5), ("A5", 1.0), ("F5", 1.0), ("D5", 1.0),
        ("G5", 1.5), ("F5", 0.5), ("D5", 1.5), (None, 0.5),
    ]

    def accomp(chords, b0, sparkle=False, light_perc=True):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            # 우쿨렐레 통통 스트럼 (1, 2&, 3, 4)
            s.strum(1, cn[:3], b + 0.0, 0.7, vel=62)
            s.strum(1, cn[:3], b + 1.5, 0.5, vel=52)
            s.strum(1, cn[:3], b + 2.0, 0.7, vel=60)
            s.strum(1, cn[:3], b + 3.0, 0.6, vel=54)
            # 피치카토 베이스 (근음-5도)
            r_low = n(f"{rt}3")
            s.note(2, r_low, b + 0.0, 0.6, vel=72)
            s.note(2, r_low + 7 if r_low + 7 <= 62 else r_low - 5, b + 2.0, 0.6, vel=64)
            if sparkle and i % 2 == 0:
                s.note(3, cn[-1] + 12, b + 0.0, 1.4, vel=56)
                s.note(3, cn[1] + 12, b + 2.5, 0.9, vel=48)
            if light_perc:
                s.perc(82, b + 0.0, 44)
                s.perc(76, b + 1.0, 46)
                s.perc(82, b + 2.0, 42)
                s.perc(77, b + 3.0, 50)
                if i % 4 == 3:
                    s.perc(81, b + 3.5, 42)

    # 2마디 인트로
    accomp([("C", "maj"), ("G", "maj")], 0, sparkle=True, light_perc=True)
    s.arp(3, [n("C6"), n("E6"), n("G6"), n("C7")], 0, 0.5, 0.8, vel=54)
    # A1 (bar 2..9)
    accomp(prog_A, 8, sparkle=False, light_perc=True)
    s.melody(0, mel_A1, 8, base_vel=86)
    # A2 (bar 10..17) + 글로켄슈필 반짝
    accomp(prog_A2, 40, sparkle=True, light_perc=True)
    s.melody(0, mel_A2, 40, base_vel=88)
    # B (bar 18..25) — 플루트가 따뜻하게 멜로디, 마림바는 은은한 화음
    accomp(prog_B, 72, sparkle=True, light_perc=False)
    s.melody(4, mel_B, 72, base_vel=78, leg=0.95)
    # A2 reprise (bar 26..33) — 마림바 + 플루트 옥타브 하모니
    accomp(prog_A2, 104, sparkle=True, light_perc=True)
    s.melody(0, mel_A2, 104, base_vel=90)
    flute_hi = [(n(p) if isinstance(p, str) else p, d, 0.72) for p, d in mel_A2]
    s.melody(4, flute_hi, 104, base_vel=68, leg=0.92)
    # 따뜻한 1마디 종지
    s.strum(1, chord_notes("C", "add9", 4), 136, 3.0, vel=58)
    s.note(2, "C3", 136, 2.0, vel=68)
    s.arp(3, [n("E6"), n("G6"), n("C7")], 136, 0.35, 2.2, vel=56)
    return s


# =====================================================================
# 2. hopscotch.mp3 — 폴짝폴짝 신나는 놀이 / 파티 (G major, 116 BPM)
#    실로폰 + 마림바 + 피치카토 깡충 반주 + 플루트 + 탬버린/트라이앵글
# =====================================================================
def make_hopscotch():
    s = Song(bpm=116, beats_per_bar=4, seed=202)
    s.setup(0, 12, vol=106, pan=58, rev=40)   # Marimba
    s.setup(1, 13, vol=76, pan=76, rev=44)    # Xylophone (bouncy doubles)
    s.setup(2, 45, vol=86, pan=48, rev=36)    # Pizzicato Strings
    s.setup(3, 73, vol=76, pan=70, rev=56)    # Flute
    s.setup(4, 24, vol=74, pan=38, rev=44)    # Nylon guitar
    s.setup(9, 0, vol=64, pan=64, rev=22)     # Tambourine / Woodblock / Triangle

    prog_A = [("G", "maj"), ("D", "maj"), ("E", "min"), ("C", "maj"),
              ("G", "maj"), ("C", "maj"), ("A", "min"), ("D", "7")]
    prog_A2 = [("G", "maj"), ("D", "maj"), ("E", "min"), ("C", "maj"),
               ("G", "maj"), ("D", "7"), ("G", "maj"), ("G", "maj")]
    prog_B = [("C", "maj"), ("G", "maj"), ("A", "min"), ("D", "maj"),
              ("C", "maj"), ("B", "min"), ("A", "min"), ("D", "7")]

    mel_A = [
        ("D5", 0.5), ("G5", 0.5), ("B5", 0.5), ("A5", 0.5), ("G5", 1.0), ("D5", 1.0),
        ("F#5", 0.5), ("A5", 0.5), ("G5", 0.5), ("F#5", 0.5), ("E5", 1.5), (None, 0.5),
        ("E5", 0.5), ("G5", 0.5), ("B5", 1.0), ("A5", 0.5), ("G5", 0.5), ("E5", 1.0),
        ("C5", 0.5), ("E5", 0.5), ("G5", 1.0), ("E5", 1.5), (None, 0.5),
        ("D5", 0.5), ("G5", 0.5), ("B5", 0.5), ("D6", 0.5), ("B5", 1.0), ("G5", 1.0),
        ("E5", 0.5), ("G5", 0.5), ("C6", 1.0), ("B5", 0.5), ("A5", 0.5), ("G5", 1.0),
        ("A5", 0.5), ("G5", 0.5), ("E5", 0.5), ("C5", 0.5), ("E5", 1.0), ("G5", 1.0),
        ("F#5", 1.5), ("E5", 0.5), ("D5", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:26] + [
        ("A5", 0.5), ("F#5", 0.5), ("D5", 0.5), ("F#5", 0.5), ("A5", 1.0), ("B5", 1.0),
        ("G5", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("E5", 1.0), ("G5", 0.5), ("C6", 0.5), ("B5", 1.0), ("A5", 1.0),
        ("G5", 1.0), ("D5", 0.5), ("G5", 0.5), ("B5", 1.5), (None, 0.5),
        ("A5", 0.5), ("G5", 0.5), ("E5", 1.0), ("A5", 1.0), ("E5", 1.0),
        ("F#5", 2.0), ("D5", 1.5), (None, 0.5),
        ("E5", 1.0), ("G5", 0.5), ("C6", 0.5), ("B5", 1.0), ("G5", 1.0),
        ("F#5", 1.0), ("D5", 0.5), ("F#5", 0.5), ("B5", 1.5), (None, 0.5),
        ("A5", 0.5), ("B5", 0.5), ("C6", 1.0), ("A5", 1.0), ("E5", 1.0),
        ("D5", 1.0), ("F#5", 1.0), ("A5", 1.5), (None, 0.5),
    ]

    def accomp(chords, b0, xylo=False):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            r_low = n(f"{rt}3")
            # 폴짝폴짝 붐-짝 리듬 (피치카토 + 기타)
            s.note(2, r_low, b + 0.0, 0.45, vel=76)
            s.strum(4, cn[:3], b + 1.0, 0.45, vel=58, spread=0.025)
            s.note(2, r_low + 7 if r_low + 7 <= 62 else r_low - 5, b + 2.0, 0.45, vel=70)
            s.strum(4, cn[:3], b + 3.0, 0.45, vel=56, spread=0.025)
            # 가벼운 행진 퍼커션
            s.perc(76, b + 0.0, 44)
            s.perc(54, b + 1.0, 44)
            s.perc(77, b + 2.0, 44)
            s.perc(54, b + 3.0, 46)
            if xylo and i % 2 == 1:
                s.note(1, cn[0] + 12, b + 3.0, 0.35, vel=58)
                s.note(1, cn[2] + 12, b + 3.5, 0.35, vel=62)

    # 2마디 깡충 인트로
    accomp([("G", "maj"), ("D", "7")], 0, xylo=True)
    s.melody(1, [("D5", 0.5), ("G5", 0.5), ("B5", 0.5), ("D6", 0.5), ("B5", 1.0), ("A5", 1.0),
                 ("G5", 0.5), ("F#5", 0.5), ("E5", 0.5), ("D5", 0.5), ("D5", 1.5), (None, 0.5)], 0, base_vel=72)
    # A1
    accomp(prog_A, 8, xylo=False)
    s.melody(0, mel_A, 8, base_vel=86, leg=0.80)
    # A2
    accomp(prog_A2, 40, xylo=True)
    s.melody(0, mel_A2, 40, base_vel=88, leg=0.80)
    s.melody(1, [(p, d, 0.65) for p, d in mel_A2], 40, base_vel=68, leg=0.65)
    # B (플루트 솔로)
    accomp(prog_B, 72, xylo=False)
    s.melody(3, mel_B, 72, base_vel=80, leg=0.92)
    # A2 reprise (다같이 신나게!)
    accomp(prog_A2, 104, xylo=True)
    s.melody(0, mel_A2, 104, base_vel=90, leg=0.82)
    s.melody(3, [(p, d, 0.85) for p, d in mel_A2], 104, base_vel=76, leg=0.90)
    # 종지
    s.note(2, "G3", 136, 1.5, vel=76)
    s.strum(4, chord_notes("G", "maj", 4), 136, 2.5, vel=62)
    s.arp(1, [n("G5"), n("B5"), n("D6"), n("G6")], 136, 0.25, 1.5, vel=68)
    s.perc(81, 136.75, 56)
    return s


# =====================================================================
# 3. bubbles.mp3 — 뽀글뽀글 비눗방울 / 욕실 목욕 (F major, 102 BPM)
#    첼레스타 + 칼림바(물방울 느낌) + 하프 + 피치카토 + 부드러운 플루트
# =====================================================================
def make_bubbles():
    s = Song(bpm=102, beats_per_bar=4, seed=303)
    s.setup(0, 8, vol=102, pan=58, rev=62)    # Celesta
    s.setup(1, 108, vol=96, pan=74, rev=52)   # Kalimba (water drop feel!)
    s.setup(2, 46, vol=82, pan=44, rev=66)    # Harp
    s.setup(3, 45, vol=76, pan=64, rev=42)    # Pizzicato Bass
    s.setup(4, 73, vol=68, pan=78, rev=66)    # Flute
    s.setup(9, 0, vol=54, pan=64, rev=35)     # Triangle & light shaker

    prog_A = [("F", "maj"), ("C", "maj"), ("D", "min"), ("Bb", "maj"),
              ("F", "maj"), ("Bb", "maj"), ("G", "min7"), ("C", "7")]
    prog_A2 = [("F", "maj"), ("C", "maj"), ("D", "min"), ("Bb", "maj"),
               ("F", "maj"), ("C", "7"), ("F", "add9"), ("F", "maj")]
    prog_B = [("Bb", "maj"), ("F", "maj"), ("G", "min7"), ("C", "maj"),
              ("Bb", "maj"), ("A", "min"), ("G", "min7"), ("C", "7")]

    mel_A = [
        ("A5", 0.5), ("C6", 0.5), ("D6", 0.5), ("C6", 0.5), ("A5", 1.0), ("F5", 1.0),
        ("G5", 0.5), ("A5", 0.5), ("C6", 1.0), ("G5", 1.5), (None, 0.5),
        ("F5", 0.5), ("A5", 0.5), ("D6", 1.0), ("C6", 0.5), ("A5", 0.5), ("F5", 1.0),
        ("D5", 0.5), ("F5", 0.5), ("Bb5", 1.0), ("A5", 1.5), (None, 0.5),
        ("C6", 0.5), ("A5", 0.5), ("F5", 0.5), ("A5", 0.5), ("C6", 1.0), ("F6", 1.0),
        ("D6", 0.5), ("C6", 0.5), ("Bb5", 0.5), ("A5", 0.5), ("G5", 1.5), (None, 0.5),
        ("G5", 0.5), ("Bb5", 0.5), ("D6", 1.0), ("C6", 1.0), ("Bb5", 1.0),
        ("G5", 1.5), ("A5", 0.5), ("G5", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:26] + [
        ("G5", 0.5), ("A5", 0.5), ("Bb5", 0.5), ("C6", 0.5), ("A5", 1.0), ("G5", 1.0),
        ("F5", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("D6", 1.0), ("C6", 0.5), ("Bb5", 0.5), ("D6", 1.0), ("Bb5", 1.0),
        ("C6", 1.0), ("A5", 0.5), ("F5", 0.5), ("A5", 1.5), (None, 0.5),
        ("Bb5", 0.5), ("A5", 0.5), ("G5", 1.0), ("D6", 1.0), ("Bb5", 1.0),
        ("C6", 2.0), ("G5", 1.5), (None, 0.5),
        ("D6", 1.0), ("C6", 0.5), ("Bb5", 0.5), ("F6", 1.0), ("D6", 1.0),
        ("C6", 1.0), ("A5", 0.5), ("C6", 0.5), ("A5", 1.5), (None, 0.5),
        ("Bb5", 0.5), ("C6", 0.5), ("D6", 1.0), ("Bb5", 1.0), ("G5", 1.0),
        ("C6", 1.5), ("Bb5", 0.5), ("G5", 1.5), (None, 0.5),
    ]

    def accomp(chords, b0, bubble_drops=True):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            # 하프 몽글몽글 물결 아르페지오
            s.arp(2, [cn[0], cn[1], cn[2], cn[0] + 12, cn[2], cn[1], cn[2], cn[0] + 12], b, 0.5, 0.9, vel=56)
            r_low = n(f"{rt}3")
            s.note(3, r_low, b + 0.0, 0.7, vel=68)
            s.note(3, r_low + 7 if r_low + 7 <= 62 else r_low - 5, b + 2.0, 0.7, vel=60)
            if bubble_drops and i % 2 == 1:
                # 뽀글뽀글 올라가는 칼림바 물방울
                s.arp(1, [cn[0] + 12, cn[1] + 12, cn[2] + 12], b + 2.5, 0.35, 0.6, vel=58)
            if i % 2 == 0:
                s.perc(81, b + 0.0, 38)
            s.perc(82, b + 1.0, 34)
            s.perc(82, b + 3.0, 34)

    # 2마디 비눗방울 인트로
    accomp([("F", "maj"), ("C", "7")], 0, bubble_drops=True)
    # A1 (칼림바 리드)
    accomp(prog_A, 8, bubble_drops=False)
    s.melody(1, mel_A, 8, base_vel=86, leg=0.85)
    # A2 (첼레스타 + 칼림바)
    accomp(prog_A2, 40, bubble_drops=True)
    s.melody(0, mel_A2, 40, base_vel=82, leg=0.90)
    # B (플루트 둥실둥실)
    accomp(prog_B, 72, bubble_drops=True)
    s.melody(4, mel_B, 72, base_vel=74, leg=0.96)
    # A2 reprise (첼레스타 + 칼림바 반짝)
    accomp(prog_A2, 104, bubble_drops=True)
    s.melody(0, mel_A2, 104, base_vel=84, leg=0.90)
    s.melody(1, [(p, d, 0.7) for p, d in mel_A2], 104, base_vel=68, leg=0.80)
    # 종지
    s.arp(2, [n("F4"), n("A4"), n("C5"), n("F5"), n("A5"), n("C6")], 136, 0.25, 2.2, vel=58)
    s.note(0, "F6", 137.25, 2.0, vel=64)
    return s


# =====================================================================
# 4. peekaboo.mp3 — 까꿍! 장난꾸러기 숨바꼭질 (D major, 112 BPM)
#    스타카토 피치카토 + 통통 마림바 + 장난스러운 클라리넷 + 글로켄슈필
# =====================================================================
def make_peekaboo():
    s = Song(bpm=112, beats_per_bar=4, seed=404)
    s.setup(0, 12, vol=106, pan=60, rev=38)   # Marimba
    s.setup(1, 71, vol=78, pan=74, rev=50)    # Clarinet (playful!)
    s.setup(2, 45, vol=88, pan=48, rev=36)    # Pizzicato Strings
    s.setup(3, 9, vol=68, pan=82, rev=56)     # Glockenspiel ("까꿍!" 반짝)
    s.setup(9, 0, vol=64, pan=64, rev=22)     # Woodblock / Claves / Triangle

    prog_A = [("D", "maj"), ("A", "maj"), ("B", "min"), ("G", "maj"),
              ("D", "maj"), ("G", "maj"), ("E", "min7"), ("A", "7")]
    prog_A2 = [("D", "maj"), ("A", "maj"), ("B", "min"), ("G", "maj"),
               ("D", "maj"), ("A", "7"), ("D", "maj"), ("D", "maj")]
    prog_B = [("G", "maj"), ("D", "maj"), ("E", "min"), ("A", "maj"),
              ("G", "maj"), ("F#", "min"), ("E", "min7"), ("A", "7")]

    # 살금살금 걷다가 "까꿍!" 하고 튀어나오는 리듬
    mel_A = [
        ("F#5", 0.5), ("A5", 0.5), ("B5", 0.5), ("A5", 0.5), ("F#5", 0.5), (None, 0.5), ("D5", 1.0),
        ("E5", 0.5), ("G5", 0.5), ("A5", 1.0), ("E5", 1.0), (None, 1.0),
        ("F#5", 0.5), ("B5", 0.5), ("D6", 0.5), ("B5", 0.5), ("F#5", 1.0), ("D5", 1.0),
        ("G5", 0.5), ("B5", 0.5), ("A5", 0.5), ("G5", 0.5), ("D5", 1.5), (None, 0.5),
        ("F#5", 0.5), ("A5", 0.5), ("D6", 1.0), ("B5", 0.5), ("A5", 0.5), ("F#5", 1.0),
        ("G5", 0.5), ("A5", 0.5), ("B5", 0.5), ("G5", 0.5), ("D5", 1.5), (None, 0.5),
        ("E5", 0.5), ("G5", 0.5), ("B5", 1.0), ("A5", 1.0), ("G5", 1.0),
        ("E5", 0.5), ("F#5", 0.5), ("A5", 1.5), (None, 1.5),
    ]
    mel_A2 = mel_A[:26] + [
        ("E5", 0.5), ("G5", 0.5), ("A5", 0.5), ("C#6", 0.5), ("B5", 0.5), ("A5", 0.5), ("E5", 1.0),
        ("D5", 0.5), (None, 0.5), ("F#5", 0.5), ("D6", 1.5), (None, 1.0),
    ]
    mel_B = [
        ("B5", 0.5), ("A5", 0.5), ("G5", 1.0), ("B5", 0.5), ("D6", 0.5), ("B5", 1.0),
        ("A5", 0.5), ("G5", 0.5), ("F#5", 1.0), ("D5", 1.5), (None, 0.5),
        ("G5", 0.5), ("F#5", 0.5), ("E5", 1.0), ("B5", 1.0), ("G5", 1.0),
        ("A5", 1.5), ("E5", 0.5), ("A5", 1.5), (None, 0.5),
        ("B5", 0.5), ("A5", 0.5), ("G5", 1.0), ("D6", 1.0), ("B5", 1.0),
        ("A5", 0.5), ("F#5", 0.5), ("A5", 1.0), ("F#5", 1.5), (None, 0.5),
        ("G5", 0.5), ("A5", 0.5), ("B5", 1.0), ("G5", 1.0), ("E5", 1.0),
        ("A5", 1.0), ("G5", 0.5), ("E5", 0.5), ("A5", 1.5), (None, 0.5),
    ]

    def accomp(chords, b0, peek=True):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            r_low = n(f"{rt}3")
            # 살금살금 피치카토 4분음표 워킹
            s.note(2, r_low, b + 0.0, 0.35, vel=74)
            s.note(2, cn[1], b + 1.0, 0.35, vel=58)
            s.note(2, cn[2], b + 2.0, 0.35, vel=64)
            s.note(2, cn[1], b + 3.0, 0.35, vel=58)
            # 우드블록 톡-톡
            s.perc(76, b + 0.0, 44)
            s.perc(75, b + 1.5, 38)
            s.perc(77, b + 2.0, 46)
            if peek and i % 4 == 3:
                # 까꿍! 반짝 글로켄슈필
                s.note(3, cn[0] + 12, b + 2.5, 0.35, vel=64)
                s.note(3, cn[2] + 12, b + 3.0, 0.6, vel=70)
                s.perc(81, b + 3.0, 46)

    accomp([("D", "maj"), ("A", "7")], 0, peek=True)
    # A1 (마림바)
    accomp(prog_A, 8, peek=True)
    s.melody(0, mel_A, 8, base_vel=86, leg=0.72)
    # A2 (클라리넷 + 마림바)
    accomp(prog_A2, 40, peek=True)
    s.melody(1, mel_A2, 40, base_vel=78, leg=0.78)
    # B (마림바 통통)
    accomp(prog_B, 72, peek=False)
    s.melody(0, mel_B, 72, base_vel=84, leg=0.76)
    # A2 reprise (마림바 + 클라리넷 대화)
    accomp(prog_A2, 104, peek=True)
    s.melody(0, mel_A2, 104, base_vel=88, leg=0.74)
    s.melody(1, [(p, d, 0.72) for p, d in mel_A2], 104, base_vel=70, leg=0.80)
    # 종지 (까꿍!)
    s.note(2, "D3", 136, 0.6, vel=74)
    s.note(0, "D5", 136, 0.4, vel=80)
    s.note(0, "F#5", 136.5, 0.4, vel=82)
    s.note(0, "A5", 137.0, 0.4, vel=84)
    s.note(3, "D6", 137.5, 1.8, vel=74)
    s.perc(81, 137.5, 52)
    return s


# =====================================================================
# 5. yummy.mp3 — 냠냠 부엌 / 요리·밥주기 (Bb major, 104 BPM)
#    따뜻한 피아노 + 마림바 + 나일론 기타 + 우드블록(도마 톡톡!)
# =====================================================================
def make_yummy():
    s = Song(bpm=104, beats_per_bar=4, seed=505)
    s.setup(0, 0, vol=94, pan=56, rev=48)     # Acoustic Piano (warm kitchen)
    s.setup(1, 12, vol=100, pan=72, rev=40)   # Marimba (tasty bounce)
    s.setup(2, 24, vol=78, pan=42, rev=44)    # Nylon Guitar
    s.setup(3, 32, vol=76, pan=64, rev=30)    # Acoustic Bass
    s.setup(4, 73, vol=68, pan=80, rev=56)    # Flute
    s.setup(9, 0, vol=60, pan=64, rev=22)     # Woodblock / Shaker (chopping board!)

    prog_A = [("Bb", "maj"), ("F", "maj"), ("G", "min"), ("Eb", "maj"),
              ("Bb", "maj"), ("Eb", "maj"), ("C", "min7"), ("F", "7")]
    prog_A2 = [("Bb", "maj"), ("F", "maj"), ("G", "min"), ("Eb", "maj"),
               ("Bb", "maj"), ("F", "7"), ("Bb", "add9"), ("Bb", "maj")]
    prog_B = [("Eb", "maj"), ("Bb", "maj"), ("C", "min7"), ("F", "maj"),
              ("Eb", "maj"), ("D", "min"), ("C", "min7"), ("F", "7")]

    mel_A = [
        ("D5", 0.5), ("F5", 0.5), ("G5", 1.0), ("F5", 0.5), ("D5", 0.5), ("C5", 1.0),
        ("C5", 0.5), ("D5", 0.5), ("F5", 1.0), ("D5", 1.5), (None, 0.5),
        ("Bb4", 0.5), ("D5", 0.5), ("G5", 1.0), ("F5", 0.5), ("D5", 0.5), ("Bb4", 1.0),
        ("G4", 0.5), ("Bb4", 0.5), ("Eb5", 1.0), ("D5", 1.5), (None, 0.5),
        ("F5", 0.5), ("G5", 0.5), ("Bb5", 1.0), ("G5", 0.5), ("F5", 0.5), ("D5", 1.0),
        ("Eb5", 0.5), ("G5", 0.5), ("F5", 0.5), ("Eb5", 0.5), ("D5", 1.5), (None, 0.5),
        ("C5", 0.5), ("Eb5", 0.5), ("G5", 1.0), ("F5", 1.0), ("Eb5", 1.0),
        ("C5", 1.5), ("D5", 0.5), ("C5", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:26] + [
        ("C5", 0.5), ("D5", 0.5), ("Eb5", 0.5), ("F5", 0.5), ("D5", 1.0), ("C5", 1.0),
        ("Bb4", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("G5", 1.0), ("F5", 0.5), ("Eb5", 0.5), ("G5", 1.0), ("Eb5", 1.0),
        ("F5", 1.0), ("D5", 0.5), ("Bb4", 0.5), ("D5", 1.5), (None, 0.5),
        ("Eb5", 0.5), ("D5", 0.5), ("C5", 1.0), ("G5", 1.0), ("Eb5", 1.0),
        ("F5", 2.0), ("C5", 1.5), (None, 0.5),
        ("G5", 1.0), ("F5", 0.5), ("Eb5", 0.5), ("Bb5", 1.0), ("G5", 1.0),
        ("F5", 1.0), ("D5", 0.5), ("F5", 0.5), ("D5", 1.5), (None, 0.5),
        ("Eb5", 0.5), ("F5", 0.5), ("G5", 1.0), ("Eb5", 1.0), ("C5", 1.0),
        ("F5", 1.5), ("Eb5", 0.5), ("C5", 1.5), (None, 0.5),
    ]

    def accomp(chords, b0, chop=True):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            r_low = n(f"{rt}2") if n(f"{rt}2") >= 41 else n(f"{rt}3")
            # 따뜻한 우드 베이스 + 기타 왈츠풍 4/4 스윙
            s.note(3, r_low, b + 0.0, 1.2, vel=70)
            s.note(3, r_low + 7, b + 2.0, 1.0, vel=64)
            s.strum(2, cn[:3], b + 0.0, 0.8, vel=56)
            s.strum(2, cn[:3], b + 1.5, 0.5, vel=48)
            s.strum(2, cn[:3], b + 2.0, 0.8, vel=56)
            s.strum(2, cn[:3], b + 3.0, 0.6, vel=50)
            # 피아노 은은한 왼손 패드 코드
            s.strum(0, [c - 12 for c in cn[:3]], b + 0.0, 1.8, vel=46, spread=0.02)
            if chop:
                s.perc(82, b + 0.0, 38)
                s.perc(76, b + 1.0, 42)
                s.perc(82, b + 2.0, 36)
                s.perc(77, b + 3.0, 44)
                if i % 2 == 1:
                    s.perc(76, b + 3.5, 36)

    accomp([("Bb", "maj"), ("F", "7")], 0, chop=True)
    # A1 (마림바)
    accomp(prog_A, 8, chop=True)
    s.melody(1, mel_A, 8, base_vel=86, leg=0.84)
    # A2 (피아노 + 마림바)
    accomp(prog_A2, 40, chop=True)
    s.melody(0, mel_A2, 40, base_vel=82, leg=0.90)
    s.melody(1, [(p, d, 0.65) for p, d in mel_A2], 40, base_vel=68, leg=0.78)
    # B (플루트)
    accomp(prog_B, 72, chop=False)
    s.melody(4, mel_B, 72, base_vel=74, leg=0.95)
    # A2 reprise
    accomp(prog_A2, 104, chop=True)
    s.melody(1, mel_A2, 104, base_vel=88, leg=0.84)
    s.melody(0, mel_A2, 104, base_vel=76, leg=0.92)
    # 종지
    s.strum(0, chord_notes("Bb", "add9", 4), 136, 3.0, vel=62)
    s.note(3, "Bb2", 136, 2.5, vel=68)
    s.arp(1, [n("Bb4"), n("D5"), n("F5"), n("Bb5")], 136, 0.3, 1.6, vel=64)
    return s


# =====================================================================
# 6. picnic.mp3 — 도란도란 소풍 / 퍼즐·그리기 (G major, 94 BPM)
#    어쿠스틱 피아노 + 나일론 기타 + 따뜻한 플루트 + 첼로 피치카토
# =====================================================================
def make_picnic():
    s = Song(bpm=94, beats_per_bar=4, seed=606)
    s.setup(0, 0, vol=96, pan=54, rev=56)     # Acoustic Piano
    s.setup(1, 24, vol=82, pan=74, rev=52)    # Nylon Guitar
    s.setup(2, 73, vol=76, pan=68, rev=62)    # Flute
    s.setup(3, 45, vol=72, pan=44, rev=42)    # Pizzicato Bass
    s.setup(4, 11, vol=64, pan=84, rev=64)    # Vibraphone (warm glow)

    prog_A = [("G", "maj7"), ("E", "min7"), ("C", "maj7"), ("D", "6"),
              ("B", "min7"), ("E", "min7"), ("A", "min7"), ("D", "7")]
    prog_A2 = [("G", "maj7"), ("E", "min7"), ("C", "maj7"), ("D", "6"),
               ("C", "maj7"), ("D", "7"), ("G", "add9"), ("G", "maj")]
    prog_B = [("C", "maj7"), ("D", "maj"), ("B", "min7"), ("E", "min7"),
              ("A", "min7"), ("D", "7"), ("G", "maj7"), ("G", "maj")]

    mel_A = [
        ("B4", 1.0), ("D5", 0.5), ("E5", 0.5), ("G5", 1.5), ("F#5", 0.5),
        ("E5", 1.0), ("D5", 0.5), ("B4", 0.5), ("D5", 1.5), (None, 0.5),
        ("E5", 1.0), ("G5", 0.5), ("A5", 0.5), ("G5", 1.0), ("E5", 1.0),
        ("F#5", 2.0), ("D5", 1.5), (None, 0.5),
        ("D5", 1.0), ("F#5", 0.5), ("G5", 0.5), ("A5", 1.0), ("F#5", 1.0),
        ("G5", 1.0), ("E5", 0.5), ("D5", 0.5), ("E5", 1.5), (None, 0.5),
        ("C5", 0.5), ("D5", 0.5), ("E5", 1.0), ("G5", 1.0), ("E5", 1.0),
        ("F#5", 1.5), ("E5", 0.5), ("D5", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:16] + [
        ("E5", 1.0), ("G5", 0.5), ("A5", 0.5), ("B5", 1.0), ("G5", 1.0),
        ("A5", 1.0), ("F#5", 0.5), ("D5", 0.5), ("F#5", 1.5), (None, 0.5),
        ("G5", 1.0), ("E5", 0.5), ("D5", 0.5), ("B4", 1.0), ("D5", 1.0),
        ("G5", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("E5", 1.0), ("G5", 1.0), ("B5", 1.0), ("A5", 1.0),
        ("F#5", 1.0), ("A5", 0.5), ("G5", 0.5), ("F#5", 1.5), (None, 0.5),
        ("D5", 1.0), ("F#5", 1.0), ("A5", 1.0), ("G5", 1.0),
        ("E5", 1.5), ("G5", 0.5), ("E5", 1.5), (None, 0.5),
        ("E5", 0.5), ("G5", 0.5), ("A5", 1.0), ("G5", 1.0), ("E5", 1.0),
        ("F#5", 1.0), ("D5", 0.5), ("F#5", 0.5), ("A5", 1.5), (None, 0.5),
        ("G5", 1.0), ("E5", 0.5), ("D5", 0.5), ("B4", 1.0), ("D5", 1.0),
        ("G5", 2.0), (None, 2.0),
    ]

    def accomp(chords, b0, vibe=False):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            r_low = n(f"{rt}3")
            s.note(3, r_low, b + 0.0, 1.2, vel=64)
            s.note(3, r_low - 5 if r_low - 5 >= 43 else r_low + 7, b + 2.0, 1.2, vel=56)
            # 잔잔한 기타 핑거피킹
            s.arp(1, [cn[0] - 12, cn[1], cn[2], cn[1], cn[0], cn[1], cn[2], cn[1]], b, 0.5, 0.85, vel=52)
            if vibe and i % 2 == 0:
                s.strum(4, cn[:3], b + 0.0, 2.8, vel=44, spread=0.06)

    # 2마디 기타 인트로
    accomp([("G", "maj7"), ("D", "6")], 0, vibe=True)
    # A1 (피아노)
    accomp(prog_A, 8, vibe=False)
    s.melody(0, mel_A, 8, base_vel=80, leg=0.94)
    # A2 (플루트 + 피아노 은은)
    accomp(prog_A2, 40, vibe=True)
    s.melody(2, mel_A2, 40, base_vel=74, leg=0.96)
    # B (피아노 + 비브라폰)
    accomp(prog_B, 72, vibe=True)
    s.melody(0, mel_B, 72, base_vel=78, leg=0.95)
    # A2 reprise (피아노 + 플루트)
    accomp(prog_A2, 104, vibe=True)
    s.melody(0, mel_A2, 104, base_vel=80, leg=0.94)
    s.melody(2, [(p, d, 0.8) for p, d in mel_A2], 104, base_vel=68, leg=0.96)
    # 종지
    s.strum(0, chord_notes("G", "add9", 4), 136, 3.2, vel=58)
    s.arp(1, [n("G3"), n("B3"), n("D4"), n("G4"), n("B4")], 136, 0.3, 2.4, vel=50)
    return s


# =====================================================================
# 7. twinkle.mp3 — 반짝반짝 동화 방 / 바다·그림자 (Eb major, 88 BPM)
#    첼레스타 + 하프 + 부드러운 플루트 + 여린 현악 패드 (절대 웅장하지 않게!)
# =====================================================================
def make_twinkle():
    s = Song(bpm=88, beats_per_bar=4, seed=707)
    s.setup(0, 8, vol=98, pan=60, rev=72)     # Celesta
    s.setup(1, 46, vol=86, pan=44, rev=72)    # Harp
    s.setup(2, 73, vol=72, pan=74, rev=70)    # Flute
    s.setup(3, 48, vol=48, pan=64, rev=76)    # Soft Strings pad (very gentle)
    s.setup(4, 10, vol=74, pan=82, rev=70)    # Music Box sparkle

    prog_A = [("Eb", "maj"), ("Bb", "maj"), ("C", "min"), ("Ab", "maj"),
              ("Eb", "maj"), ("Ab", "maj"), ("F", "min7"), ("Bb", "7")]
    prog_A2 = [("Eb", "maj"), ("Bb", "maj"), ("C", "min"), ("Ab", "maj"),
               ("Eb", "maj"), ("Bb", "7"), ("Eb", "add9"), ("Eb", "maj")]
    prog_B = [("Ab", "maj"), ("Eb", "maj"), ("F", "min7"), ("Bb", "maj"),
              ("Ab", "maj"), ("G", "min"), ("F", "min7"), ("Bb", "7")]

    mel_A = [
        ("G5", 1.0), ("Bb5", 0.5), ("C6", 0.5), ("Bb5", 1.0), ("G5", 1.0),
        ("F5", 1.0), ("G5", 0.5), ("Bb5", 0.5), ("F5", 1.5), (None, 0.5),
        ("Eb5", 1.0), ("G5", 0.5), ("C6", 0.5), ("Bb5", 1.0), ("G5", 1.0),
        ("Ab5", 1.0), ("G5", 0.5), ("Eb5", 0.5), ("F5", 1.5), (None, 0.5),
        ("G5", 1.0), ("Bb5", 0.5), ("Eb6", 0.5), ("C6", 1.0), ("Bb5", 1.0),
        ("Ab5", 1.0), ("G5", 0.5), ("F5", 0.5), ("G5", 1.5), (None, 0.5),
        ("F5", 0.5), ("G5", 0.5), ("Ab5", 1.0), ("G5", 1.0), ("F5", 1.0),
        ("Bb5", 2.0), ("F5", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:24] + [
        ("Ab5", 1.0), ("G5", 0.5), ("F5", 0.5), ("Bb5", 1.0), ("F5", 1.0),
        ("G5", 1.0), ("F5", 0.5), ("Eb5", 0.5), ("Bb4", 1.0), ("F5", 1.0),
        ("Eb5", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("C6", 1.0), ("Bb5", 0.5), ("Ab5", 0.5), ("C6", 1.0), ("Ab5", 1.0),
        ("Bb5", 1.0), ("G5", 0.5), ("Eb5", 0.5), ("G5", 1.5), (None, 0.5),
        ("Ab5", 0.5), ("G5", 0.5), ("F5", 1.0), ("C6", 1.0), ("Ab5", 1.0),
        ("Bb5", 2.0), ("F5", 1.5), (None, 0.5),
        ("C6", 1.0), ("Bb5", 0.5), ("Ab5", 0.5), ("Eb6", 1.0), ("C6", 1.0),
        ("Bb5", 1.0), ("G5", 0.5), ("Bb5", 0.5), ("G5", 1.5), (None, 0.5),
        ("Ab5", 0.5), ("Bb5", 0.5), ("C6", 1.0), ("Ab5", 1.0), ("F5", 1.0),
        ("Bb5", 2.0), (None, 2.0),
    ]

    def accomp(chords, b0, pad=False):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            # 하프 동화책 아르페지오
            s.arp(1, [cn[0] - 12, cn[2] - 12, cn[0], cn[1], cn[2], cn[1], cn[0], cn[2] - 12], b, 0.5, 1.3, vel=54)
            if pad:
                s.strum(3, [c - 12 for c in cn[:3]], b + 0.0, 3.8, vel=42, spread=0.05)
            if i % 2 == 1:
                s.note(4, cn[2] + 12, b + 3.0, 1.2, vel=48)

    accomp([("Eb", "maj"), ("Bb", "maj")], 0, pad=False)
    # A1 (첼레스타)
    accomp(prog_A, 8, pad=False)
    s.melody(0, mel_A, 8, base_vel=78, leg=0.95)
    # A2 (첼레스타 + 패드)
    accomp(prog_A2, 40, pad=True)
    s.melody(0, mel_A2, 40, base_vel=80, leg=0.95)
    # B (플루트 솔로)
    accomp(prog_B, 72, pad=True)
    s.melody(2, mel_B, 72, base_vel=70, leg=0.98)
    # A2 reprise (첼레스타 + 오르골)
    accomp(prog_A2, 104, pad=True)
    s.melody(0, mel_A2, 104, base_vel=78, leg=0.95)
    s.melody(4, [(p, d, 0.72) for p, d in mel_A2], 104, base_vel=64, leg=0.90)
    # 종지
    s.arp(1, [n("Eb3"), n("Bb3"), n("Eb4"), n("G4"), n("Bb4"), n("Eb5"), n("G5")], 136, 0.28, 3.0, vel=54)
    s.note(0, "Eb6", 137.5, 2.5, vel=62)
    return s


# =====================================================================
# 8. lullaby.mp3 — 코~ 자장가 오르골 / 침실·밤 (C major, 78 BPM, 3/4 왈츠)
#    따뜻한 오르골 + 첼레스타 + 여린 하프 (포근한 장조 왈츠 자장가!)
# =====================================================================
def make_lullaby():
    s = Song(bpm=78, beats_per_bar=3, seed=808)
    s.setup(0, 10, vol=102, pan=62, rev=74)   # Music Box (main lullaby)
    s.setup(1, 8, vol=82, pan=74, rev=76)     # Celesta (gentle harmony)
    s.setup(2, 46, vol=72, pan=46, rev=78)    # Harp (rocking cradle)

    prog_A = [("C", "maj"), ("G", "maj"), ("A", "min"), ("E", "min"),
              ("F", "maj"), ("C", "maj"), ("D", "min"), ("G", "7")]
    prog_A2 = [("C", "maj"), ("G", "maj"), ("A", "min"), ("F", "maj"),
               ("C", "maj"), ("G", "7"), ("C", "add9"), ("C", "maj")]
    prog_B = [("F", "maj"), ("C", "maj"), ("D", "min"), ("C", "maj"),
              ("F", "maj"), ("E", "min"), ("D", "min"), ("G", "7")]

    # 3/4 박자 요람 흔들림 자장가 멜로디 (8마디 = 24박)
    mel_A = [
        ("E5", 1.5), ("G5", 0.5), ("A5", 1.0),
        ("G5", 2.0), ("E5", 1.0),
        ("C5", 1.5), ("D5", 0.5), ("E5", 1.0),
        ("G5", 2.0), (None, 1.0),
        ("A5", 1.5), ("G5", 0.5), ("F5", 1.0),
        ("E5", 2.0), ("C5", 1.0),
        ("D5", 1.5), ("E5", 0.5), ("F5", 1.0),
        ("D5", 2.0), (None, 1.0),
    ]
    mel_A2 = [
        ("E5", 1.5), ("G5", 0.5), ("A5", 1.0),
        ("G5", 2.0), ("E5", 1.0),
        ("C5", 1.5), ("D5", 0.5), ("E5", 1.0),
        ("F5", 2.0), ("A5", 1.0),
        ("G5", 1.5), ("E5", 0.5), ("C5", 1.0),
        ("D5", 2.0), ("E5", 1.0),
        ("C5", 3.0),
        (None, 3.0),
    ]
    mel_B = [
        ("A5", 1.5), ("G5", 0.5), ("F5", 1.0),
        ("G5", 2.0), ("E5", 1.0),
        ("F5", 1.5), ("E5", 0.5), ("D5", 1.0),
        ("E5", 2.0), (None, 1.0),
        ("A5", 1.5), ("C6", 0.5), ("A5", 1.0),
        ("G5", 2.0), ("E5", 1.0),
        ("F5", 1.5), ("E5", 0.5), ("D5", 1.0),
        ("G5", 2.0), (None, 1.0),
    ]

    def cradle(chords, b0, celesta=False):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 3
            cn = chord_notes(rt, kd, 4)
            # 요람처럼 살랑이는 3/4 하프 아르페지오
            s.note(2, cn[0] - 12, b + 0.0, 2.6, vel=52)
            s.note(2, cn[1] - 12, b + 1.0, 1.8, vel=44)
            s.note(2, cn[2] - 12, b + 2.0, 1.2, vel=42)
            if celesta and i % 2 == 0:
                s.note(1, cn[0], b + 0.0, 2.4, vel=48)
                s.note(1, cn[2], b + 1.5, 1.5, vel=42)

    # 2마디 인트로
    cradle([("C", "maj"), ("G", "maj")], 0, celesta=True)
    # A1 (오르골 솔로)
    cradle(prog_A, 6, celesta=False)
    s.melody(0, mel_A, 6, base_vel=76, leg=0.98)
    # A2 (오르골 + 첼레스타)
    cradle(prog_A2, 30, celesta=True)
    s.melody(0, mel_A2, 30, base_vel=76, leg=0.98)
    # B (첼레스타 리드)
    cradle(prog_B, 54, celesta=False)
    s.melody(1, mel_B, 54, base_vel=70, leg=0.98)
    # A2 reprise (오르골 아주 포근하게, 마지막 느려지듯 여운)
    cradle(prog_A2, 78, celesta=True)
    s.melody(0, mel_A2, 78, base_vel=70, leg=0.98)
    # 마지막 2마디 여운
    s.arp(2, [n("C3"), n("G3"), n("C4"), n("E4"), n("G4"), n("C5")], 102, 0.35, 3.8, vel=46)
    s.note(0, "C6", 103.5, 3.0, vel=54)
    return s


# =====================================================================
# 9. cuddle.mp3 — 토닥토닥 포근한 방 / 병원·낮잠 (F major, 82 BPM)
#    따뜻한 어쿠스틱 피아노 + 나일론 기타 + 오르골 (안심되고 포근한 느낌!)
# =====================================================================
def make_cuddle():
    s = Song(bpm=82, beats_per_bar=4, seed=909)
    s.setup(0, 0, vol=92, pan=58, rev=62)     # Warm Piano
    s.setup(1, 24, vol=76, pan=44, rev=58)    # Soft Nylon Guitar
    s.setup(2, 10, vol=72, pan=78, rev=68)    # Music Box
    s.setup(3, 46, vol=62, pan=70, rev=68)    # Harp

    prog_A = [("F", "maj7"), ("C", "maj"), ("D", "min7"), ("Bb", "maj7"),
              ("F", "maj"), ("Bb", "maj"), ("G", "min7"), ("C", "7")]
    prog_A2 = [("F", "maj7"), ("C", "maj"), ("D", "min7"), ("Bb", "maj7"),
               ("F", "maj"), ("C", "7"), ("F", "add9"), ("F", "maj")]
    prog_B = [("Bb", "maj7"), ("F", "maj"), ("G", "min7"), ("C", "maj"),
              ("Bb", "maj7"), ("A", "min7"), ("G", "min7"), ("C", "7")]

    mel_A = [
        ("A4", 1.0), ("C5", 0.5), ("D5", 0.5), ("C5", 1.0), ("A4", 1.0),
        ("G4", 1.0), ("A4", 0.5), ("C5", 0.5), ("G4", 1.5), (None, 0.5),
        ("F4", 1.0), ("A4", 0.5), ("D5", 0.5), ("C5", 1.0), ("A4", 1.0),
        ("Bb4", 1.0), ("A4", 0.5), ("F4", 0.5), ("G4", 1.5), (None, 0.5),
        ("A4", 1.0), ("C5", 0.5), ("F5", 0.5), ("D5", 1.0), ("C5", 1.0),
        ("Bb4", 1.0), ("A4", 0.5), ("G4", 0.5), ("A4", 1.5), (None, 0.5),
        ("G4", 0.5), ("A4", 0.5), ("Bb4", 1.0), ("A4", 1.0), ("G4", 1.0),
        ("C5", 2.0), ("G4", 1.5), (None, 0.5),
    ]
    mel_A2 = mel_A[:24] + [
        ("Bb4", 1.0), ("A4", 0.5), ("G4", 0.5), ("C5", 1.0), ("G4", 1.0),
        ("A4", 1.0), ("G4", 0.5), ("F4", 0.5), ("C4", 1.0), ("G4", 1.0),
        ("F4", 2.5), (None, 1.5),
    ]
    mel_B = [
        ("D5", 1.0), ("C5", 0.5), ("Bb4", 0.5), ("D5", 1.0), ("Bb4", 1.0),
        ("C5", 1.0), ("A4", 0.5), ("F4", 0.5), ("A4", 1.5), (None, 0.5),
        ("Bb4", 0.5), ("A4", 0.5), ("G4", 1.0), ("D5", 1.0), ("Bb4", 1.0),
        ("C5", 2.0), ("G4", 1.5), (None, 0.5),
        ("D5", 1.0), ("C5", 0.5), ("Bb4", 0.5), ("F5", 1.0), ("D5", 1.0),
        ("C5", 1.0), ("A4", 0.5), ("C5", 0.5), ("A4", 1.5), (None, 0.5),
        ("Bb4", 0.5), ("C5", 0.5), ("D5", 1.0), ("Bb4", 1.0), ("G4", 1.0),
        ("C5", 2.0), (None, 2.0),
    ]

    def accomp(chords, b0, harp=False):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            # 토닥토닥 따뜻한 기타 아르페지오
            s.arp(1, [cn[0] - 12, cn[2] - 12, cn[0], cn[1], cn[2], cn[1], cn[0], cn[2] - 12], b, 0.5, 1.2, vel=48)
            if harp and i % 2 == 0:
                s.strum(3, cn[:3], b + 0.0, 2.8, vel=44, spread=0.07)

    accomp([("F", "maj7"), ("C", "maj")], 0, harp=True)
    # A1 (피아노 한 옥타브 위로 따뜻하게)
    up = lambda ph: [(n(p) + 12 if isinstance(p, str) else p, d) for p, d in ph]
    accomp(prog_A, 8, harp=False)
    s.melody(0, up(mel_A), 8, base_vel=72, leg=0.96)
    # A2 (피아노 + 오르골)
    accomp(prog_A2, 40, harp=True)
    s.melody(0, up(mel_A2), 40, base_vel=72, leg=0.96)
    s.melody(2, [(p, d, 0.72) for p, d in up(mel_A2)], 40, base_vel=60, leg=0.92)
    # B (오르골 솔로)
    accomp(prog_B, 72, harp=True)
    s.melody(2, up(mel_B), 72, base_vel=70, leg=0.96)
    # A2 reprise
    accomp(prog_A2, 104, harp=True)
    s.melody(0, up(mel_A2), 104, base_vel=68, leg=0.96)
    # 종지
    s.strum(0, chord_notes("F", "add9", 4), 136, 3.4, vel=54)
    s.arp(3, [n("F4"), n("A4"), n("C5"), n("F5")], 136, 0.35, 2.8, vel=48)
    return s


# =====================================================================
# 10. jingle.mp3 — 징글벨 산타 마을 / 12월 크리스마스 (G major, 110 BPM)
#     글로켄슈필 + 첼레스타 + 마림바 + 피치카토 + 맑은 썰매방울(Jingle Bell!)
# =====================================================================
def make_jingle():
    s = Song(bpm=110, beats_per_bar=4, seed=1010)
    s.setup(0, 8, vol=98, pan=58, rev=58)     # Celesta
    s.setup(1, 9, vol=82, pan=74, rev=62)     # Glockenspiel
    s.setup(2, 12, vol=94, pan=48, rev=42)    # Marimba
    s.setup(3, 45, vol=82, pan=64, rev=40)    # Pizzicato Bass
    s.setup(4, 73, vol=72, pan=80, rev=60)    # Flute
    s.setup(9, 0, vol=62, pan=64, rev=30)     # Sleigh Bells (83) & Triangle (81)

    # 전통 징글벨(퍼블릭 도메인, James Lord Pierpont 1857) + 귀여운 유아 오리지널 B파트 편곡
    prog_A = [("G", "maj"), ("G", "maj"), ("G", "maj"), ("G", "maj"),
              ("C", "maj"), ("G", "maj"), ("A", "7"), ("D", "7")]
    prog_A2 = [("G", "maj"), ("G", "maj"), ("G", "maj"), ("G", "maj"),
               ("C", "maj"), ("G", "maj"), ("D", "7"), ("G", "maj")]
    prog_B = [("C", "maj"), ("G", "maj"), ("A", "min"), ("D", "maj"),
              ("C", "maj"), ("G", "maj"), ("A", "min"), ("D", "7")]

    jingle_1 = [
        ("B5", 0.5), ("B5", 0.5), ("B5", 1.0), ("B5", 0.5), ("B5", 0.5), ("B5", 1.0),
        ("B5", 0.5), ("D6", 0.5), ("G5", 0.75), ("A5", 0.25), ("B5", 2.0),
        ("C6", 0.5), ("C6", 0.5), ("C6", 0.75), ("C6", 0.25), ("C6", 0.5), ("B5", 0.5), ("B5", 0.5), ("B5", 0.5),
        ("B5", 0.5), ("A5", 0.5), ("A5", 0.5), ("B5", 0.5), ("A5", 1.0), ("D6", 1.0),
    ]
    # 8마디로 늘리기 (박자 2배 = 4마디씩 2회 → 8마디 32박)
    def double_time(ph):
        return [(p, d * 2) for p, d in ph]

    mel_A1 = double_time(jingle_1)  # 32 beats = 8 bars
    jingle_2 = jingle_1[:18] + [
        ("D6", 0.5), ("D6", 0.5), ("C6", 0.5), ("A5", 0.5), ("G5", 2.0),
    ]
    mel_A2 = double_time(jingle_2)  # 32 beats = 8 bars

    # 포근한 산타 썰매 B파트 (8마디 32박)
    mel_B = [
        ("E5", 1.0), ("G5", 0.5), ("C6", 0.5), ("B5", 1.0), ("A5", 1.0),
        ("G5", 1.0), ("D5", 0.5), ("G5", 0.5), ("B5", 1.5), (None, 0.5),
        ("A5", 0.5), ("G5", 0.5), ("E5", 1.0), ("A5", 1.0), ("E5", 1.0),
        ("F#5", 2.0), ("D5", 1.5), (None, 0.5),
        ("E5", 1.0), ("G5", 0.5), ("C6", 0.5), ("B5", 1.0), ("A5", 1.0),
        ("G5", 1.0), ("B5", 0.5), ("D6", 0.5), ("B5", 1.5), (None, 0.5),
        ("C6", 0.5), ("B5", 0.5), ("A5", 1.0), ("G5", 1.0), ("E5", 1.0),
        ("D5", 1.0), ("F#5", 1.0), ("A5", 1.5), (None, 0.5),
    ]

    def sleigh_accomp(chords, b0, bells=True):
        for i, (rt, kd) in enumerate(chords):
            b = b0 + i * 4
            cn = chord_notes(rt, kd, 4)
            r_low = n(f"{rt}3")
            # 피치카토 + 마림바 통통 코드
            s.note(3, r_low, b + 0.0, 0.5, vel=74)
            s.strum(2, cn[:3], b + 1.0, 0.45, vel=58, spread=0.02)
            s.note(3, r_low + 7 if r_low + 7 <= 62 else r_low - 5, b + 2.0, 0.5, vel=68)
            s.strum(2, cn[:3], b + 3.0, 0.45, vel=56, spread=0.02)
            if bells:
                # 맑은 썰매방울(Jingle Bell, GM 83) 톡-톡-톡-톡
                s.perc(83, b + 0.0, 46)
                s.perc(83, b + 1.0, 38)
                s.perc(83, b + 2.0, 44)
                s.perc(83, b + 3.0, 38)
                if i % 4 == 3:
                    s.perc(81, b + 3.0, 48)

    # 2마디 썰매방울 인트로
    sleigh_accomp([("G", "maj"), ("D", "7")], 0, bells=True)
    s.arp(1, [n("G5"), n("B5"), n("D6"), n("G6")], 0, 0.5, 1.0, vel=62)
    # A1 (첼레스타 + 글로켄슈필)
    sleigh_accomp(prog_A, 8, bells=True)
    s.melody(0, mel_A1, 8, base_vel=82, leg=0.86)
    s.melody(1, [(p, d, 0.72) for p, d in mel_A1], 8, base_vel=68, leg=0.75)
    # A2
    sleigh_accomp(prog_A2, 40, bells=True)
    s.melody(0, mel_A2, 40, base_vel=84, leg=0.86)
    s.melody(1, [(p, d, 0.75) for p, d in mel_A2], 40, base_vel=70, leg=0.75)
    # B (플루트 산타 썰매)
    sleigh_accomp(prog_B, 72, bells=False)
    s.melody(4, mel_B, 72, base_vel=78, leg=0.94)
    # A2 reprise
    sleigh_accomp(prog_A2, 104, bells=True)
    s.melody(0, mel_A2, 104, base_vel=86, leg=0.86)
    s.melody(1, [(p, d, 0.78) for p, d in mel_A2], 104, base_vel=72, leg=0.76)
    # 종지
    s.note(3, "G3", 136, 1.8, vel=74)
    s.arp(0, [n("G4"), n("B4"), n("D5"), n("G5"), n("B5"), n("G6")], 136, 0.25, 2.2, vel=66)
    s.perc(83, 136.0, 50)
    s.perc(81, 137.25, 56)
    return s


TRACKS = [
    ("sunshine", make_sunshine, -16.0, 9500, 0.42, 0.32),
    ("hopscotch", make_hopscotch, -16.0, 9500, 0.40, 0.30),
    ("bubbles", make_bubbles, -16.5, 9200, 0.52, 0.38),
    ("peekaboo", make_peekaboo, -16.0, 9500, 0.38, 0.28),
    ("yummy", make_yummy, -16.2, 9200, 0.44, 0.32),
    ("picnic", make_picnic, -17.5, 8800, 0.52, 0.38),
    ("twinkle", make_twinkle, -18.0, 8600, 0.60, 0.44),
    ("lullaby", make_lullaby, -19.0, 8200, 0.64, 0.46),
    ("cuddle", make_cuddle, -18.8, 8400, 0.58, 0.42),
    ("jingle", make_jingle, -16.2, 9200, 0.48, 0.36),
]


def main():
    only = set(sys.argv[1:])
    print("유주 놀이터 배경음악 생성 시작...")
    for name, fn, db, lp, room, rlvl in TRACKS:
        if only and name not in only:
            continue
        song = fn()
        render_song(song, name, target_db=db, warm_lp=lp, rev_room=room, rev_level=rlvl)
    print("완료!")


if __name__ == "__main__":
    main()
