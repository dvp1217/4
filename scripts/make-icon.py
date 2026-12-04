#!/usr/bin/env python3
"""Иконка «Авторский надзор»: чек-лист надзора + строительная каска + отметка «проверено».
Генерирует public/icon-512.png. Запуск: python3 scripts/make-icon.py"""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
S = 1024

def grad(size, top, bottom):
    img = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        c = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (size, y)], fill=c)
    return img

img = grad(S, (43, 86, 62), (74, 124, 89)).convert("RGBA")
d = ImageDraw.Draw(img)

# чертёжная сетка (едва заметная)
grid = (66, 112, 84)
for x in range(0, S, 72):
    d.line([(x, 0), (x, S)], fill=grid, width=2)
for y in range(0, S, 72):
    d.line([(0, y), (S, y)], fill=grid, width=2)

# силуэты зданий на фоне (тон в тон)
bld = (58, 104, 76)
win = (76, 128, 96)
d.rectangle([110, 560, 280, 920], fill=bld)
d.rectangle([770, 470, 930, 920], fill=bld)
for yy in range(600, 890, 64):
    d.rectangle([140, yy, 250, yy + 26], fill=win)
for yy in range(510, 890, 64):
    d.rectangle([800, yy, 900, yy + 26], fill=win)

# тень планшета
shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
sd.rounded_rectangle([300, 336, 740, 884], radius=48, fill=(0, 0, 0, 110))
img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
d = ImageDraw.Draw(img)

# планшет / чек-лист
d.rounded_rectangle([292, 320, 732, 872], radius=48, fill=(250, 250, 246))
d.rounded_rectangle([292, 320, 732, 872], radius=48, outline=(208, 218, 210), width=6)
d.rounded_rectangle([432, 276, 592, 360], radius=28, fill=(56, 72, 64))
d.rounded_rectangle([462, 296, 562, 336], radius=16, fill=(250, 250, 246))

for cy in (505, 615, 725):
    d.ellipse([340, cy - 34, 408, cy + 34], fill=(74, 124, 89))
    d.line([(356, cy), (372, cy + 18), (394, cy - 20)], fill=(255, 255, 255), width=12, joint="curve")
    d.rounded_rectangle([436, cy - 14, 676, cy + 14], radius=14, fill=(196, 206, 198))

# каска
hat = Image.new("RGBA", (S, S), (0, 0, 0, 0))
hd = ImageDraw.Draw(hat)
hd.ellipse([330, 316, 694, 392], fill=(0, 0, 0, 80))
img.alpha_composite(hat.filter(ImageFilter.GaussianBlur(10)))
d = ImageDraw.Draw(img)
d.pieslice([344, 180, 680, 516], start=180, end=360, fill=(244, 180, 42))
d.rectangle([344, 348, 680, 380], fill=(244, 180, 42))
d.rounded_rectangle([308, 360, 716, 416], radius=28, fill=(228, 158, 28))
d.rounded_rectangle([492, 196, 532, 372], radius=20, fill=(255, 205, 80))
d.arc([380, 220, 620, 420], start=200, end=280, fill=(255, 226, 140), width=14)

# бейдж «проверено»
d.ellipse([656, 696, 824, 864], fill=(255, 255, 255))
d.ellipse([674, 714, 806, 846], fill=(74, 124, 89))
d.line([(706, 780), (738, 812), (780, 746)], fill=(255, 255, 255), width=20, joint="curve")

# скруглённый квадрат
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=224, fill=255)
img.putalpha(mask)
img.resize((512, 512), Image.LANCZOS).save(ROOT / "public" / "icon-512.png")
print("icon written 512x512")
