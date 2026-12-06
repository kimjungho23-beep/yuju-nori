# 밥 주기의 큰 그림(chars/<이름>.webp)과 코덱스가 만든 '눈만 감은' 같은 그림(지금 폴더의 eye_<이름>/out.png)에서 감은 눈 조각 만들기 → chars/fx_<이름>.webp
# 쓰기: python tools/art/fx_eye.py <저장소 폴더> shark_open rabbit_open …   확인 그림은 지금 폴더의 eyefx_<이름>.jpg
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
root = sys.argv[1]
for n in sys.argv[2:]:
    A = Image.open(f'{root}/chars/{n}.webp').convert('RGBA'); w, h = A.size
    Z = Image.open(f'eye_{n}/out.png').convert('RGB').resize((w, h), Image.LANCZOS)
    a = np.asarray(A).astype(int); z = np.asarray(Z).astype(int)
    d = np.abs(a[..., :3] - z).max(axis=2); m = (d > 40) & (a[..., 3] > 230)
    m = ndi.binary_dilation(ndi.binary_opening(m, iterations=3), iterations=4)
    lab, k = ndi.label(m); sizes = sorted([(int((lab == i).sum()), i) for i in range(1, k + 1)], reverse=True)
    print(n, 'sizes', sizes[:5])
    eye = np.zeros(m.shape, bool)
    for s, i in sizes[:2]:
        if s > 800: eye |= lab == i
    eye = ndi.binary_dilation(eye, iterations=5)
    al = np.asarray(Image.fromarray((eye * 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(3))).astype(float) / 255 * a[..., 3]
    p = np.dstack([z, al]).astype(np.uint8); P = Image.fromarray(p, 'RGBA')
    sp = Image.new('RGBA', (w * 2, h), (0, 0, 0, 0)); sp.paste(P, (0, 0)); sp.save(f'{root}/chars/fx_{n}.webp', 'WEBP', quality=86, method=6)
    c = Image.new('RGBA', A.size, (255, 255, 255, 255)); c.alpha_composite(A); c2 = c.copy(); c2.alpha_composite(P)
    T = Image.new('RGB', (800, 400), 'white'); T.paste(c.convert('RGB').resize((400, 400)), (0, 0)); T.paste(c2.convert('RGB').resize((400, 400)), (400, 0)); T.save(f'eyefx_{n}.jpg', quality=88)
