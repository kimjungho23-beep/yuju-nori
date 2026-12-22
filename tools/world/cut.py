# 단색 바탕(초록·분홍·흰색) 그림에서 물건을 오려 world/art/이름.webp로 저장
#   python tools/world/cut.py 원본.png 이름1,이름2,... [긴쪽px=640 | px1,px2,...] [--keep 최소넓이비율] [--rows N]
#   이름이 하나면 통째로, 여럿이면 떨어진 덩어리를 왼쪽 위부터 차례로 나눠요. '-'는 버리기
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'world', 'art')

def matte(rgb):
    """바탕색을 스스로 알아내서 (색, 투명도)를 돌려줌"""
    a = rgb.astype(np.float32); b = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)]); key = np.median(b, axis=0); r, g, bl = a[..., 0], a[..., 1], a[..., 2]
    if key[1] > 180 and key[0] < 120 and key[2] < 120:      # 초록
        k = key[1] - max(key[0], key[2]); s = np.clip((g - np.maximum(r, bl)) / k, 0, 1); kind = 'g'
    elif key[0] > 180 and key[2] > 180 and key[1] < 120:    # 분홍(마젠타)
        k = min(key[0], key[2]) - key[1]; s = np.clip((np.minimum(r, bl) - g) / k, 0, 1); kind = 'm'
    else: kind = 'w'
    if kind != 'w':
        # 바탕에 아주 가까운 것만 완전히 투명, 물건 안쪽의 비슷한 색(분홍 볼, 초록 잎)은 살리기
        d = np.sqrt(((a - key) ** 2).sum(-1)); sure = d < 60; near = nd.binary_dilation(sure, iterations=5)
        al = np.where(sure, 0, np.where(near, 1 - s, 1)); al = np.clip((al - .06) / .88, 0, 1)
        A = np.maximum(al, .02)[..., None]; c = np.clip((a - (1 - A) * key) / A, 0, 255); e = near & (al > 0)
        # 가장자리에 남은 바탕빛 빼기
        if kind == 'g': c[..., 1] = np.where(e, np.minimum(c[..., 1], np.maximum(c[..., 0], c[..., 2]) * 1.02 + 2), c[..., 1])
        else:
            lim = c[..., 1] * 1.0 + 60; ex = e & (np.minimum(c[..., 0], c[..., 2]) > lim) & (al < .97); m = np.minimum(c[..., 0], c[..., 2]) - lim; c[..., 0] = np.where(ex, c[..., 0] - m, c[..., 0]); c[..., 2] = np.where(ex, c[..., 2] - m, c[..., 2])
        return c, al
    white = a.min(-1) >= 243; lab, n = nd.label(white); ed = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; bg = np.isin(lab, list(ed)); al = 1 - nd.gaussian_filter(bg.astype(np.float32), 1.0); al = np.where(bg, np.minimum(al, .5), np.maximum(al, .5)); al = np.clip((al - .42) / .58, 0, 1); return a, al

def save(c, al, name, px, pad=2):
    ys, xs = np.where(al > .03); y0, y1, x0, x1 = max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1
    A = al[y0:y1, x0:x1, None]; pm = np.concatenate([c[y0:y1, x0:x1] * A, A * 255], -1).clip(0, 255).astype(np.uint8); im = Image.fromarray(pm, 'RGBA'); k = min(1, px / max(im.size)); size = (max(1, round(im.width * k)), max(1, round(im.height * k)))
    f = [Image.fromarray(np.asarray(im)[..., i]).resize(size, Image.LANCZOS) for i in range(4)]; q = np.stack([np.asarray(x) for x in f], -1).astype(np.float32); aa = q[..., 3:4]; rgb = np.where(aa > 0, np.clip(q[..., :3] * 255 / np.maximum(aa, 1), 0, 255), 0); out = Image.fromarray(np.concatenate([rgb, aa], -1).astype(np.uint8), 'RGBA')
    os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, name + '.webp'); out.save(p, 'WEBP', quality=90, method=6, alpha_quality=95); print(f'{name} {out.width}x{out.height} {os.path.getsize(p) // 1024}KB')

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; src, names = args[0], args[1].split(','); px = [int(v) for v in (args[2] if len(args) > 2 else '640').split(',')]; keep = float(sys.argv[sys.argv.index('--keep') + 1]) if '--keep' in sys.argv else .0025
    c, al = matte(np.asarray(Image.open(src).convert('RGB')))
    if len(names) == 1: 
        lab, n = nd.label(al > .15); sz = nd.sum(al > .15, lab, range(1, n + 1)); big = np.isin(lab, [i + 1 for i in range(n) if sz[i] > al.size * keep * .3]); al = al * nd.binary_dilation(big, iterations=3); save(c, al, names[0], px[0]); return
    m = nd.binary_dilation(al > .25, iterations=9); lab, n = nd.label(m); sz = nd.sum(al > .25, lab, range(1, n + 1)); ids = [i + 1 for i in range(n) if sz[i] > al.size * keep]; box = nd.find_objects(lab); H = al.shape[0]
    cs = [(i, (box[i - 1][0].start + box[i - 1][0].stop) / 2, (box[i - 1][1].start + box[i - 1][1].stop) / 2) for i in ids]; cs.sort(key=lambda t: t[1]); rows = []
    for t in cs:
        if rows and abs(t[1] - np.mean([q[1] for q in rows[-1]])) < H * .16: rows[-1].append(t)
        else: rows.append([t])
    order = [t[0] for r in rows for t in sorted(r, key=lambda t: t[2])]
    if len(order) != len(names): print(f'!! 덩어리 {len(order)}개, 이름 {len(names)}개', [(round(t[2]), round(t[1])) for r in rows for t in sorted(r, key=lambda t: t[2])])
    for k, (i, nm) in enumerate(zip(order, names)):
        if nm != '-': save(c, al * (lab == i), nm, px[k] if k < len(px) else px[-1])
if __name__ == "__main__": main()
