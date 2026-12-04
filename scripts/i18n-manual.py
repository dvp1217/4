#!/usr/bin/env python3
"""Точечные замены для i18n: шаблоны, тернарники, данные-в-отображении."""
import re, sys

def sub(path, pairs):
    src = open(path, encoding="utf-8").read()
    for old, new in pairs:
        n = src.count(old)
        if n == 0 and new in src:
            continue
        if n != 1:
            print(f"!! {path}: '{old[:60]}' found {n} times", file=sys.stderr)
            sys.exit(1)
        src = src.replace(old, new)
    open(path, "w", encoding="utf-8").write(src)
    print("ok", path)

# ---------- hint-атрибуты ----------
CYR = re.compile(r"[А-Яа-яЁё]")
import json
def wrap_hints(path):
    src = open(path, encoding="utf-8").read()
    def rep(m):
        val = m.group(1)
        if not CYR.search(val):
            return m.group(0)
        return 'hint={t(' + json.dumps(val, ensure_ascii=False) + ')}'
    src = re.sub(r'hint="([^"\n]*)"', rep, src)
    open(path, "w", encoding="utf-8").write(src)
    print("hints", path)

for f in ["src/client/components/JournalTab.tsx", "src/client/components/NormsPanel.tsx",
          "src/client/components/ExchangeTab.tsx", "src/client/components/AppsPage.tsx",
          "src/client/components/HelpPage.tsx", "src/client/components/DocsTab.tsx",
          "src/client/components/ModuleExchange.tsx", "src/client/components/ui.tsx",
          "src/client/components/SketchesTab.tsx", "src/client/components/PhotosTab.tsx",
          "src/client/components/ObjectPage.tsx"]:
    wrap_hints(f)


# ---------- DocsTab ----------
sub("src/client/components/DocsTab.tsx", [
    ('toast(`Загружено файлов: ${files.length}. Реквизиты можно заполнить по кнопке ✎`);',
     'toast(t("Загружено файлов: {n}. Реквизиты можно заполнить по кнопке ✎", { n: files.length }));'),
    ('run("Импорт", async () => {', 'run(t("Импорт"), async () => {'),
    ('toast(n ? `Импортировано файлов: ${n}` : "Новых файлов нет — всё уже есть в приложении");',
     'toast(n ? t("Импортировано файлов: {n}", { n }) : t("Новых файлов нет — всё уже есть в приложении"));'),
    ('run("Чтение папки на Диске", async () => {', 'run(t("Чтение папки на Диске"), async () => {'),
    ('{busy ? "Загрузка…" : "Загрузить файлы"}', '{busy ? t("Загрузка…") : t("Загрузить файлы")}'),
    ('{status ? `⏳ ${status}…` : `Файлов в разделе: ${all.length}`}',
     '{status ? `⏳ ${status}…` : t("Файлов в разделе: {n}", { n: all.length })}'),
    ('<Modal title={`Архивы «${group.l}» на Яндекс.Диске`}',
     '<Modal title={t("Архивы «{g}» на Яндекс.Диске", { g: t(group.l) })}'),
    ('run("Скачивание с Диска", async () => {', 'run(t("Скачивание с Диска"), async () => {'),
    ('run("Сборка архива", async () =>', 'run(t("Сборка архива"), async () =>'),
    ('run("Отправка на Яндекс.Диск", async () => { await uploadToDisk(zipName, await exportDocsZip(obj.id, kinds, setStatus)); toast(t("Архив загружен на Яндекс.Диск (папка «Экспорт»)")); })',
     'run(t("Отправка на Яндекс.Диск"), async () => { await uploadToDisk(zipName, await exportDocsZip(obj.id, kinds, setStatus)); toast(t("Архив загружен на Яндекс.Диск (папка «Экспорт»)")); })'),
    ('{DOC_KINDS[k].label}', '{t(DOC_KINDS[k].label)}'),
    ('{cfg.sections.map((s) => <option key={s}>{s}</option>)}', '{cfg.sections.map((s) => <option key={s} value={s}>{t(s)}</option>)}'),
    ('<Tip title={tip.tipTitle}>{kinds.length > 1 ? tip.tip : cfg.tip}</Tip>',
     '<Tip title={t(tip.tipTitle)}>{t(kinds.length > 1 ? tip.tip : cfg.tip)}</Tip>'),
    ('<Empty icon={<FileText size={34} />} title={`В разделе ${cfg.emptyIn} пока пусто`}',
     '<Empty icon={<FileText size={34} />} title={t("В разделе {x} пока пусто", { x: t(cfg.emptyIn) })}'),
    ('{kinds.map((k) => <option key={k} value={k}>{DOC_KINDS[k].label}</option>)}',
     '{kinds.map((k) => <option key={k} value={k}>{t(DOC_KINDS[k].label)}</option>)}'),
    ('<TextField label={cfg.codeLabel} value={x.code} onChange={(v) => p({ code: v })} placeholder={cfg.codePh} />',
     '<TextField label={t(cfg.codeLabel)} value={x.code} onChange={(v) => p({ code: v })} placeholder={t(cfg.codePh)} />'),
    ('<TextField label={cfg.revLabel} value={x.rev} onChange={(v) => p({ rev: v })} placeholder={cfg.revPh} />',
     '<TextField label={t(cfg.revLabel)} value={x.rev} onChange={(v) => p({ rev: v })} placeholder={t(cfg.revPh)} />'),
    ('<TextField label={cfg.nameLabel} value={x.name} onChange={(v) => p({ name: v })} className="sm:col-span-2" placeholder={cfg.namePh} />',
     '<TextField label={t(cfg.nameLabel)} value={x.name} onChange={(v) => p({ name: v })} className="sm:col-span-2" placeholder={t(cfg.namePh)} />'),
    ('<TextField label={cfg.dateLabel} type="date" value={x.date} onChange={(v) => p({ date: v })} />',
     '<TextField label={t(cfg.dateLabel)} type="date" value={x.date} onChange={(v) => p({ date: v })} />'),
])

