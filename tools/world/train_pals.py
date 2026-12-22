# 기차에 함께 탈 친구 그림 만들기: python tools/world/train_pals.py  (저장소 뿌리에서)
# 마을 친구 그림판(world/fr/<이름>.webp)의 앉은 모습을 잘라 train/img/p_<이름>.webp(640x640, 아래에 맞춤)로 저장해요.
# 처음부터 기차에 있던 여섯(rabbit puppy tiger giraffe raccoon penguin)은 그대로 써요
import json, os
from PIL import Image
FR = json.load(open('world/fr.json', encoding='utf8'))   # ar = 너비/높이. 그림판에는 모두 정사각형으로 늘여 담겨 있어서 되돌려요
OLD = {'rabbit', 'puppy', 'tiger', 'giraffe', 'raccoon', 'penguin'}
for f in sorted(os.listdir('world/fr')):
    n = os.path.splitext(f)[0]
    if n in OLD: continue
    im = Image.open('world/fr/' + f).convert('RGBA'); im = im.crop((0, 0, im.width // 2, im.width // 2)); box = im.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox(); im = im.crop(box)
    ar = FR[n]['ar']; h = min(604, 616 / ar); im = im.resize((round(h * ar), round(h)), Image.LANCZOS)
    o = Image.new('RGBA', (640, 640), (0, 0, 0, 0)); o.paste(im, ((640 - im.width) // 2, 628 - im.height), im); o.save(f'train/img/p_{n}.webp', quality=82, method=6); print(n, box, im.size, os.path.getsize(f'train/img/p_{n}.webp') // 1024, 'K')
