"""첫 화면에 쓰는 주아체 글자만 묶기. pip install fonttools brotli"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont


folder = Path(__file__).resolve().parents[2] / 'css' / 'fonts'
font = TTFont(folder / 'Jua-Regular.woff2', recalcTimestamp=False)
labels = '유주 놀이터 까꿍 악단 그림자 그림 마을 기차 병원 비눗방울 퍼즐 깜짝 선물 ★♥'
options = subset.Options()
options.name_IDs = ['*']
options.name_languages = ['*']
part = subset.Subsetter(options=options)
part.populate(text=labels, unicodes=range(32, 127))
part.subset(font)
assert all(ord(ch) in font.getBestCmap() for ch in labels)
for record in font['name'].names:
    if record.nameID in (1, 3, 4, 6):
        record.string = record.toUnicode().replace('Jua', 'NoriHome').encode(record.getEncoding())
font.save(folder / 'NoriHome.woff2')