# ---------- ExchangeTab ----------
sub("src/client/components/ExchangeTab.tsx", [
    ('throw new Error("Яндекс.Диск не подключён — откройте раздел «Яндекс.Диск»");',
     'throw new Error(t("Яндекс.Диск не подключён — откройте раздел «Яндекс.Диск»"));'),
    ('.map(([k, l]) => (\n            <label key={k} className="flex items-center gap-1.5">\n              <input type="checkbox" className="accent-[#4a6a5d]" checked={!!opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} /> {l}',
     '.map(([k, l]) => (\n            <label key={k} className="flex items-center gap-1.5">\n              <input type="checkbox" className="accent-[var(--accent)]" checked={!!opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} /> {t(l)}'),
    ('parts.push(`объект «${r.name}», файлов: ${r.files}, записей журнала: ${r.journal}`);',
     'parts.push(t("объект «{name}», файлов: {f}, записей журнала: {j}", { name: r.name || "", f: r.files, j: r.journal }));'),
    ('parts.push(`нормативов: ${r.norms}`);', 'parts.push(t("нормативов: {n}", { n: r.norms }));'),
    ('toast("Импортировано: " + (parts.join("; ") || "данные уже были в приложении"));',
     'toast(t("Импортировано: {x}", { x: parts.join("; ") || t("данные уже были в приложении") }));'),
    ('toast("Не удалось импортировать: " + (e?.message || e));',
     'toast(t("Не удалось импортировать: {msg}", { msg: e?.message || e }));'),
    ('toast(e.status === 404 ? "Папка «Экспорт» на Диске пока пуста" : "Ошибка: " + e.message);',
     'toast(e.status === 404 ? t("Папка «Экспорт» на Диске пока пуста") : t("Ошибка: {msg}", { msg: e.message }));'),
    ('run("Отправка журнала", async () => { await uploadToDisk(`Журнал_АН_${base}_${today()}.doc`, doc()); toast(t("Журнал загружен на Яндекс.Диск")); })',
     'run(t("Отправка журнала"), async () => { await uploadToDisk(`Журнал_АН_${base}_${today()}.doc`, doc()); toast(t("Журнал загружен на Яндекс.Диск")); })'),
    ('run("Сборка архива фото", async () =>', 'run(t("Сборка архива фото"), async () =>'),
    ('run("Отправка фото", async () => { await uploadToDisk(`Фото_${base}_${today()}.zip`, await exportPhotosZip(obj.id)); toast(t("Фото загружены на Яндекс.Диск")); })',
     'run(t("Отправка фото"), async () => { await uploadToDisk(`Фото_${base}_${today()}.zip`, await exportPhotosZip(obj.id)); toast(t("Фото загружены на Яндекс.Диск")); })'),
    ('run("Создание пакета", async () =>', 'run(t("Создание пакета"), async () =>'),
    ('run("Отправка пакета", async () => { await uploadToDisk(`Пакет_${base}_${today()}.zip`, await pack()); toast(t("Пакет загружен на Яндекс.Диск")); })',
     'run(t("Отправка пакета"), async () => { await uploadToDisk(`Пакет_${base}_${today()}.zip`, await pack()); toast(t("Пакет загружен на Яндекс.Диск")); })'),
    ('toast("Ошибка: " + (e?.message || e));', 'toast(t("Ошибка: {msg}", { msg: e?.message || e }));'),
])

