#!/usr/bin/env python3
"""Собирает docs/SPRAVKA.html и docs/SPRAVKA.pdf из docs/SPRAVKA.md."""
import re, html
from pathlib import Path
import markdown

ROOT = Path(__file__).resolve().parent.parent
MD = (ROOT / "docs" / "SPRAVKA.md").read_text(encoding="utf-8")

body = markdown.markdown(MD, extensions=["tables", "toc", "sane_lists"])

CSS = """
:root { --sage:#4a7c59; --sage-dark:#2f5d43; --sand:#f6f4ec; --ink:#26332c; }
* { box-sizing:border-box; }
body { font-family:'Segoe UI',system-ui,-apple-system,sans-serif; color:var(--ink);
  max-width:860px; margin:0 auto; padding:32px 20px 64px; line-height:1.65; background:#fff; }
h1 { color:var(--sage-dark); font-size:1.9em; border-bottom:3px solid var(--sage); padding-bottom:.3em; }
h2 { color:var(--sage-dark); margin-top:1.8em; border-bottom:1px solid #d8e2da; padding-bottom:.25em; }
h3 { color:var(--sage-dark); margin-top:1.4em; }
a { color:var(--sage); }
code { background:var(--sand); padding:2px 6px; border-radius:5px; font-size:.92em;
  font-family:Consolas,'DejaVu Sans Mono',monospace; }
blockquote { border-left:4px solid var(--sage); background:var(--sand); margin:1em 0;
  padding:.6em 1em; border-radius:0 8px 8px 0; }
table { border-collapse:collapse; width:100%; margin:1em 0; font-size:.95em; }
th,td { border:1px solid #cfdad2; padding:8px 10px; text-align:left; vertical-align:top; }
th { background:#e8f0ea; color:var(--sage-dark); }
tr:nth-child(even) td { background:#fafaf6; }
hr { border:none; border-top:1px solid #d8e2da; margin:2em 0; }
li { margin:.25em 0; }
@media print { body{padding:0;} h2{page-break-after:avoid;} table,blockquote{page-break-inside:avoid;} }
"""

