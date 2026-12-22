# 아스트라가 듣고 고른 소리: 바삭하게 씹기(crunch·crunchS), 옷장 문 열기(dooropen).  python sfx_last.py 이름
# (지금 앱에 든 crunch는 같은 방법으로 여러 벌 뽑아 그 가운데 고른 것이라, 다시 만들면 알갱이 자리가 조금 달라요)
import sys
import numpy as np
from snd import *
import sfx_house as H, sfx_soft_b as B
import imageio_ffmpeg
FF = imageio_ffmpeg.get_ffmpeg_exe()
def rd(n): return np.frombuffer(subprocess.run([FF, '-v', 'error', '-i', os.path.join(OUT, n + '.mp3'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, '<f4').astype(float)
def cut(x, L, a=.002, r=.03): y = x[:int(L * SR)].copy(); A, R = int(a * SR), min(len(y), int(r * SR)); y[:A] *= np.linspace(0, 1, A); y[-R:] *= np.linspace(1, 0, R) ** 1.5; return y
def fast(x, p): return np.interp(np.arange(int(len(x) / p)) * p, np.arange(len(x)), x)
def bite(r, big, a, m):
    """튀밥 터지는 알갱이 몇 알 + 오물오물 한 조각 = 와그작"""
    L = [(cut(fast(a[int((t := r.uniform(.1, len(a) / SR - .2)) * SR):][:int(.08 * SR)], r.uniform(1.1, 1.5)), .03, .001, .015), i * r.uniform(.022, .04), .8 * r.uniform(.6, 1)) for i in range(3 if big else 2)]
    return mix(*L, (cut(m[int((0 if big else .26) * SR):], .17), 0, .75))
def crunch():
    r = np.random.default_rng(7); a, m = (x / np.abs(x).max() * .7 for x in (rd('popcorn'), rd('munch'))); K = [('crunch%d' % (i + 1), bite(r, True, a, m)) for i in range(4)] + [('crunchS%d' % (i + 1), bite(r, False, a, m)) for i in range(3)]
    top = max(np.abs(b).max() for _, b in K); return ' / '.join(put_raw(n, b / top * .85) for n, b in K)
def put_raw(n, x):   # 크기를 다시 맞추지 않고 그대로 저장
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', os.path.join(OUT, n + '.mp3')], input=x.astype('<f4').tobytes(), check=True); return f'{n} {len(x) / SR:.2f}초'
def dooropen():
    """나무 문: 딸깍 → 부드럽게 스윽 → 통 하고 멈춤(경첩 삐걱거림 없이)"""
    r = H.G(301); o = sil(1.1); H.put(o, H.wood(430, r, .09, 1.0), 0, .55); H.put(o, lp(B.swish(r, .5, 260, 620, 300, 240, 900, .45), 1100), .09, .8)
    H.put(o, H.hit([(118, 1, .09), (188, .7, .06), (300, .35, .04)], .4, .004), .52, .5); return save('dooropen', room(lp(o, 2200), .16, .25, 1800))
if __name__ == '__main__': run({f.__name__: f for f in (crunch, dooropen)})
