# 첫 장면과 놀이 지도의 색·빛을 한 벌로 맞추고, 그림자·물그림자·구름 커튼 그림을 만들어요. (PIL, numpy만 써요)
#   python tools/world/polish_map.py <v118 원본 chars 폴더> <world/art 폴더> <저장할 chars 폴더>
# 원본에서 늘 새로 만들어요. 결과에 또 돌리면 색이 두 번 입혀지니 원본 폴더를 꼭 따로 두세요. (원본: git show 8bbf4b5:chars/…)
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

SRC, ART, OUT = (p.rstrip('/\\') + '/' for p in sys.argv[1:4])

def load(p): return np.asarray(Image.open(p).convert('RGBA'), np.float32) / 255
def save(a, name, q=86, aq=90):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    im.save(OUT + name + '.webp', quality=q, alpha_quality=aq, method=6)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def blur(a, r):   # 한 채널 [0,1]
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
def hsv(c):
    mx, mn = c.max(-1), c.min(-1); d = mx - mn + 1e-6; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx
def mix(a, b, w): return a + (b - a) * w[..., None]
def sat(c, k):    # k: 화소별 채도 배율
    l = (c @ np.array([.3, .59, .11], np.float32))[..., None]
    return l + (c - l) * (k[..., None] if np.ndim(k) else k)
def noise(h, w, n, seed):
    g = np.random.default_rng(seed).random((n, n * 2)).astype(np.float32)
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 - .5

def snow(c, k=1.0):
    """새하얗게 날아간 눈에 푸른 그늘과 따뜻한 볕을 돌려줘요."""
    h, s, v = hsv(c); w = ss(.62, .84, v) * (1 - ss(.16, .34, s)) * (1 - ss(.055, .10, s) * ss(18, 26, h) * (1 - ss(66, 80, h)))   # 길 테두리와 울타리의 크림색은 그대로
    shade = np.clip((1 - c.min(-1)) * 2.35 * k, 0, 1)
    white = np.array([1, .992, .972], np.float32); cool = np.array([.53, .70, .93], np.float32)
    return mix(c, white + (cool - white) * shade[..., None], w)

def grass(c):
    """형광에 가까운 연두를 햇볕 든 잔디색으로."""
    h, s, v = hsv(c); w = ss(62, 72, h) * (1 - ss(96, 124, h)) * ss(.4, .58, s)
    return mix(c, sat(c, .97) * np.array([.86, .965, .90], np.float32) + np.array([0, 0, .03], np.float32), w)

def path(c):
    """주황이 강한 길과 모래를 크림빛으로."""
    h, s, v = hsv(c); w = ss(20, 27, h) * (1 - ss(44, 52, h)) * ss(.2, .36, s) * (1 - ss(.62, .74, s)) * ss(.84, .93, v)
    return mix(c, sat(c, .76) * np.array([1.0, 1.0, 1.01], np.float32) + .018, w)

