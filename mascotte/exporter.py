"""Copie les rendus de Dawra dans le web et Android, et fabrique le logo et l'icône : python exporter.py DOSSIER_DES_RENDUS"""
import glob, os, sys
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = sys.argv[1]
for f in glob.glob(SRC + '/*.png'):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA').resize((560, 560), Image.LANCZOS)
    im.save(f'{ROOT}/web/public/dawra/{n}.webp', quality=88, method=6); im.save(f"{ROOT}/android/app/src/main/res/drawable-nodpi/dawra_{n.replace('-', '_')}.webp", quality=88, method=6)
hero = Image.open(SRC + '/sourire.png').convert('RGBA'); w = hero.width; hero = hero.crop((int(.14 * w), int(.05 * w), int(.86 * w), int(.77 * w)))
def icon(size, scale, radius):
    im = Image.new('RGBA', (size, size)); m = Image.new('L', (size * 4, size * 4)); ImageDraw.Draw(m).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius * 4, fill=255); im.paste(Image.new('RGBA', (size, size), '#d4e86b'), (0, 0), m.resize((size, size), Image.LANCZOS))
    h = hero.resize((int(size * scale),) * 2, Image.LANCZOS); im.alpha_composite(h, ((size - h.width) // 2, size - h.height)); a = im.getchannel('A'); im.putalpha(Image.composite(a, Image.new('L', a.size), m.resize((size, size), Image.LANCZOS))); return im
icon(256, .96, 58).save(f'{ROOT}/web/public/logo.png', optimize=True)
fg = Image.new('RGBA', (432, 432)); h = hero.resize((290, 290), Image.LANCZOS); fg.alpha_composite(h, (71, 72)); fg.save(f'{ROOT}/android/app/src/main/res/drawable-nodpi/ic_launcher_dawra.webp', quality=92)
