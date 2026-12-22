# 새 친구 그림 묶기. 원본 네 장(앉은 얼굴 idle, 눈 감은 얼굴 shut, 크게 웃는 얼굴 aah, 자는 모습 nap)을 한 장(1536x1152)으로.
#   python tools/world/pack2.py 원본폴더 [이름,이름|all] [--sheet 확인사진.jpg]
# 칸: 앉은 그림 768 | 자는 그림 768 | 감은 눈 384 | 크게 벌린 입 384 | 앉은 볼록함 384 | 자는 볼록함 384
# 결과: world/fr/<id>.webp, world/fr.json (자리: tools/world/fr_spots.json이 있으면 그쪽이 먼저)
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cut import matte

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..')); OUT = os.path.join(ROOT, 'world', 'fr'); S, F = 768, 384
NAME = dict(yuju='유주', rabbit='토끼', puppy='강아지', cat='고양이', bear='곰', panda='판다', elephant='코끼리', pig='돼지', chick='병아리', sheep='양', lion='사자', tiger='호랑이', monkey='원숭이', fox='여우', squirrel='다람쥐', raccoon='라쿤', deer='사슴', giraffe='기린', koala='코알라', penguin='펭귄', shark='상어', whale='고래', octo='문어', turtle='거북이', crab='꽃게', fish='물고기', dolphin='돌고래')
SPOT = json.load(open(os.path.join(HERE, 'fr_spots.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'fr_spots.json')) else {}

def read(raw, fid, k):
    p2 = os.path.join(raw, f'p2_{fid}_{k}.png'); p = p2 if os.path.exists(p2) else os.path.join(raw, f'p_{fid}_{k}.png')
    c, al = matte(np.asarray(Image.open(p).convert('RGB'))); lab, n = nd.label(al > .3)
    if n > 1: sz = nd.sum(al > .3, lab, range(1, n + 1)); big = np.isin(lab, [i + 1 for i in range(n) if sz[i] > sz.max() * .01]); al = al * nd.binary_dilation(big, iterations=3)
    a = np.concatenate([c / 255 * al[..., None], al[..., None]], -1).astype(np.float32); return a      # 투명도를 미리 곱한 0~1
def box(al, pad=4): ys, xs = np.where(al > .06); return max(0, xs.min() - pad), max(0, ys.min() - pad), min(al.shape[1], xs.max() + pad + 1), min(al.shape[0], ys.max() + pad - 1)
def warp(a, M, size, rs=Image.BICUBIC):      # M: 결과 자리(px) → 원본 자리(px) (a,b,c,d,e,f)
    return np.stack([np.asarray(Image.fromarray(a[..., k]).transform(size, Image.AFFINE, M, rs)) for k in range(a.shape[2])], -1).clip(0, 1)
def fit(a, bb, s):                            # bb 네모를 s×s로 줄이기(먼저 흐려서 자글거림 없이)
    x0, y0, x1, y1 = bb; return np.stack([np.asarray(Image.fromarray(a[..., k]).resize((s, s), Image.LANCZOS, box=(x0, y0, x1, y1))) for k in range(a.shape[2])], -1).clip(0, 1)
def bleed(p):                                 # 투명한 곳에도 가까운 색을 넣어 가장자리가 거뭇해지지 않게
    al = p[..., 3:]; rgb = np.where(al > .004, p[..., :3] / np.maximum(al, .004), 0); solid = al[..., 0] > .5
    if solid.any() and not solid.all(): i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); near = rgb[i[0], i[1]]; rgb = np.where(al > .5, rgb, near)
    return np.concatenate([rgb.clip(0, 1), al], -1)
def register(a, b, bb):                       # b(웃는 얼굴)를 a(앉은 얼굴)에 겹치는 크기·자리 찾기. 눈·입처럼 크게 다른 곳은 무시
    q = 5; H = bb[3] - bb[1]; A = nd.zoom(nd.gaussian_filter(a, (q * .6, q * .6, 0)), (1 / q, 1 / q, 1), order=1); B = nd.gaussian_filter(b, (q * .6, q * .6, 0)); B = nd.zoom(B, (1 / q, 1 / q, 1), order=1); n = A.shape[0]
    yy, xx = np.mgrid[0:n, 0:A.shape[1]].astype(np.float32); cx, cy = (bb[0] + bb[2]) / 2 / q, (bb[1] + H * .35) / q; w = ((yy > bb[1] / q - 4) & (yy < (bb[1] + H * .68) / q) & (xx > bb[0] / q - 4) & (xx < bb[2] / q + 4)).astype(np.float32); W = w.sum()
    def cost(p, tau=.16):
        sx, sy, tx, ty = p; co = [(yy - cy) * sy + cy + ty, (xx - cx) * sx + cx + tx]; d = 0
        for k in range(4): d = d + np.abs(nd.map_coordinates(B[..., k], co, order=1, mode='nearest') - A[..., k])
        return float((np.minimum(d / 3, tau) * w).sum() / W)
    ba = box(a[..., 3]); b2 = box(b[..., 3]); s0 = (b2[2] - b2[0]) / (ba[2] - ba[0]); s1 = (b2[3] - b2[1]) / (ba[3] - ba[1]); best = None
    for s in (s0, s1, (s0 + s1) / 2, 1):
        tx = ((b2[0] + b2[2]) - (ba[0] + ba[2])) / 2 / q
        for dy in (-2, 0, 2):
            ty = (b2[1] - ba[1]) / q + (cy - ba[1] / q) * (s - 1) + dy; r = minimize(cost, [s, s, tx, ty], method='Nelder-Mead', options=dict(maxiter=130, xatol=.01, fatol=1e-5, initial_simplex=[[s, s, tx, ty], [s * 1.03, s, tx, ty], [s, s * 1.03, tx, ty], [s, s, tx + 2, ty], [s, s, tx, ty + 2]]))
            if best is None or r.fun < best.fun: best = r
    r = minimize(cost, best.x, method='Nelder-Mead', options=dict(maxiter=260, xatol=.002, fatol=1e-6)); sx, sy, tx, ty = r.x; X, Y = cx * q, cy * q; return (sx, 0, X - sx * X + tx * q, 0, sy, Y - sy * Y + ty * q), r.fun

def comp(m, small): lab, n = nd.label(m); o = nd.find_objects(lab); return [(int((lab[o[i]] == i + 1).sum()), o[i], lab == i + 1) for i in range(n) if (lab[o[i]] == i + 1).sum() > small]
def norm(p, s=F):                             # 볼록한 정도: 테두리에서 먼 만큼 높게 + 그림 밝기로 잔주름
    A = p; a = A[..., 3]; n = a.shape[0]; d = nd.distance_transform_edt(np.pad(a > .5, 1))[1:-1, 1:-1]; k = d.max(); h = np.sqrt(np.clip(1 - (1 - np.clip(d / (k * .62), 0, 1)) ** 2, 0, 1)) * 60 * n / 512; h = nd.gaussian_filter(h, 11 * n / 512); lum = nd.gaussian_filter((A[..., :3] * [.3, .59, .11]).sum(-1), 5 * n / 512); h = h + lum * 9 * n / 512
    gx, gy = nd.sobel(h, 1) / 8, nd.sobel(h, 0) / 8; nx, ny = -gx * 1.5, -gy * 1.5; l = np.sqrt(nx * nx + ny * ny + 1); return np.stack([np.asarray(Image.fromarray((v / l).astype(np.float32)).resize((s, s), Image.BOX)) for v in (nx, ny)], -1)

def one(job):
    raw, fid = job; sp = SPOT.get(fid, {}); a, b, z, e = (read(raw, fid, k) for k in ('idle', 'aah', 'nap', 'shut')); bb = box(a[..., 3]); W, H = bb[2] - bb[0], bb[3] - bb[1]; regs = []
    for k, im in (('', b), ('_shut', e)):      # 겹치는 자리는 한 번 찾으면 저장해 두고 다시 써요
        rf = os.path.join(raw, f'reg_{fid}{k}.json')
        if os.path.exists(rf): regs.append(json.load(open(rf)))
        else: M, err = register(a, im, bb); regs.append([[float(v) for v in M], float(err)]); json.dump(regs[-1], open(rf, 'w'))
    (M, err), (M2, err2) = regs
    A = fit(a, bb, S); kx, ky = W / S, H / S; put = lambda im, M: warp(nd.gaussian_filter(im, (ky * .3, kx * .3, 0)), (M[0] * kx, 0, M[0] * (bb[0] + kx / 2) + M[2] - .5, 0, M[4] * ky, M[4] * (bb[1] + ky / 2) + M[5] - .5), (S, S)); B, E = put(b, M), put(e, M2)
    al = A[..., 3]; ins = nd.binary_erosion(al > .9, iterations=7); L = lambda p: (p[..., :3] * [.3, .59, .11]).sum(-1); la, lb = L(A), L(B); yy, xx = np.mgrid[0:S, 0:S] / S
    df = lambda X: nd.gaussian_filter(np.abs(A - X)[..., :3].max(-1), 2.2); D, D2 = df(B), df(E); ld = L(E)
    # 눈: 앉은 그림에서만 아주 어두운 두 덩이
    if 'eyes' in sp: eyes = sp['eyes']
    else:
        dark = nd.binary_opening((la < .30) & (np.maximum(ld, lb) > la + .10) & ins & (yy < .72), iterations=4); cs = sorted(comp(dark, 300), key=lambda c: -c[0])[:5]; best = None
        for i in range(len(cs)):
            for j in range(i + 1, len(cs)):
                p, q = cs[i], cs[j]; cy = [(o[1][0].start + o[1][0].stop) / 2 for o in (p, q)]; cx = [(o[1][1].start + o[1][1].stop) / 2 for o in (p, q)]; sc = min(p[0], q[0]) - abs(p[0] - q[0]) * .5 - abs(cy[0] - cy[1]) * 60
                if abs(cx[0] - cx[1]) > S * .12 and (best is None or sc > best[0]): best = (sc, p, q)
        eyes = [] if best is None else [[(o[1][1].start + o[1][1].stop) / 2 / S, (o[1][0].start + o[1][0].stop) / 2 / S, (o[1][1].stop - o[1][1].start) / S, (o[1][0].stop - o[1][0].start) / S] for o in sorted(best[1:], key=lambda o: o[1][1].start)]
    if len(eyes) < 2: print('!! 눈 못 찾음', fid); eyes = eyes or [[.4, .35, .1, .1], [.6, .35, .1, .1]]
    ex, ey = (eyes[0][0] + eyes[-1][0]) / 2, (eyes[0][1] + eyes[-1][1]) / 2; eh = max(e[3] for e in eyes); gap = eyes[-1][0] - eyes[0][0]
    # 크게 벌린 입: 웃는 그림의 짙은 붉은 속과 그 둘레(이·혀)
    r, g, bl = (B[..., k] for k in range(3)); red = (r > .30) & (r - g > .26) & (r - bl > .16) & (g < .36) & (abs(xx - ex) < gap * .95) & (yy > ey - eh * .2) & (yy < ey + gap * 1.5) & ins
    if 'aah' in sp: aah = sp['aah']
    else:
        rc = sorted(comp(nd.binary_opening(red, iterations=2), 300), key=lambda c: -c[0] + 40000 * abs((c[1][1].start + c[1][1].stop) / 2 / S - ex)); c = rc[0] if rc else None
        aah = [ex, ey + gap * .7, gap * .8, gap * .5] if c is None else [(c[1][1].start + c[1][1].stop) / 2 / S, (c[1][0].start + c[1][0].stop) / 2 / S, (c[1][1].stop - c[1][1].start) / S, (c[1][0].stop - c[1][0].start) / S]
        if c is None: print('!! 큰 입 못 찾음', fid)
    # 앉은 그림의 작은 입: 큰 입 네모 안에서 웃는 그림과 상관없이 붉거나 짙은 곳
    if 'mouth' in sp: mo = sp['mouth']
    else:
        r, g, bl = (A[..., k] for k in range(3)); inb = (abs(xx - aah[0]) < aah[2] * .45) & (yy > aah[1] - aah[3] * .75) & (yy < aah[1] + aah[3] * .7); q = (r - g > .30) & (g < .45) & inb & ins; md = comp(nd.binary_opening(q, iterations=1), 60); md.sort(key=lambda c: -c[0]); c = md[0] if md else None
        mo = [aah[0], aah[1] - aah[3] * .2, aah[2] * .4, aah[3] * .35] if c is None else [(c[1][1].start + c[1][1].stop) / 2 / S, (c[1][0].start + c[1][0].stop) / 2 / S, (c[1][1].stop - c[1][1].start) / S, (c[1][0].stop - c[1][0].start) / S]
        if c is None: print('!! 작은 입 못 찾음', fid)
    # 조각 만들기: 두 그림이 다른 곳만 오려서, 둘레 색이 이어지게 맞춰요
    diff = (D > .055) & ins
    def zone(cs, gx, gy): m = np.zeros((S, S), bool); [m.__ior__(((xx - c[0]) / (c[2] * gx + .012)) ** 2 + ((yy - c[1]) / (c[3] * gy + .012)) ** 2 < 1) for c in cs]; return m
    ez = zone(eyes, sp.get('ex', 1.0), sp.get('ey', 1.0)); em = nd.binary_closing((D2 > .05) & ins & ez, iterations=5) | zone(eyes, .60, .60); em = nd.binary_fill_holes(nd.binary_dilation(em, iterations=4)) & ins
    mz = zone([aah], sp.get('mx', .86), sp.get('my', .98)); mm = nd.binary_closing(diff & mz, iterations=6) | nd.binary_closing(diff & ez, iterations=5) | zone([aah], .54, .56) | zone([mo], .62, .75) | zone(eyes, .60, .60); mm = nd.binary_fill_holes(nd.binary_dilation(mm, iterations=5)) & ins
    def patch(m, X, DX):
        ring = nd.binary_dilation(m, iterations=16) & ~nd.binary_dilation(m, iterations=1) & (al > .9) & (DX < .16); w = nd.gaussian_filter(ring.astype(np.float32), 26) + 1e-5; d = np.stack([nd.gaussian_filter((A - X)[..., k] * ring, 26) / w for k in range(3)], -1); p = (X[..., :3] + d.clip(-.22, .22)).clip(0, 1)
        ok = nd.binary_erosion((al > .9) & (X[..., 3] > .93), iterations=4); s = nd.gaussian_filter((nd.binary_dilation(m, iterations=2) & ok).astype(np.float32), 3.2) * nd.binary_dilation(ok, iterations=3); return np.concatenate([p * s[..., None], s[..., None]], -1)
    pe, pm = patch(em, E, D2), patch(mm, B, D); ys, xs = np.where((pe[..., 3] > .004) | (pm[..., 3] > .004)); g = 14; fb = [max(0, xs.min() - g), max(0, ys.min() - g), min(S, xs.max() + g + 1), min(S, ys.max() + g + 1)]
    PE, PM = fit(pe, fb, F), fit(pm, fb, F)
    for P in (PE, PM): P[:3] = 0; P[-3:] = 0; P[:, :3] = 0; P[:, -3:] = 0
    # 자는 그림
    nb = box(z[..., 3]); Z = fit(z, nb, S); nW, nH = nb[2] - nb[0], nb[3] - nb[1]; area = np.sqrt((a[..., 3] > .5).sum() / (z[..., 3] > .5).sum()) * nH / H   # 넓이가 같아지는 키 비율
    # 자리: 이마 f, 코 o, 입 m, 가슴 c, 배 b
    my = mo[1]; an = dict(f=[ex, max(.04, ey - eh * 1.05)], o=[(ex + mo[0]) / 2, ey + (my - ey) * .5], m=[mo[0], my], c=[mo[0], my + (.9 - my) * .36], b=[mo[0], my + (.9 - my) * .68]); an.update(sp.get('an', {}))
    # 얼굴 지키기(진흙이 묻어도 눈·입은 보이게)
    fy, fx = (np.mgrid[0:F, 0:F] + .5) / F; pro = np.zeros((F, F))
    for e in eyes: pro = np.maximum(pro, np.exp(-(((fx - e[0]) / (e[2] * .66 + .01)) ** 2 + ((fy - e[1]) / (e[3] * .66 + .01)) ** 2) ** 2))
    pro = np.maximum(pro, .8 * np.exp(-(((fx - mo[0]) / (mo[2] * .62 + .01)) ** 2 + ((fy - mo[1]) / (mo[3] * .62 + .01)) ** 2) ** 2)); n1, n2 = norm(A), norm(Z); one_ = np.ones((F, F))
    cells = [(0, 0, bleed(A)), (S, 0, bleed(Z)), (0, S, bleed(PE)), (F, S, bleed(PM)), (2 * F, S, np.stack([n1[..., 0] * .5 + .5, n1[..., 1] * .5 + .5, pro, one_], -1)), (3 * F, S, np.stack([n2[..., 0] * .5 + .5, n2[..., 1] * .5 + .5, one_ * 0, one_], -1))]
    sh = np.zeros((S + F, S * 2, 4), np.float32)
    for x, y, p in cells: sh[y:y + p.shape[0], x:x + p.shape[1]] = p
    os.makedirs(OUT, exist_ok=True); Image.fromarray((sh.clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(OUT, fid + '.webp'), quality=88, method=4, alpha_quality=92, exact=True)
    rd = lambda v: [round(float(t), 4) for t in v]
    meta = dict(name=NAME[fid], ar=round(W / H, 4), eyes=[rd(e) for e in eyes], mouth=rd(mo), aah=rd(aah), fb=rd([fb[0] / S, fb[1] / S, S / (fb[2] - fb[0]), S / (fb[3] - fb[1])]), an={k: rd(v) for k, v in an.items()}, nap=dict(ar=round(nW / nH, 4), k=round(float(area), 4), an={k: rd(v) for k, v in sp.get('nap', dict(f=[.3, .3], o=[.33, .55], m=[.33, .62], c=[.5, .72], b=[.68, .6])).items()}))
    # 확인용 사진: 앉음(자리 표시) · 감은 눈 · 큰 입(뜬 눈) · 큰 입 + 감은 눈 · 자는 모습
    def show(*ps):
        o = A.copy()
        for p in ps: o = p + o * (1 - p[..., 3:])
        bg = np.array([.52, .74, .80]); im = (o[..., :3] + bg * (1 - o[..., 3:])).clip(0, 1); return Image.fromarray((im * 255).astype(np.uint8)).resize((round(300 * min(1, W / H)), round(300 * min(1, H / W))), Image.LANCZOS)
    t = Image.new('RGB', (1500, 330), (133, 189, 204)); im0 = show(); dr = ImageDraw.Draw(im0); w0, h0 = im0.size
    for e, col in [(e, (0, 90, 255)) for e in eyes] + [(mo, (255, 0, 160)), (aah, (255, 255, 0))]: dr.rectangle([(e[0] - e[2] / 2) * w0, (e[1] - e[3] / 2) * h0, (e[0] + e[2] / 2) * w0, (e[1] + e[3] / 2) * h0], outline=col, width=2)
    for k, v in an.items(): dr.ellipse([v[0] * w0 - 3, v[1] * h0 - 3, v[0] * w0 + 3, v[1] * h0 + 3], fill=(0, 160, 0)); dr.text((v[0] * w0 + 4, v[1] * h0 - 6), k, fill=(0, 0, 0))
    for i, im in enumerate([im0, show(), show(pe), show(pm)]): t.paste(im, (i * 300 + (300 - im.width) // 2, 20 + 300 - im.height))
    zi = (Z[..., :3] + np.array([.52, .74, .80]) * (1 - Z[..., 3:])).clip(0, 1); zh = round(300 * min(1, H / W) * area); zw = round(zh * nW / nH); zi = Image.fromarray((zi * 255).astype(np.uint8)).resize((zw, zh), Image.LANCZOS); dr = ImageDraw.Draw(zi)
    for k, v in meta['nap']['an'].items(): dr.ellipse([v[0] * zw - 3, v[1] * zh - 3, v[0] * zw + 3, v[1] * zh + 3], fill=(0, 160, 0)); dr.text((v[0] * zw + 4, v[1] * zh - 6), k, fill=(0, 0, 0))
    t.paste(zi, (1200 + max(0, (300 - zw) // 2), 20 + 300 - zh)); ImageDraw.Draw(t).text((6, 4), f'{fid} err {err:.4f} {err2:.4f} nap k {area:.2f}', fill=(0, 0, 0)); return fid, meta, np.asarray(t)

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    raw = sys.argv[1]; ids = list(NAME) if len(sys.argv) < 3 or sys.argv[2] == 'all' else sys.argv[2].split(','); fj = os.path.join(ROOT, 'world', 'fr.json'); META = json.load(open(fj, encoding='utf-8')) if os.path.exists(fj) else {}
    with ProcessPoolExecutor(min(11, len(ids))) as ex: R = list(ex.map(one, [(raw, i) for i in ids]))
    for fid, m, _ in R: META[fid] = m; print(fid, os.path.getsize(os.path.join(OUT, fid + '.webp')) // 1024, 'KB', 'ar', m['ar'], 'nap', m['nap']['ar'], m['nap']['k'])
    json.dump({k: META[k] for k in NAME if k in META}, open(fj, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if '--sheet' in sys.argv:
        p = sys.argv[sys.argv.index('--sheet') + 1]; n = 7
        for i in range(0, len(R), n): im = np.concatenate([r[2] for r in R[i:i + n]], 0); Image.fromarray(im).save(p.replace('.jpg', f'{i // n}.jpg'), quality=88)