# ---------- JournalTab ----------
sub("src/client/components/JournalTab.tsx", [
    ('<div className="opacity-70">{s.l}</div>\n            <div className="font-semibold">{s.t}</div>',
     '<div className="opacity-70">{t(s.l)}</div>\n            <div className="font-semibold">{t(s.t)}</div>'),
    ('toast(`Посещение отмечено: ${fmtD(r.date)}`);', 'toast(t("Посещение отмечено: {d}", { d: fmtD(r.date) }));'),
    ('Запись в журнале: {all.length}', '{t("Запись в журнале: {n}", { n: all.length })}'),
    ('<div className="text-[11px] text-stone-400">{k}</div>', '<div className="text-[11px] text-stone-400">{t(k)}</div>'),
    ('{ key: "work", label: "Вид работ", placeholder: "Монолитные железобетонные работы" },',
     '{ key: "work", label: t("Вид работ"), placeholder: t("Монолитные железобетонные работы") },'),
    ('{ key: "org", label: "Организация", placeholder: "ООО «МонолитСтрой»" },',
     '{ key: "org", label: t("Организация"), placeholder: t("ООО «МонолитСтрой»") },'),
    ('{ key: "fio", label: "Фамилия, имя, отчество", placeholder: "Иванов Иван Иванович" },',
     '{ key: "fio", label: t("Фамилия, имя, отчество"), placeholder: t("Иванов Иван Иванович") },'),
    ('{ key: "position", label: "Должность, номер телефона", placeholder: "ГИП, +7 900 000-00-00" },',
     '{ key: "position", label: t("Должность, номер телефона"), placeholder: t("ГИП, +7 900 000-00-00") },'),
    ('{ key: "workType", label: "Вид работ при осуществлении АН", placeholder: "Конструктивные решения (КР)" },',
     '{ key: "workType", label: t("Вид работ при осуществлении АН"), placeholder: t("Конструктивные решения (КР)") },'),
    ('{ key: "authDoc", label: "Дата и номер документа о полномочиях", placeholder: "Приказ № 12 от 03.04.2025" },',
     '{ key: "authDoc", label: t("Дата и номер документа о полномочиях"), placeholder: t("Приказ № 12 от 03.04.2025") },'),
    ('const titles = { visit: "Посещение объекта (лист 4)", violation: "Нарушение (лист 5)", inspection: "Освидетельствование работ (лист 6)" };',
     'const titles = { visit: t("Посещение объекта (лист 4)"), violation: t("Нарушение (лист 5)"), inspection: t("Освидетельствование работ (лист 6)") };'),
    ('if (!out.date) return toast("Укажите дату посещения");', 'if (!out.date) return toast(t("Укажите дату посещения"));'),
    ('if (d.kind === "violation" && !d.text?.trim()) return toast("Опишите нарушение");',
     'if (d.kind === "violation" && !d.text?.trim()) return toast(t("Опишите нарушение"));'),
    ('toast("Журнал сформирован (.doc)")', 'toast(t("Журнал сформирован (.doc)"))'),
])

