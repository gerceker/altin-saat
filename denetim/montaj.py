"""Görselleri iki sütunlu tek sayfada toplar: python montaj.py <cikti.jpg> <gorsel>..."""
import sys, os
from PIL import Image, ImageDraw

W, H = 800, 450
out, names = sys.argv[1], sys.argv[2:]
sheet = Image.new('RGB', (W * 2, H * ((len(names) + 1) // 2)), 'black')
for i, n in enumerate(names):
    im = Image.open(n).resize((W, H))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 260, 22], fill='black')
    d.text((6, 5), os.path.splitext(os.path.basename(n))[0], fill='yellow')
    sheet.paste(im, ((i % 2) * W, (i // 2) * H))
sheet.save(out, quality=88)