def board(name):
    a = load(SRC + name + '.webp'); c, al = a[..., :3], a[..., 3]; H, W = al.shape
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); y /= H; x /= W
    wide = W / H > 1.9
    c = path(grass(c))
    if 'snow' in name: c = mix(c, snow(c), 1 - ss(.425, .445, y))
    # 바다: 물가는 맑고 먼바다는 깊게
    h, s, v = hsv(c); sea = ss(.70, .735, y) * ss(165, 176, h) * (1 - ss(216, 224, h)) * ss(.16, .34, s)
    d = ss(.77, 1.02, y)[..., None]
    deep = c * (1 - d) * np.array([.97, .985, .985], np.float32) + c * d * np.array([.62, .83, .93], np.float32)
    l = c.min(-1); glow = np.clip(l - blur(l, W / 90), 0, 1) * sea * 1.5      # 물결무늬를 한 겹 더 또렷이
    c = mix(c, deep, sea) + glow[..., None] * np.array([.75, 1, .9], np.float32)
    # 멀수록 공기가 끼어요 (언덕 꼭대기 → 숲 가장자리)
    far = (1 - ss(.10, .30, y)) * .34
    # 놀이 집 둘레는 쉬는 자리: 뒤의 나무와 꽃만 색을 조금 풀어 집이 먼저 보여요 (길은 또렷하게)
    rest = np.zeros((H, W), np.float32); m = .82 if wide else 1
    for hx, hy, hw, hh in [(.148, .215, .15, .17), (.332, .19, .14, .17), (.668, .19, .14, .17), (.852, .215, .15, .17), (.50, .34, .12, .11), (.146, .545, .17, .14), (.824, .545, .18, .14)]:
        d = np.sqrt(((x - hx) / (hw * m)) ** 2 + ((y - hy) / hh) ** 2); rest = np.maximum(rest, 1 - ss(.7, 1.2, d))
    h, s, v = hsv(c); road = blur(ss(20, 27, h) * (1 - ss(50, 58, h)) * (s > .12) * (v > .7), 3)
    rest = rest * (blur(al, W / 300) > .97) * (1 - ss(.02, .25, road)) * ((y < .425) | (y > .49))
    soft = np.dstack([blur(np.clip(c[..., i], 0, 1), W / 1500) for i in range(3)])
    c = mix(c, soft, rest * .85); c = mix(c, sat(c, .80) * .88 + np.array([.115, .125, .115], np.float32), rest * .62)
    c = mix(c, np.array([.80, .915, .99], np.float32) * np.ones_like(c), far)
    # 왼쪽 위에서 드는 볕, 오른쪽 아래로 가라앉는 그늘, 들판에 떠가는 옅은 구름 그늘
    land = 1 - sea
    sun = np.exp(-(((x - .20) / .55) ** 2 + ((y - .18) / .5) ** 2))
    c = c * (1 + .045 * sun * land)[..., None] + (sun * land * .018)[..., None] * np.array([1, .8, .3], np.float32)
    dusk = ss(.75, 1.5, x + y * .55) * .10
    c = c * (1 - dusk[..., None] * np.array([1, .8, .45], np.float32))
    n = noise(H, W, 7, 11) + .5 * noise(H, W, 15, 5); c = c * (1 + np.clip(n, -.5, .5) * .05 * land)[..., None]
    out = np.dstack([np.clip(c, 0, 1), al]); save(out, name, 87)
    return al, sea * al