# ---------- PhotosTab ----------
sub("src/client/components/PhotosTab.tsx", [
    ('{["", ...PHOTO_TAGS].map((t) => (\n          <button key={t} onClick={() => setTag(t)} className={"chip border " + (tag === t ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>\n            {t || `Все (${all.length})`}\n          </button>\n        ))}',
     '{["", ...PHOTO_TAGS].map((tg) => (\n          <button key={tg} onClick={() => setTag(tg)} className={"chip border " + (tag === tg ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>\n            {tg ? t(tg) : t("Все ({n})", { n: all.length })}\n          </button>\n        ))}'),
    ('toast(`Добавлено фото: ${files.length}`);', 'toast(t("Добавлено фото: {n}", { n: files.length }));'),
    ('<div className="truncate text-xs font-medium text-sage-900">{p.title || p.tag}</div>',
     '<div className="truncate text-xs font-medium text-sage-900">{p.title || t(p.tag)}</div>'),
    ('<div className="text-[11px] text-stone-500">{fmtD(p.takenAt)} · {p.tag}</div>',
     '<div className="text-[11px] text-stone-500">{fmtD(p.takenAt)} · {t(p.tag)}</div>'),
    ('toast("Файл ещё не загружен — выполните синхронизацию")', 'toast(t("Файл ещё не загружен — выполните синхронизацию"))'),
])

# ---------- SketchesTab ----------
sub("src/client/components/SketchesTab.tsx", [
    ('useState(sketch?.title || `Эскиз ${fmtD(today())}`)', 'useState(sketch?.title || t("Эскиз {d}", { d: fmtD(today()) }))'),
    ('title: title || "Эскиз",', 'title: title || t("Эскиз"),'),
])

# ---------- NormsPanel ----------
sub("src/client/components/NormsPanel.tsx", [
    ('const kchars = (n: number) => (n >= 1000 ? Math.round(n / 1000) + " тыс. симв." : n + " симв.");',
     'const kchars = (n: number) => (n >= 1000 ? t("{n} тыс. симв.", { n: Math.round(n / 1000) }) : t("{n} симв.", { n }));'),
    ('const report = (r: ReturnType<typeof addNorm> | undefined) => r && toast(r.updated ? `Обновлён: «${r.doc.title}»` : `Добавлен: «${r.doc.title}»`);',
     'const report = (r: ReturnType<typeof addNorm> | undefined) => r && toast(r.updated ? t("Обновлён: «{x}»", { x: r.doc.title }) : t("Добавлен: «{x}»", { x: r.doc.title }));'),
    ('toast("Нет доступа к папке: " + (e?.message || e) + ". Используйте «Выбрать файл».");',
     'toast(t("Нет доступа к папке: {msg}. Используйте «Выбрать файл».", { msg: e?.message || e }));'),
    ('toast(`«${name}»: ` + (e?.message || e));', 'toast(t("«{name}»: {msg}", { name, msg: e?.message || e }));'),
    ('window.confirm(`Удалить документ «${title}» из базы? Удаление синхронизируется с Яндекс.Диском.`)',
     'window.confirm(t("Удалить документ «{x}» из базы? Удаление синхронизируется с Яндекс.Диском.", { x: title }))'),
    ('<Section title={`Найдено: ${hits.length}${hits.length >= 300 ? "+" : ""}`}',
     '<Section title={t("Найдено: {n}", { n: hits.length + (hits.length >= 300 ? "+" : "") })}'),
    ('<Section title={`Документы (${norms.length})`}>', '<Section title={t("Документы ({n})", { n: norms.length })}>'),
    ('{isNative() ? `Android: файлы из папки Documents/${NATIVE_NORMS_DIR} или любой файл через системный выбор.` : "Файлы .txt и .md (UTF-8 или Windows-1251)."}',
     '{isNative() ? t("Android: файлы из папки Documents/{p} или любой файл через системный выбор.", { p: NATIVE_NORMS_DIR }) : t("Файлы .txt и .md (UTF-8 или Windows-1251).")}'),
])

