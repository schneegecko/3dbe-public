# -*- coding: utf-8 -*-
# Kontaktbogen: py -3.13 sheet.py <stills-ordner> <ausgabe.png> [spalten] [t1 t2 ...]
import sys, os, glob
from PIL import Image, ImageDraw

src, out = sys.argv[1], sys.argv[2]
cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4
want = set(sys.argv[4:])
files = sorted(glob.glob(os.path.join(src, "t*.png")))
if want:
    files = [f for f in files if os.path.basename(f)[1:-4].lstrip("0").rstrip("0").rstrip(".") in want or os.path.basename(f)[1:-4] in want]
W, H = 480, 270
rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (cols * W, rows * H), "white")
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB").resize((W, H))
    x, y = (i % cols) * W, (i // cols) * H
    sheet.paste(im, (x, y))
    d.rectangle([x, y, x + 74, y + 16], fill="black")
    d.text((x + 4, y + 2), os.path.basename(f)[1:-4] + " s", fill="yellow")
sheet.save(out)
print(len(files), "Bilder ->", out)