def shore(name, out):
    """물가에 밀려오는 거품 한 줄. 지형 그림의 물가 곡선을 그대로 따라가요."""
    a = load(SRC + name + '.webp'); c = a[..., :3]; H, W = a.shape[:2]
    h, s, v = hsv(c); ok = (v > .93) & (s < .16) & (np.arange(H)[:, None] > H * .69) & (np.arange(H)[:, None] < H * .80)
    ys = np.full(W, np.nan)
    for i in range(W):
        r = np.nonzero(ok[:, i])[0]
        if len(r): ys[i] = np.median(r)
    good = np.nonzero(~np.isnan(ys))[0]; ys = np.interp(np.arange(W), good, ys[good])
    k = W // 40; pad = np.pad(ys, k, 'edge'); med = np.array([np.median(pad[i:i + 2 * k + 1:6]) for i in range(W)])
    med = np.convolve(np.pad(med, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')
    w, hh = W // 2, round(H * .14 / 2); top = H * .69
    yy = np.arange(hh, dtype=np.float32)[:, None] * 2 + top; cy = med[::2][:w][None, :]
    u = (yy - cy) / H; xs = np.arange(w, dtype=np.float32)[None, :] / w
    lace = .5 + .5 * np.sin(xs * 61 + 2.2 * np.sin(xs * 17)); off = .0165 + .003 * np.sin(xs * 23 + 1)
    line = np.exp(-((u - off) / .0021) ** 2) * (.62 + .38 * lace)
    wash = ss(-.004, .004, u) * (1 - ss(off - .004, off + .001, u)) * .36
    al = np.clip(line + wash, 0, 1) * .92 * (1 - ss(.885, .915, xs))   # 야자나무 섬 앞에서는 스러져요
    save(np.dstack([np.ones((hh, w, 3), np.float32), al]), out, 70, 74)
    print(out, 'top 69%', 'height 14%')

def cast(name, out, squash=.24, shear=.34, dark=.50):
    """건물 모양 그대로 오른쪽 앞으로 눕는 그림자 (360px, 흐리게)."""
    im = Image.open(SRC + name + '.webp').convert('RGBA'); w, h = im.size; s = .5; W, H = round(w * s), round(h * s)
    a = im.getchannel('A').resize((W, H), Image.LANCZOS); bb = a.getbbox(); base = bb[3]
    CW, CH = round(W * 1.34), round(H * .46); pad = 12
    # 바닥선(base)을 축으로 위쪽이 앞으로 눕고 오른쪽으로 밀려요
    f = a.transform((CW, CH), Image.AFFINE, (1, -shear / squash, shear / squash * pad, 0, -1 / squash, base - 4 + pad / squash), Image.BILINEAR)
    g = np.asarray(f.filter(ImageFilter.GaussianBlur(5)), np.float32) / 255
    yy = np.arange(CH, dtype=np.float32)[:, None]; fade = 1 - ss(pad, CH * .92, yy)
    al = g * fade * dark
    save(np.dstack([np.ones((CH, CW, 1), np.float32) * np.array([.13, .17, .36], np.float32), al]), out, 60, 70)
    print(out, (CW, CH), 'base at y%.3f' % ((base - 4) / H), 'pad', pad / CH)

def strip(name, k=1.0):
    a = load(SRC + name + '.webp'); c, al = a[..., :3], a[..., 3]; H, W = al.shape
    y = (np.arange(H, dtype=np.float32) / H)[:, None] * np.ones((1, W), np.float32)
    c = grass(c)
    if 'snow' in name: c = snow(c)
    c = sat(c, .93)
    c = mix(c, np.array([.80, .925, 1], np.float32) * np.ones_like(c), (1 - ss(.15, .62, y)) * .30 + .10)
    # 그림이 한 바퀴 돌아 이어지는 자리의 밝기 차를 양쪽 끝에서 천천히 풀어, 세로 금이 안 보이게 해요
    R = W // 11; hold = (al[:, 2:14].mean(1) > .9) & (al[:, -14:-2].mean(1) > .9); d = (c[:, 2:14].mean(1) - c[:, -14:-2].mean(1)) * hold[:, None]
    k = np.hanning(25); k /= k.sum(); n = np.convolve(hold.astype(np.float32), k, 'same')[:, None] + 1e-3
    d = np.clip(np.stack([np.convolve(d[:, i], k, 'same') for i in range(3)], 1) / n, -.12, .12)[:, None, :].astype(np.float32)
    t = np.arange(W, dtype=np.float32); c = c + d * (ss(W - R, W, t) * .5 - (1 - ss(0, R, t)) * .5)[None, :, None]
    for e in (c, al): e[:, :2] = e[:, 2:3]; e[:, -2:] = e[:, -3:-2]   # 맨 끝 줄의 비치는 화소
    a = np.dstack([np.clip(c, 0, 1), al]); save(a, name, 86)
    # 물에 비친 마을: 뒤집고 흐리고, 가로 물결에 살짝 흔들려요. 좌우 끝은 이어져야 하니 세 장을 붙여 흐린 뒤 가운데만 써요
    keep = round(H * .9335); f = a[:keep][::-1]; w2 = W // 3; h2 = round(H * .5)
    im = Image.fromarray((np.clip(f, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((w2, h2), Image.LANCZOS)
    t = Image.new('RGBA', (w2 * 3, h2)); [t.paste(im, (w2 * i, 0)) for i in range(3)]
    t = t.filter(ImageFilter.BoxBlur((12, 20))).filter(ImageFilter.BoxBlur((9, 14))); g = np.asarray(t, np.float32)[:, w2:2 * w2] / 255
    g = np.stack([np.roll(g[i], round(2.2 * np.sin(i * .30) * min(1, i / 50)), 0) for i in range(h2)])
    yy = (np.arange(h2, dtype=np.float32) / h2)[:, None]
    g = np.dstack([sat(g[..., :3], 1.05) * np.array([.80, .95, .98], np.float32), g[..., 3] * (1 - ss(0, .7, yy)) * .36]); save(g, name + '_mirror', 72, 76)

def bridge():
    """다리는 기차와 같은 주황이라 서로 묻혔어요. 볕에 바랜 살구빛 돌로 바꿔 기차가 앞으로 나와요."""
    a = load(SRC + 'welcome_bridge.webp'); c, al = a[..., :3], a[..., 3]; H, W = al.shape
    y = (np.arange(H, dtype=np.float32) / H)[:, None] * np.ones((1, W), np.float32); h, s, v = hsv(c)
    w = ss(.205, .225, y) * (1 - ss(46, 56, h) * (1 - ss(300, 330, h))) * ss(.10, .22, s)
    l = (c @ np.array([.3, .59, .11], np.float32)); l = .40 + l * .80
    stone = l[..., None] * np.array([1.10, .955, .775], np.float32)
    c = mix(c, c * .30 + stone * .70, w)
    c = c * (1 - ss(.45, 1, y) * .10)[..., None]
    save(np.dstack([np.clip(c, 0, 1), al]), 'welcome_bridge', 88)

def peaks():
    a = load(SRC + 'welcome_peaks.webp'); c, al = a[..., :3], a[..., 3]; H, W = al.shape
    y = (np.arange(H, dtype=np.float32) / H)[:, None] * np.ones((1, W), np.float32)
    al = ss(.0, .75, al)   # 산 너머 구름이 비치지 않게
    c = snow(c, .8); c = sat(c, .78)
    c = mix(c, np.array([.74, .89, .995], np.float32) * np.ones_like(c), .30 + .34 * ss(.25, .8, y))
    save(np.dstack([np.clip(c, 0, 1), al]), 'welcome_peaks', 84)

def curtain():
    """지도로 넘어갈 때 양쪽에서 모여 화면을 덮는 구름. 오른쪽 것을 뒤집어 왼쪽에도 써요."""
    W, H = 900, 1000; im = Image.new('RGBA', (W, H)); wide = Image.open(ART + 'cloud_wide.webp').convert('RGBA'); small = Image.open(ART + 'cloud_small.webp').convert('RGBA')
    ImageDraw.Draw(im).rectangle((330, 0, W, H), fill=(246, 248, 253, 255))
    rng = np.random.default_rng(4); puffs = []
    for col, (cx, sc) in enumerate([(760, 1.15), (560, 1.1), (405, 1.02), (285, .86)]):
        n = [4, 5, 5, 6][col]
        for i in range(n):
            puffs.append((cx + rng.uniform(-45, 45), (i + (.5 if col % 2 else .1)) * H / (n - .6) + rng.uniform(-24, 24), sc * rng.uniform(.9, 1.12), col, i))
    for cx, cy, sc, col, i in puffs:
        p = wide if (i + col) % 3 else small; p = p.resize((round(p.width * sc), round(p.height * sc)), Image.LANCZOS)
        if (i * 7 + col) % 2: p = p.rotate(rng.uniform(-10, 10), Image.BICUBIC, expand=True)
        arr = np.asarray(p, np.float32) / 255; t = np.array([[.90, .945, 1], [.94, .967, 1], [.975, .986, 1], [1, 1, 1]], np.float32)[col]
        p = Image.fromarray((np.dstack([sat(arr[..., :3], .6) ** .72 * t, arr[..., 3]]) * 255).astype(np.uint8), 'RGBA')
        sh = Image.new('RGBA', p.size, (92, 140, 205, 0)); sh.putalpha(p.getchannel('A').point(lambda q: q * 62 // 255)); big = Image.new('RGBA', (W, H)); at = (round(cx - p.width / 2), round(cy - p.height / 2))
        big.paste(sh, (at[0] - 8, at[1] + 16)); im.alpha_composite(big.filter(ImageFilter.GaussianBlur(13)))
        big = Image.new('RGBA', (W, H)); big.paste(p, at); im.alpha_composite(big)
    a = np.asarray(im, np.float32) / 255; save(a, 'welcome_curtain', 82, 88)

def blooms():
    """맨 앞 꽃은 살짝 흐려서 눈길이 기차로 가요."""
    im = Image.open(SRC + 'welcome_blooms.webp').convert('RGBA'); a = np.asarray(im, np.float32) / 255
    pm = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]]); t = Image.fromarray((pm * 255).astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(3.4)).resize((544, 266), Image.LANCZOS)
    b = np.asarray(t, np.float32) / 255; c = b[..., :3] / np.maximum(b[..., 3:], 1e-3); c = grass(np.clip(c, 0, 1))
    save(np.dstack([np.clip(c * np.array([.95, .96, 1.0], np.float32), 0, 1), b[..., 3]]), 'welcome_blooms', 82)

def sprite(name):
    a = load(SRC + name + '.webp'); c = grass(a[..., :3])
    if 'snow' in name: c = snow(c)
    save(np.dstack([np.clip(c, 0, 1), a[..., 3]]), name, 88)

def islet():
    """퍼즐이 서 있을 작은 모래섬. 지형 그림의 선물 섬 왼쪽을 그대로 오려 오고, 뒤집어 오른쪽을 이어요."""
    Z = 3; im = Image.open(SRC + 'island_board.webp').convert('RGB').crop((2090, 1240, 2322, 1500)); w, h = im.size
    rock = [(395, 538), (320, 530), (250, 547), (190, 588), (157, 640), (152, 680), (147, 706), (126, 760), (133, 810), (172, 848), (230, 866)]
    base = [(380, 916), (500, 951), (650, 971), (800, 987), (928, 991), (928, 460), (800, 463), (700, 471), (620, 480)]
    plant = [(535, 495), (560, 430), (585, 340), (585, 262), (570, 253), (530, 303), (475, 400), (466, 300), (452, 210), (437, 300), (433, 400), (400, 343), (345, 258), (324, 253), (321, 345), (353, 440)]
    def side(pts):
        m = Image.new('L', (w * 12, h * 12)); ImageDraw.Draw(m).polygon([(px * 3, py * 3) for px, py in pts], fill=255)
        o = im.resize((w * Z, h * Z), Image.LANCZOS).convert('RGBA'); o.putalpha(m.resize((w * Z, h * Z), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1))); return o
    L = side(rock + base + plant); R = side(rock + base + [(535, 495), (480, 560)]).transpose(Image.FLIP_LEFT_RIGHT)
    W, H = w * Z * 2, h * Z; land = Image.new('RGBA', (W, H)); land.paste(L, (0, 0)); land.paste(R, (w * Z, 0))
    W += 120; H += 20; a = Image.new('RGBA', (W, H)); a.paste(land, (60, -40)); y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    def ring(k, dy): return np.sqrt(((x - W / 2) / (W * .435 * k)) ** 2 + ((y - 500 - dy) / (200 * k)) ** 2)
    halo = (1 - ss(.96, 1.13, ring(1, 8))) * .5; foam = np.exp(-((ring(1, 8) - 1.06) / .014) ** 2) * (.55 + .4 * np.sin(np.arctan2(y - 508, x - W / 2) * 3 + .6) ** 2); deep = (1 - ss(.85, 1.16, ring(1, 46))) * .36
    f = np.clip(foam, 0, 1); A = 1 - (1 - deep) * (1 - halo); col = (np.array([.04, .33, .58], np.float32) * (deep * (1 - halo))[..., None] + np.array([.55, .95, .96], np.float32) * halo[..., None]) / np.maximum(A, 1e-3)[..., None]
    col = mix(col, np.ones_like(col), f); A = 1 - (1 - A) * (1 - f)
    o = Image.fromarray((np.dstack([np.clip(col, 0, 1), A]) * 255).astype(np.uint8), 'RGBA'); o.alpha_composite(a); o = o.crop((0, 60, W, H)).resize((W * 6 // 10, (H - 60) * 6 // 10), Image.LANCZOS); save(o, 'island_islet', 88); print('island_islet', o.size)

only = sys.argv[4] if len(sys.argv) > 4 else ''
J = {'board': lambda: [board(n) for n in ('island_board', 'island_boardsnow', 'island_boardwide', 'island_boardwidesnow')],
     'shore': lambda: [shore('island_board', 'island_foam'), shore('island_boardwide', 'island_foamwide')],
     'cast': lambda: [cast('island_' + n, 'island_cast_' + n) for n in ('peek', 'music', 'shadow', 'draw', 'hosp', 'town', 'train')],
     'strip': lambda: [strip('welcome_valley'), strip('welcome_valleysnow')], 'islet': islet, 'bridge': bridge, 'peaks': peaks, 'curtain': curtain, 'blooms': blooms,
     'sprite': lambda: [sprite('island_' + n) for n in ('tree', 'treesnow', 'tunnel', 'tunnelsnow', 'bed')]}
for k in J:
    if not only or k in only.split(','): J[k]()
