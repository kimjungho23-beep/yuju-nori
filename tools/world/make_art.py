# 만든 그림 원본(raw 폴더)을 게임에 쓰는 그림(world/art)으로 다듬기: python tools/world/make_art.py raw폴더 [이름,이름...]
import sys, os, subprocess, json
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..')); OUT = os.path.join(ROOT, 'world', 'art'); sys.path.insert(0, HERE)
RAW = sys.argv[1] if len(sys.argv) > 1 else '.'

def warp_rows(im, src, dst):
    """세로로만 구간마다 다르게 늘이고 줄이기. src: 원본 줄, dst: 바뀐 줄(같은 개수)"""
    a = np.asarray(im).astype(np.float32); H = int(round(dst[-1])); y = np.interp(np.arange(H) + .5, dst, src) - .5; y0 = np.clip(np.floor(y).astype(int), 0, a.shape[0] - 1); y1 = np.clip(y0 + 1, 0, a.shape[0] - 1); t = (y - np.floor(y))[:, None, None]; return Image.fromarray(np.clip(a[y0] * (1 - t) + a[y1] * t, 0, 255).astype(np.uint8), im.mode)

def bg(raw, name, floor, sat=1.0, bright=1.0, soft=0, tone=None):
    """방 배경: 벽과 바닥이 만나는 줄(floor: 원본에서의 비율)을 800 가운데 622로 맞춰요"""
    im = Image.open(os.path.join(RAW, raw + '.png')).convert('RGB'); W, H = im.size; k = 1000 / 800; im = im.resize((int(1600 * k), int(H * 1600 * k / W)), Image.LANCZOS); h = im.height; im = warp_rows(im, [0, h * floor, h], [0, 622 * k, 800 * k])
    if soft: im = im.filter(ImageFilter.GaussianBlur(soft))
    im = ImageEnhance.Color(im).enhance(sat); im = ImageEnhance.Brightness(im).enhance(bright)
    if tone: a = np.asarray(im).astype(np.float32); t = np.array(tone[:3], np.float32); a = a * (1 - tone[3]) + t * tone[3]; im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=84, method=6); return f'{name} {im.size} {os.path.getsize(p) // 1024}KB'