html_doc = f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Авторский надзор 1.0.7 — подробная справка</title>
<style>{CSS}</style>
</head>
<body>
{body}
</body>
</html>
"""
(ROOT / "docs" / "SPRAVKA.html").write_text(html_doc, encoding="utf-8")
print("SPRAVKA.html:", len(html_doc), "bytes")

# ---------- PDF ----------
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
                                HRFlowable, ListFlowable, ListItem, KeepTogether)

F = "/usr/share/fonts/truetype/dejavu/"
pdfmetrics.registerFont(TTFont("DV", F + "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DV-B", F + "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DV-I", F + "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DV-M", F + "DejaVuSansMono.ttf"))
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DV-B", italic="DV-I", boldItalic="DV-B")

SAGE = HexColor("#2f5d43"); SAGE2 = HexColor("#4a7c59"); INK = HexColor("#26332c")
SAND = HexColor("#f6f4ec"); LINE = HexColor("#d8e2da")

st = {
 "h1": ParagraphStyle("h1", fontName="DV-B", fontSize=19, leading=24, textColor=SAGE, spaceAfter=10),
 "h2": ParagraphStyle("h2", fontName="DV-B", fontSize=14.5, leading=19, textColor=SAGE, spaceBefore=16, spaceAfter=6),
 "h3": ParagraphStyle("h3", fontName="DV-B", fontSize=11.5, leading=15, textColor=SAGE, spaceBefore=10, spaceAfter=4),
 "p": ParagraphStyle("p", fontName="DV", fontSize=9.5, leading=14, textColor=INK, spaceAfter=6),
 "li": ParagraphStyle("li", fontName="DV", fontSize=9.5, leading=14, textColor=INK, spaceAfter=3),
 "quote": ParagraphStyle("quote", fontName="DV", fontSize=9, leading=13, textColor=HexColor("#3c5245"),
                          leftIndent=8, spaceAfter=6),
 "cell": ParagraphStyle("cell", fontName="DV", fontSize=8.5, leading=12, textColor=INK),
 "cellh": ParagraphStyle("cellh", fontName="DV-B", fontSize=8.5, leading=12, textColor=SAGE),
}

def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<i>\1</i>", s)
    s = re.sub(r"`([^`]+)`", r'<font face="DV-M" size="8.5">\1</font>', s)
    def _link(m):
        text, href = m.group(1), m.group(2)
        if href.startswith("#"):
            return text  # внутренние якоря в PDF не нужны
        return f'<link href="{href}" color="#4a7c59">{text}</link>'
    s = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link, s)
    return s

story = []
lines = MD.splitlines()
i = 0
while i < len(lines):
    ln = lines[i].rstrip()
    if not ln.strip():
        i += 1; continue
    if ln.startswith("# "):
        story.append(Paragraph(inline(ln[2:]), st["h1"]))
        story.append(HRFlowable(width="100%", thickness=2, color=SAGE2, spaceAfter=10))
    elif ln.startswith("## "):
        story.append(Paragraph(inline(ln[3:]), st["h2"]))
    elif ln.startswith("### "):
        story.append(Paragraph(inline(ln[4:]), st["h3"]))
    elif ln.strip() == "---":
        story.append(Spacer(1, 4)); story.append(HRFlowable(width="100%", thickness=.6, color=LINE, spaceAfter=8))
    elif ln.startswith("> "):
        story.append(Table([[Paragraph(inline(ln[2:]), st["quote"])]], colWidths=[165*mm],
            style=TableStyle([("BACKGROUND",(0,0),(-1,-1),SAND),("LINEBEFORE",(0,0),(0,-1),3,SAGE2),
                              ("LEFTPADDING",(0,0),(-1,-1),10),("RIGHTPADDING",(0,0),(-1,-1),8),
                              ("TOPPADDING",(0,0),(-1,-1),6),("BOTTOMPADDING",(0,0),(-1,-1),6)]),
            spaceAfter=6))
    elif ln.startswith("|"):
        rows = []
        while i < len(lines) and lines[i].strip().startswith("|"):
            cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            if not all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
                rows.append(cells)
            i += 1
        i -= 1
        ncol = max(len(r) for r in rows)
        data = [[Paragraph(inline(c), st["cellh"] if ri == 0 else st["cell"]) for c in r + [""]*(ncol-len(r))]
                for ri, r in enumerate(rows)]
        w = 165*mm
        tbl = Table(data, colWidths=[w/ncol]*ncol, repeatRows=1)
        tbl.setStyle(TableStyle([
            ("BACKGROUND",(0,0),(-1,0),HexColor("#e8f0ea")),
            ("GRID",(0,0),(-1,-1),.5,LINE),
            ("VALIGN",(0,0),(-1,-1),"TOP"),
            ("LEFTPADDING",(0,0),(-1,-1),6),("RIGHTPADDING",(0,0),(-1,-1),6),
            ("TOPPADDING",(0,0),(-1,-1),4),("BOTTOMPADDING",(0,0),(-1,-1),4),
            ("ROWBACKGROUNDS",(0,1),(-1,-1),[HexColor("#ffffff"),HexColor("#fafaf6")]),
        ]))
        story.append(Spacer(1,4)); story.append(tbl); story.append(Spacer(1,8))
    elif re.match(r"^\d+\.\s", ln):
        items = []
        while i < len(lines) and re.match(r"^\d+\.\s", lines[i].strip()):
            items.append(ListItem(Paragraph(inline(re.sub(r"^\d+\.\s","",lines[i].strip())), st["li"]), leftIndent=14))
            i += 1
        i -= 1
        story.append(ListFlowable(items, bulletType="1", bulletFontName="DV", bulletFontSize=9.5, spaceAfter=6))
    elif ln.startswith("- "):
        items = []
        while i < len(lines) and lines[i].strip().startswith("- "):
            items.append(ListItem(Paragraph(inline(lines[i].strip()[2:]), st["li"]), leftIndent=14))
            i += 1
        i -= 1
        story.append(ListFlowable(items, bulletType="bullet", bulletFontName="DV", bulletFontSize=9.5,
                                  start="•", spaceAfter=6))
    else:
        # абзац: склеиваем переносы
        para = [ln]
        while i+1 < len(lines) and lines[i+1].strip() and not re.match(r"^(#|\||>|---|- |\d+\.\s)", lines[i+1].strip()):
            i += 1; para.append(lines[i].strip())
        story.append(Paragraph(inline(" ".join(para)), st["p"]))
    i += 1

def footer(canv, doc):
    canv.saveState()
    canv.setFont("DV", 7.5); canv.setFillColor(HexColor("#8a9a8f"))
    canv.drawString(20*mm, 12*mm, "Авторский надзор 1.0.7 — подробная справка")
    canv.drawRightString(190*mm, 12*mm, f"стр. {doc.page}")
    canv.setStrokeColor(LINE); canv.setLineWidth(.5)
    canv.line(20*mm, 15*mm, 190*mm, 15*mm)
    canv.restoreState()

doc = SimpleDocTemplate(str(ROOT/"docs"/"SPRAVKA.pdf"), pagesize=A4,
                        leftMargin=20*mm, rightMargin=20*mm, topMargin=18*mm, bottomMargin=20*mm,
                        title="Авторский надзор 1.0.7 — подробная справка", author="Авторский надзор")
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print("SPRAVKA.pdf:", (ROOT/"docs"/"SPRAVKA.pdf").stat().st_size, "bytes")