# ---------- HelpPage ----------
sub("src/client/components/HelpPage.tsx", [
    ('Подсказки: {s.tips ? "включены" : "выключены"}', '{t("Подсказки")}: {s.tips ? t("включены") : t("выключены")}'),
    ('<dt className="font-medium text-sage-900">{q}</dt>\n              <dd className="text-stone-600">{a}</dd>',
     '<dt className="font-medium text-sage-900">{t(q)}</dt>\n              <dd className="text-stone-600">{t(a)}</dd>'),
    ('["Как объекты делятся по городам?", "При создании объекта выбирается город: Казань, Набережные Челны, Нижнекамск или Заинск. В списке объекты сгруппированы по городам, сверху — быстрый фильтр. Город можно сменить во вкладке «Информация»."],',
     '["Как объекты делятся по городам?", "Город вы указываете сами при создании объекта — шаблонного списка нет. В списке объекты группируются по указанным городам, сверху — быстрый фильтр. Город можно сменить во вкладке «Информация»."],'),
    ('d={t("«Объекты» → «Новый объект». Выберите город и заполните вкладку «Информация» — серые примеры в полях подскажут формат.")}',
     'd={t("«Объекты» → «Новый объект». Впишите свой город и заполните вкладку «Информация» — серые примеры в полях подскажут формат.")}'),
    ('d={t("Раздел «Яндекс.Диск»: один раз на каждом устройстве, затем данные синхронизируются между ПК и телефоном.")}',
     'd={t("При первом входе авторизуйтесь в Яндексе и выберите папку на Диске. Задайте PIN-код — дальше вход по PIN. Данные синхронизируются между ПК и телефоном автоматически.")}'),
])

# ---------- ui.tsx ----------
sub("src/client/components/ui.tsx", [
    ('{title || "Подсказка"}', '{title || t("Подсказка")}'),
])

# ---------- utils/localList.ts ----------
sub("src/client/utils/localList.ts", [
    ('import { toast } from "../store";', 'import { toast } from "../store";\nimport { t } from "../i18n";'),
    ('toast("Не удалось сохранить: переполнено хранилище устройства. Удалите ненужные документы.");',
     'toast(t("Не удалось сохранить: переполнено хранилище устройства. Удалите ненужные документы."));'),
])

# ---------- utils/norms.ts ----------
sub("src/client/utils/norms.ts", [
    ('import { uid } from "../store";', 'import { uid } from "../store";\nimport { t } from "../i18n";'),
    ('if (!clean) throw new Error("Файл пустой");', 'if (!clean) throw new Error(t("Файл пустой"));'),
    ('throw new Error(`«${file.name}»: поддерживаются только файлы .txt и .md`);',
     'throw new Error(t("«{name}»: поддерживаются только файлы .txt и .md", { name: file.name }));'),
    ('if (typeof r.data !== "string") throw new Error("Не удалось прочитать файл");',
     'if (typeof r.data !== "string") throw new Error(t("Не удалось прочитать файл"));'),
    ('title.replace(NORM_EXT, "").replace(/[_]+/g, " ").trim() || "Без названия";',
     'title.replace(NORM_EXT, "").replace(/[_]+/g, " ").trim() || t("Без названия");'),
])

print("done")
