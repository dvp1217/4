#!/usr/bin/env python3
"""Русская видеоинструкция с субтитрами: слайды + озвучка (audio/video/clipNN.mp3).
Собирает video/Videoinstrukciya_RU.mp4 и docs/Videoinstrukciya_RU.srt.
Запуск: python3 scripts/make-video.py  (нужны pillow, mutagen, imageio-ffmpeg)."""
import subprocess, textwrap, shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from mutagen.mp3 import MP3
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
FF = imageio_ffmpeg.get_ffmpeg_exe()
W, H = 1280, 720
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONTB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

# Четвёртый элемент (необязательный) — номер озвучки clipNN.mp3; по умолчанию номер слайда.
SLIDES = [
 ("Авторский надзор", ["Журнал по форме СП 246.1325800.2026", "Фото, эскизы, ПД/РД, сметы, письма", "Данные — на устройстве и вашем Яндекс.Диске"],
  "Это «Авторский надзор» — приложение для журнала авторского надзора по форме СП, фото, эскизов и документации объекта. Данные хранятся на вашем устройстве и вашем Яндекс.Диске."),
 ("Вход: Яндекс → Диск → PIN", ["Авторизация в Яндексе (OAuth)", "Выбор своей папки на Яндекс.Диске", "4-значный PIN при каждом запуске", "Сброс PIN — через повторный вход в Яндекс"],
  "При первом входе авторизуйтесь в Яндексе, выберите папку на своём Диске и задайте четырёхзначный PIN. Дальше вход выполняется только по PIN. Сброс PIN — через повторный вход в Яндекс."),
 ("Объекты и города", ["Город вы вводите сами — без шаблонов", "Фильтр и группировка по вашим городам", "Статус и открытые замечания на карточке", "Пример заполненного объекта"],
  "Создайте объект и впишите свой город — шаблонного списка нет. Список группируется по вашим городам. Карточка показывает статус и открытые замечания. Есть пример заполненного объекта."),
 ("Журнал: листы 1–6", ["«Я на объекте» — посещение в один тап", "Нарушения: срок и статус", "Открыто / Просрочено / Устранено", "Выгрузка журнала в Word (.doc)"],
  "В журнале шесть листов по форме СП. Кнопка «Я на объекте» фиксирует посещение. Замечания имеют срок и статус: открыто, просрочено, устранено. Журнал выгружается в Word."),
 ("Фото и эскизы", ["Съёмка с камеры и категории фото", "Эскизы поверх фото: карандаш, линия, текст", "Автоуменьшение фото до 1800 px", "Экспорт фото и эскизов"],
  "Снимайте фото прямо с площадки и выбирайте категорию. Рисуйте эскизы узлов поверх фото: карандаш, линия, прямоугольник, текст. Фото уменьшаются автоматически для экономии места."),
 ("Документация объекта", ["ПД и РД, сметы, письма, техрешения, договор АН", "Карточка файла: шифр, ревизия, дата", "Поиск и сортировка по имени, дате, номеру", "Экспорт и импорт ZIP"],
  "Храните проектную и рабочую документацию, сметы, письма, техрешения и договор АН. У каждого файла — карточка с шифром, ревизией и датой. Работают поиск и экспорт ZIP."),
 ("Письма: входящие и исходящие", ["Подпапки: Все / Входящие / Исходящие / Другие", "Раздел подставляется при загрузке", "Сортировка по имени, дате и номеру", "Поиск по номеру и названию"],
  "Во вкладке «Письма» появились подпапки «Входящие» и «Исходящие». Приложение определяет направление по разделу карточки и пометкам вх или исх в номере. При загрузке из подпапки раздел подставляется автоматически. Письма можно сортировать по имени, дате и номеру.", 11),
 ("ИИ-архив: старые ревизии", ["Подпапки «Актуальные» и «Архив» в ПД/РД и сметах", "Локальный помощник — офлайн, без ключей", "Сравнивает шифр, ревизии, даты, лист изменений", "Перенос — только с вашим подтверждением", "Документ можно вернуть из архива"],
  "В разделах ПД, РД и смет появилась подпапка «Архив». Кнопка «ИИ-архив: проверить ревизии» запускает локального помощника: он сравнивает шифры, ревизии, даты и текст листа изменений и предлагает список старых версий. Перенос выполняется только после вашего подтверждения, и любой документ можно вернуть.", 12),
 ("Синхронизация через Яндекс.Диск", ["Один аккаунт и папка на всех устройствах", "Автообмен при запуске и по интервалу", "Отправка через минуту после правок", "При конфликте побеждает более новая запись"],
  "Подключите один аккаунт и папку на всех устройствах. Синхронизация идёт автоматически при запуске, по интервалу и после правок. При конфликте побеждает более новая запись.", 7),
 ("Настройки и языки", ["Тема, акцент, размер шрифта, подсказки", "Русский встроен; остальные — скачиваемые", "Резервная копия всех данных одним ZIP", "PIN, автоблокировка, очистка кэша"],
  "В настройках — тема, акцент, размер шрифта и подсказки. Русский встроен всегда, остальные языки скачиваются и работают офлайн. Здесь же резервная копия всех данных одним ZIP.", 8),
 ("Автообновление без потери данных", ["Проверка новых версий в репозитории", "Запрос разрешения на обновление", "Windows: установщик EXE", "Android: системный установщик APK", "Все заполненные данные сохраняются"],
  "При появлении новой версии в репозитории приложение спросит разрешение на обновление. Обновление сохраняет все заполненные данные. На Windows запускается установщик, на Android — системный установщик APK.", 9),
 ("Начните работу", ["Создайте объект и заполните журнал", "Включите синхронизацию с Яндекс.Диском", "Справка и видео — в релизе", "Одни данные на площадке и в офисе"],
  "Подробная справка и видео лежат в релизе. Создайте объект, заполните журнал и включите синхронизацию — и работайте на площадке и в офисе с одними данными.", 10),
]

