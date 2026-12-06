# 눈 감은 조각·입 다문 조각 만들기: chars/fx_<id>.webp (1280x640, 왼쪽 절반=눈, 오른쪽 절반=입) + 확인판(지금 폴더의 fx_sheet*.jpg)
# 친구 그림(chars/chars.js)과 자는 얼굴(chars/zz_<id>.webp)에서 달라진 곳만 뽑아요. chars/motion.js가 이 조각을 원래 그림 위에 얹어요.
# 쓰기: python tools/art/fx_face.py <저장소 폴더> [save]   (save를 안 붙이면 확인판만)   필요: pillow numpy scipy
import sys, json, re, io, base64, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
root = sys.argv[1]; save = len(sys.argv) > 2 and sys.argv[2] == 'save'
ids = 'turtle shark fish whale penguin octo crab dolphin rabbit deer raccoon tiger puppy giraffe yuju yuju_play cat bear panda elephant lion monkey fox squirrel chick pig sheep koala'.split()
MAN = {  # 눈·입이 붙어서 잡히는 친구는 네모로 나눠요 [x0,y0,x1,y1]
 'fish': dict(eyes=[[80, 200, 185, 330], [255, 255, 380, 380]], mouth=[[155, 325, 254, 430]]),
 'dolphin': dict(eyes=[[62, 195, 155, 305], [268, 210, 400, 335]], mouth=[[118, 300, 264, 415]]),
 'puppy': dict(eyes=[[388, 108, 495, 228]], mouth=[[285, 232, 412, 350]]),
 'fox': dict(eyes=[[245, 212, 366, 315], [415, 185, 525, 279]], mouth=[[362, 282, 458, 368]]),
 'chick': dict(eyes=[[168, 190, 292, 300]], mouth=[[294, 212, 388, 340]]),
 'tiger': dict(eyes=[]),
}
SRC = dict(re.findall(r"""["']?(\w+)["']?\s*:\s*["']data:image/\w+;base64,([^"']+)""", open(f'{root}/chars/chars.js', encoding='utf8').read()))
info = {}; tiles = []
for id in ids:
    A = Image.open(io.BytesIO(base64.b64decode(SRC[id]))).convert('RGBA'); Z = Image.open(f'{root}/chars/zz_{id}.webp').convert('RGBA').resize(A.size)
    a = np.asarray(A).astype(int); z = np.asarray(Z).astype(int)
    d = np.abs(a[..., :3] - z[..., :3]).max(axis=2)
    m = (d > 38) & (a[..., 3] > 200) & (z[..., 3] > 200)
    m = ndi.binary_dilation(ndi.binary_opening(m, iterations=3), iterations=4)
    lab, n = ndi.label(m); comps = []
    for i in range(1, n + 1):
        c = lab == i; area = int(c.sum())
        if area < 500: continue
        ys, xs = np.nonzero(c); px = a[c][:, :3]
        comps.append(dict(c=c, area=area, cx=xs.mean(), cy=ys.mean(), dark=(px.max(axis=1) < 90).mean(), red=((px[:, 0] > px[:, 1] + 45) & (px[:, 0] > px[:, 2] + 30)).mean()))
    man = MAN.get(id, {})
    def boxes(bs):
        k = np.zeros(m.shape, bool)
        for x0, y0, x1, y1 in bs: k[y0:y1, x0:x1] = True
        return m & k
    if 'eyes' in man: eye = boxes(man['eyes'])
    else:
        E = [c for c in comps if c['dark'] >= .3]; top = max([c['area'] for c in E], default=0)
        eye = np.zeros(m.shape, bool)
        for c in E:
            if c['area'] >= .65 * top: eye |= c['c']
    if 'mouth' in man: mouth = boxes(man['mouth'])
    else:
        M = sorted([c for c in comps if c['red'] >= .5 and c['dark'] < .1], key=lambda c: -c['area']); mouth = np.zeros(m.shape, bool)
        if M:
            mouth |= M[0]['c']
            for c in M[1:]:
                if np.hypot(c['cx'] - M[0]['cx'], c['cy'] - M[0]['cy']) < 60: mouth |= c['c']
    e2 = ndi.binary_dilation(eye, iterations=5) & ~ndi.binary_dilation(mouth, iterations=1)
    m2 = ndi.binary_dilation(mouth, iterations=5) & ~ndi.binary_dilation(eye, iterations=1)
    def patch(mask):
        al = Image.fromarray((mask * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(3))
        al = np.asarray(al).astype(float) / 255 * z[..., 3]
        p = z.copy(); p[..., 3] = al; return Image.fromarray(p.astype(np.uint8), 'RGBA')
    pe, pm = patch(e2), patch(m2)
    info[id] = dict(eye=bool(eye.any()), mouth=bool(mouth.any()))
    if save:
        sp = Image.new('RGBA', (1280, 640), (0, 0, 0, 0)); sp.paste(pe, (0, 0)); sp.paste(pm, (640, 0))
        sp.save(f'{root}/chars/fx_{id}.webp', 'WEBP', quality=86, method=6)
    def comp(*ps):
        c = Image.new('RGBA', A.size, (255, 255, 255, 255)); c.alpha_composite(A)
        for p in ps: c.alpha_composite(p)
        return c.convert('RGB').resize((300, 300), Image.LANCZOS)
    T = Image.new('RGB', (1200, 300), 'white')
    for i, t in enumerate([comp(), comp(pe), comp(pm), comp(pe, pm)]): T.paste(t, (i * 300, 0))
    ImageDraw.Draw(T).text((4, 4), id, fill=(0, 0, 0)); tiles.append(T)
for s in range(0, len(tiles), 7):
    S = Image.new('RGB', (1200, 300 * 7), 'white')
    for i, t in enumerate(tiles[s:s + 7]): S.paste(t, (0, i * 300))
    S.crop((0, 0, 1200, 300 * len(tiles[s:s + 7]))).save(f'fx_sheet{s // 7}.jpg', quality=88)
print(json.dumps(info))
