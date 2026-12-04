#!/usr/bin/env python3
"""Оборачивает русские строки интерфейса в t() для i18n (ключ = русский текст)."""
import json
import re
import sys

CYR = re.compile(r"[А-Яа-яЁё]")

FILES = [
    "src/client/components/ObjectPage.tsx",
    "src/client/components/JournalTab.tsx",
    "src/client/components/DocsTab.tsx",
    "src/client/components/PhotosTab.tsx",
    "src/client/components/SketchesTab.tsx",
    "src/client/components/ExchangeTab.tsx",
    "src/client/components/HelpPage.tsx",
    "src/client/components/AppsPage.tsx",
    "src/client/components/NormsPanel.tsx",
    "src/client/components/ModuleExchange.tsx",
    "src/client/components/ui.tsx",
]

ATTRS = r"(?:label|title|placeholder|text|addLabel|alt|sub|aria-label|dialogTitle|t|d)"

def q(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)

def wrap_attrs(src: str) -> str:
    def rep(m):
        name, val = m.group(1), m.group(2)
        if not CYR.search(val):
            return m.group(0)
        return f'{name}={{t({q(val)})}}'
    return re.sub(r'(\s' + ATTRS + r')="([^"\n]*)"', rep, src)

def wrap_calls(src: str) -> str:
    def rep(m):
        fn, val = m.group(1), m.group(2)
        if not CYR.search(val):
            return m.group(0)
        return f'{fn}(t({q(val)}))'
    src = re.sub(r'\b(toast|window\.confirm)\("([^"\n]*)"\)', rep, src)
    return src

def wrap_jsx_text(src: str) -> str:
    # текст между > и < без фигурных скобок и тегов
    pat = re.compile(r'>([^<>{}]*[А-Яа-яЁё][^<>{}]*)<', re.S)
    def rep(m):
        raw = m.group(1)
        core = raw.strip()
        if not core or not CYR.search(core):
            return m.group(0)
        lead = raw[: len(raw) - len(raw.lstrip())]
        trail = raw[len(raw.rstrip()) :]
        # не трогаем текст внутри уже обёрнутого t(...) — таких быть не должно (там скобки)
        return f'>{lead}{{t({q(core)})}}{trail}<'
    prev = None
    while prev != src:
        prev = src
        src = pat.sub(rep, src)
    return src

def add_import(src: str, path: str) -> str:
    if 'from "../i18n"' in src or "from '../i18n'" in src:
        return src
    depth = "../i18n"
    lines = src.split("\n")
    last_import = 0
    for i, ln in enumerate(lines[:40]):
        if ln.startswith("import "):
            last_import = i
    lines.insert(last_import + 1, f'import {{ t }} from "{depth}";')
    return "\n".join(lines)

def main():
    for f in FILES:
        src = open(f, encoding="utf-8").read()
        src = wrap_attrs(src)
        src = wrap_calls(src)
        src = wrap_jsx_text(src)
        src = add_import(src, f)
        open(f, "w", encoding="utf-8").write(src)
        print("wrapped", f)

if __name__ == "__main__":
    main()
