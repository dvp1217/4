#!/usr/bin/env python3
"""Заменяет иконки Android-проекта Capacitor на иконку приложения (public/icon-512.png).
Каждый найденный ic_launcher*.png перерисовывается в своём размере; для adaptive foreground
иконка уменьшается до безопасной зоны. Запуск: python3 native/android-icons.py"""
import os
import sys
from PIL import Image

SRC = "public/icon-512.png"
RES = "android/app/src/main/res"

def main():
    if not os.path.isdir(RES):
        print("no res dir", RES)
        sys.exit(1)
    icon = Image.open(SRC).convert("RGBA")
    n = 0
    for root, _dirs, files in os.walk(RES):
        for f in files:
            if not (f.startswith("ic_launcher") and f.endswith(".png")):
                continue
            p = os.path.join(root, f)
            w, h = Image.open(p).size
            if "foreground" in f:
                # adaptive icon: контент в центральных ~66%
                inner = int(min(w, h) * 0.66)
                canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                sm = icon.resize((inner, inner), Image.LANCZOS)
                canvas.paste(sm, ((w - inner) // 2, (h - inner) // 2), sm)
                canvas.save(p)
            else:
                icon.resize((w, h), Image.LANCZOS).save(p)
            n += 1
    print(f"icons replaced: {n}")

if __name__ == "__main__":
    main()