def font(sz, bold=False): return ImageFont.truetype(FONTB if bold else FONT, sz)

def wrap(draw, text, f, maxw):
    lines = []
    for para in text.split("\n"):
        line = ""
        for word in para.split():
            test = (line + " " + word).strip()
            if draw.textlength(test, font=f) <= maxw: line = test
            else:
                if line: lines.append(line)
                line = word
        if line: lines.append(line)
    return lines

def render_slide(i, title, bullets, subtitle):
    img = Image.new("RGB", (W, H), (246, 245, 241))
    d = ImageDraw.Draw(img)
    # верхняя панель
    d.rectangle([0, 0, W, 110], fill=(47, 93, 67))
    icon = Image.open(ROOT / "public/icon-512.png").convert("RGBA").resize((72, 72), Image.LANCZOS)
    img.paste(icon, (28, 19), icon)
    d.text((116, 30), "Авторский надзор · видеоинструкция", font=font(26, True), fill=(255, 255, 255))
    d.text((W - 150, 38), f"{i+1}/{len(SLIDES)}", font=font(22), fill=(200, 220, 205))
    # заголовок
    d.text((48, 140), title, font=font(40, True), fill=(38, 51, 44))
    # пункты
    y = 215
    fb = font(27)
    for b in bullets:
        for ln in wrap(d, "•  " + b, fb, W - 120):
            d.text((60, y), ln, font=fb, fill=(60, 72, 66))
            y += 38
        y += 6
    # субтитры
    fs = font(25)
    lines = wrap(d, subtitle, fs, W - 140)
    bar_h = len(lines) * 34 + 28
    top = H - bar_h
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    od.rectangle([0, top, W, H], fill=(20, 30, 25, 210))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    d = ImageDraw.Draw(img)
    yy = top + 14
    for ln in lines:
        d.text((70, yy), ln, font=fs, fill=(255, 255, 255))
        yy += 34
    return img

def srt_time(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def main():
    aud = ROOT / "audio/video"; aud.mkdir(parents=True, exist_ok=True)
    segdir = aud / "segments"; segdir.mkdir(exist_ok=True)
    outdir = ROOT / "video"; outdir.mkdir(exist_ok=True)
    srt = []
    concat = []
    t0 = 0.0
    for i, slide in enumerate(SLIDES, 1):
        title, bullets, sub = slide[0], slide[1], slide[2]
        clip_no = slide[3] if len(slide) > 3 else i
        mp3 = aud / f"clip{clip_no:02d}.mp3"
        dur = MP3(str(mp3)).info.length + 0.5
        img = render_slide(i - 1, title, bullets, sub)
        png = aud / f"slide{i:02d}.png"
        img.save(png)
        seg = segdir / f"seg{i:02d}.mp4"
        subprocess.run([FF, "-y", "-loop", "1", "-framerate", "30", "-i", str(png), "-i", str(mp3),
                        "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "128k", "-t", f"{dur:.3f}", str(seg)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        concat.append(f"file '{seg.as_posix()}'")
        srt.append(f"{i}\n{srt_time(t0)} --> {srt_time(t0 + dur - 0.5)}\n{sub}\n")
        t0 += dur
        print(f"slide {i}: {dur:.1f}s")
    listfile = segdir / "list.txt"
    listfile.write_text("\n".join(concat), encoding="utf-8")
    out = outdir / "Videoinstrukciya_RU.mp4"
    subprocess.run([FF, "-y", "-f", "concat", "-safe", "0", "-i", str(listfile), "-c", "copy", str(out)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    (ROOT / "docs/Videoinstrukciya_RU.srt").write_text("\n".join(srt), encoding="utf-8")
    print("video:", out, out.stat().st_size, "bytes; total", f"{t0:.1f}s")

if __name__ == "__main__":
    main()