def put(a, name, q=90):
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA'); p = os.path.join(OUT, name + '.webp'); im.save(p, 'WEBP', quality=q, method=6, alpha_quality=95); return f'{name} {im.size} {os.path.getsize(p) // 1024}KB'

def tub():
    """욕조: 뒷면(안쪽 벽까지)과 앞면(테두리와 비치는 유리)으로 나눠요"""
    import cut; from scipy import ndimage as nd
    c, al = cut.matte(np.asarray(Image.open(os.path.join(RAW, 'tub2.png')).convert('RGB'))); a = np.concatenate([c, al[..., None] * 255], -1).clip(0, 255).astype(np.uint8); a = a[226:827, 52:1483]; H, W = a.shape[:2]
    X, Y = np.meshgrid(np.arange(W) + 52, np.arange(H) + 226); lip = np.interp(X, [165, 200, 300, 600, 930, 1230, 1330, 1368], [281, 291, 299, 303, 303, 298, 291, 280]); inside = (X > 163) & (X < 1370)
    f = a.astype(np.float32); r, g, b, A = f[..., 0], f[..., 1], f[..., 2], f[..., 3]; blue = (b > r + 55) & (Y > 405) & (A > 60); blue = nd.binary_opening(blue, iterations=2); dist = nd.distance_transform_edt(np.pad(blue, 1))[1:-1, 1:-1]
    # 앞면
    F = f.copy(); up = nd.gaussian_filter((inside & (Y < lip)).astype(np.float32), 1.0); F[..., 3] *= 1 - up; shine = np.clip((r - 130) / 90, 0, 1) * blue; edge = np.exp(-dist / 15.0); low = np.clip((Y - 655) / 85, 0, 1) ** 1.6; ga = np.clip(.10 + .55 * edge + .55 * shine + .34 * low, 0, .96); bs = nd.gaussian_filter(blue.astype(np.float32), 1.2); F[..., 3] = F[..., 3] * (1 - bs) + F[..., 3] * ga * bs
    # 뒷면: 안쪽 벽은 밝은 하늘빛
    B = f.copy(); t = np.clip((Y - 420) / 320, 0, 1)[..., None]; inn = np.array([226, 242, 251], np.float32) * (1 - t) + np.array([176, 212, 238], np.float32) * t; inn = inn * (1 - .22 * np.exp(-dist / 30.0))[..., None]; rim = np.clip(1 - (Y - 430) / 40, 0, 1)[..., None] * .10; inn = inn * (1 - rim); B[..., :3] = B[..., :3] * (1 - bs[..., None]) + inn * bs[..., None]; mid = inside & (Y > lip) & (Y < 432); ms = nd.gaussian_filter(mid.astype(np.float32), 1.5)[..., None]; B[..., :3] = B[..., :3] * (1 - ms) + np.array([214, 232, 244], np.float32) * ms
    k = 1430 / 720.0; src = [0, 77, 211, 429, 600]; dst = [0, 27 * k, 55 * k, 185 * k, 271 * k]; o = []
    for q, n in ((B, 'tub_b'), (F, 'tub_f')):
        pm = q.copy(); pm[..., :3] *= pm[..., 3:4] / 255; im = Image.fromarray(pm.clip(0, 255).astype(np.uint8), 'RGBA'); im = warp_rows(im, src, dst); z = np.asarray(im).astype(np.float32); z[..., :3] = np.where(z[..., 3:4] > 0, z[..., :3] * 255 / np.maximum(z[..., 3:4], 1), 0); o.append(put(z, n))
    return ' / '.join(o)

def yard(raw, name):
    """마당 배경: 하늘(마젠타)을 비워서 뒤에 진짜 하늘이 보이게. 1600x800 세상에 맞춤"""
    import cut; c, al = cut.matte(np.asarray(Image.open(os.path.join(RAW, raw + '.png')).convert('RGB'))); a = np.concatenate([c, al[..., None] * 255], -1).clip(0, 255).astype(np.float32); a[..., :3] *= a[..., 3:4] / 255; im = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA').resize((2000, 1000), Image.LANCZOS); z = np.asarray(im).astype(np.float32); z[..., :3] = np.where(z[..., 3:4] > 0, z[..., :3] * 255 / np.maximum(z[..., 3:4], 1), 0); return put(z, name, 86)

def mirror_frame():
    """거울 틀: 유리 자리를 비워서 뒤에 비친 친구가 보이게"""
    from scipy import ndimage as nd
    a = np.asarray(Image.open(os.path.join(OUT, 'mirror.webp')).convert('RGBA')).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]; glass = (b > g + 4) & (b > r + 8) & (a[..., 3] > 200) | (np.minimum(np.minimum(r, g), b) > 205) & (np.abs(g - b) < 22); lab, n = nd.label(glass); H, W = r.shape; m = nd.binary_fill_holes(lab == lab[H // 2 + 20, W // 2]); m = nd.binary_closing(m, iterations=6); m = nd.binary_fill_holes(m); s = nd.gaussian_filter(nd.binary_erosion(m, iterations=1).astype(np.float32), .8); a[..., 3] *= 1 - s; ys, xs = np.where(m); return put(a, 'mirror_f') + f' 유리 {xs.min() / W:.3f} {ys.min() / H:.3f} {xs.max() / W:.3f} {ys.max() / H:.3f}'

def grid6(raw, names, px=420, cols=3, rows=2):
    """칸마다 하나씩(눈 두 개처럼 떨어진 조각도 한 칸이면 한 그림)"""
    import cut; c, al = cut.matte(np.asarray(Image.open(os.path.join(RAW, raw + '.png')).convert('RGB'))); a = np.concatenate([c, al[..., None] * 255], -1).clip(0, 255).astype(np.float32); H, W = a.shape[:2]; o = []
    from scipy import ndimage as nd
    lab, cnt = nd.label(nd.binary_dilation(a[..., 3] > 24, iterations=2)); com = nd.center_of_mass(lab > 0, lab, range(1, cnt + 1)); size = nd.sum(lab > 0, lab, range(1, cnt + 1)); cell = {k + 1: (min(cols - 1, int(c[1] * cols / W)) + cols * min(rows - 1, int(c[0] * rows / H)) if size[k] > 260 else -1) for k, c in enumerate(com)}; own = np.array([-1] + [cell[k] for k in range(1, cnt + 1)])[lab]
    for i, n in enumerate(names.split(',')):
        q = a.copy(); q[..., 3] *= own == i
        if n == 'fo_honey': g = np.clip((q[..., 1] - np.maximum(q[..., 0], q[..., 2]) - 12) / 60, 0, 1)[..., None]; mean = q[..., :3].mean(-1, keepdims=True) * .35 + 160; q[..., :3] = q[..., :3] * (1 - g) + mean * g; q[..., 3] *= 1 - .55 * g[..., 0]
        m = q[..., 3] > 24; ys, xs = np.where(m); q = q[max(0, ys.min() - 3):ys.max() + 4, max(0, xs.min() - 3):xs.max() + 4]; q[..., :3] *= q[..., 3:4] / 255; im = Image.fromarray(q.clip(0, 255).astype(np.uint8), 'RGBA'); k = min(1, px / max(im.size)); im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS); z = np.asarray(im).astype(np.float32); z[..., :3] = np.where(z[..., 3:4] > 0, z[..., :3] * 255 / np.maximum(z[..., 3:4], 1), 0); o.append(put(z, n))
    return ' / '.join(o)

def sheet(raw, names, px=640, keep=None): 
    r = subprocess.run([sys.executable, os.path.join(HERE, 'cut.py'), os.path.join(RAW, raw + '.png'), names, str(px)] + (['--keep', str(keep)] if keep else []), capture_output=True, text=True, encoding='utf-8', env={**os.environ, 'PYTHONIOENCODING': 'utf-8'}); return (r.stdout + r.stderr[-400:]).strip()

JOBS = {
    'bg_bath': lambda: bg('bg_bath', 'bg_bath', .8, .60, 1.03, 1.1, (238, 250, 248, .42)),
    'bg_kitchen2': lambda: bg('bg_kitchen2', 'bg_kitchen', .784, .8, 1.03, .8, (255, 248, 226, .22)),
    'bg_bed': lambda: bg('bg_bed', 'bg_bed', .8, .95, 1.0, .6),
    'bg_clinic': lambda: bg('bg_clinic', 'bg_clinic', .8, .95, 1.0, .6),
    'tub2': tub,
    'bathset': lambda: sheet('bathset', 'faucet,showerh,shampoo,dryer,soap,bubbot', 460),
    'toilet': lambda: sheet('toilet', 'toilet', 640),
    'fridge_closed': lambda: sheet('fridge_closed', 'fridge', 1000), 'fridge_open': lambda: sheet('fridge_open', 'fridge_in', 1000), 'stove': lambda: sheet('stove', 'stove', 760), 'table_long': lambda: sheet('table_long', 'table', 1300),
    'kitset': lambda: sheet('kitset', 'blender,jar,glass,stool,pan,trash', 460), 'foodA': lambda: sheet('foodA', 'fo_melon,fo_corn,fo_goguma,fo_cola,fo_gum,fo_jelly,fo_tteok,fo_milk', 380), 'foodB': lambda: sheet('foodB', 'fo_garlic,fo_star,fo_fish,fo_meat,fo_cookie,fo_rice,fo_cheese,fo_popcorn', 380),
    'bed_side': lambda: sheet('bed_side', 'bed', 1300), 'blanket': lambda: sheet('blanket', 'blanket', 1000), 'wardrobe_closed': lambda: sheet('wardrobe_closed', 'wardrobe', 1000), 'wardrobe_open': lambda: sheet('wardrobe_open', 'wardrobe_in', 1000), 'toybox2': lambda: sheet('toybox2', 'toybox,toybox_open', 640),
    'bedset': lambda: sheet('bedset', 'lamp,musicbox,clock,teddy,moonpil,rug', 560), 'blocks': lambda: sheet('blocks', 'bl_red,bl_yellow,bl_blue,bl_green,bl_roof,bl_long,bl_arch,bl_half', 340), 'xray': lambda: sheet('xray', 'xray', 1000), 'scale': lambda: sheet('scale', 'scale', 900),
    'bandshell': lambda: sheet('bandshell', 'bandshell', 1700), 'bandset': lambda: sheet('bandset', 'drum,piano,maracas,cymbal,mic,trumpet', 480), 'trampoline': lambda: sheet('trampoline', 'trampoline', 900), 'seesaw': lambda: sheet('seesaw', 'seesaw_p,seesaw_b', 1000), 'slide': lambda: sheet('slide', 'slide', 1100), 'swing': lambda: sheet('swing', 'swing', 900),
    'yardset': lambda: sheet('yardset', 'easel,wcan,ball,pot,fence,mailbox', 520), 'skyset': lambda: sheet('skyset', 'sky_sun,sky_moon,cloud_face,cloud_wide,cloud_rain,cloud_small', 480), 'sunflower': lambda: sheet('sunflower', 'sf1,sf2,sf3,sf4,sf5', 700, .0008), 'house': lambda: sheet('house', 'house', 1100), 'window': lambda: sheet('window', 'window', 640), 'curtains': lambda: sheet('curtains', 'curtains', 760),
    'boat': lambda: sheet('boat', 'boat', 1000), 'palm': lambda: sheet('palm', 'palm', 900), 'seaset': lambda: sheet('seaset', 'swimring,parasol,sandcastle,coconut,shovel,jellyfish', 480), 'bubble_think': lambda: sheet('bubble_think', 'bubble_think', 420),
    'bg_yard_w': lambda: yard('bg_yard_w', 'yard_w'), 'bg_yard_g': lambda: yard('bg_yard_g', 'yard_g'),
    'sinkset': lambda: grid6('sinkset', 'sink,mirror,tbrush,tpaste,cup,towelbar', 520) + ' / ' + mirror_frame(), 'mouthset': lambda: grid6('mouthset', 'mo_teeth,mo_shark,mo_tongue,mo_o,mo_lick,mo_kiss', 380), 'foodC': lambda: grid6('foodC', 'fo_cotton,fo_pepper,fo_lolly,fo_cake,fo_honey,fo_cone', 420),
    'snowset': lambda: grid6('snowset', 'sn_ball,sn_hat,sn_nose,sn_scarf,sn_arm,sn_sled', 460), 'parcelset': lambda: grid6('parcelset', 'parcel,box_open,bandaid,magnifier,flashlight,dirt', 520), 'faceset': lambda: grid6('faceset', 'fc_eyes,fc_happy,fc_mouth,fc_smile,fc_cheeks,fc_sleepy', 360),
    'birdset': lambda: grid6('birdset', 'bird_a,bird_b,snail,ladybug,hedgehog,frog', 380), 'potset': lambda: grid6('potset', 'cookpot,lid,spoon,plate,bowl,bottle', 560), 'tree_big': lambda: sheet('tree_big', 'xtree', 1000), 'mudpool': lambda: sheet('mudpool', 'mudpool', 900),
    'bg_under': lambda: bg('bg_under', 'bg_under', .78, 1, 1, .8),
    'pillow': lambda: sheet('pillow', 'pillow', 480), 'bell': lambda: sheet('bell', 'bell', 480), 'peg': lambda: sheet('peg', 'peg', 300), 'icecube': lambda: sheet('icecube', 'icecube', 420),
}
def one(k):
    try: return JOBS[k]()
    except Exception as e: return f'!! {k}: {type(e).__name__} {e}'
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); want = sys.argv[2].split(',') if len(sys.argv) > 2 else [k for k in JOBS if os.path.exists(os.path.join(RAW, k + '.png'))]
    with ProcessPoolExecutor(8) as ex:
        for r in ex.map(one, want): print(r, flush=True)
