import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, FileText, FolderOpen, Search, Trash2, Upload } from "lucide-react";
import { toast } from "../store";
import { isNative } from "../platform";
import {
  NATIVE_NORMS_DIR,
  addNorm,
  excerpt,
  importNativeNormFile,
  importNormFile,
  listNativeNormFiles,
  removeNorm,
  searchInNorms,
  useNorms,
  type NormHit,
} from "../utils/norms";
import { Empty, Modal, Section, Tip } from "./ui";
import ModuleExchange from "./ModuleExchange";

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("ru-RU") + " " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
};
const kchars = (n: number) => (n >= 1000 ? Math.round(n / 1000) + " тыс. симв." : n + " симв.");

/** Учебный пример — НЕ настоящий норматив */
const DEMO_TITLE = "ДЕМО — учебный текст (не норматив)";
const DEMO_TEXT = `УЧЕБНЫЙ ПРИМЕР ДЛЯ ПРОВЕРКИ ПОИСКА. НЕ ЯВЛЯЕТСЯ НОРМАТИВНЫМ ДОКУМЕНТОМ.

1. Общие положения
1.1 Настоящий текст нужен только для того, чтобы показать, как работает поиск по базе нормативов.
1.2 Загрузите тексты реальных нормативов (.txt, .md, .pdf, .docx или .xlsx), чтобы быстро искать по ним офлайн.

5. Пример раздела о пересечениях
5.1 Минимальное расстояние в свету при пересечении подземных сетей принимается по проекту и согласуется с владельцем сети.
5.2 При невозможности выдержать расстояние предусматривается защитная гильза с контролем сварных соединений.`;

export default function NormsPanel() {
  const norms = useNorms();
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [native, setNative] = useState<string[] | null>(null);
  const [view, setView] = useState<{ id: string; title: string; index: number; length: number } | null>(null);

  const hits = useMemo(() => searchInNorms(q), [q, norms]);
  const grouped = useMemo(() => {
    const m = new Map<string, NormHit[]>();
    hits.forEach((h) => m.set(h.normId, [...(m.get(h.normId) || []), h]));
    return [...m.entries()];
  }, [hits]);

  const report = (r: ReturnType<typeof addNorm> | undefined) => r && toast(r.updated ? `Обновлён: «${r.doc.title}»` : `Добавлен: «${r.doc.title}»`);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    for (const f of Array.from(files)) {
      try {
        report(await importNormFile(f));
      } catch (e: any) {
        toast(e?.message || String(e));
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const openNative = async () => {
    setBusy(true);
    try {
      setNative(await listNativeNormFiles());
    } catch (e: any) {
      toast("Нет доступа к папке: " + (e?.message || e) + ". Используйте «Выбрать файл».");
    } finally {
      setBusy(false);
    }
  };
  const pickNative = async (name: string) => {
    try {
      report(await importNativeNormFile(name));
    } catch (e: any) {
      toast(`«${name}»: ` + (e?.message || e));
    }
  };

  const del = (id: string, title: string) => window.confirm(`Удалить документ «${title}» из базы? Удаление синхронизируется с Яндекс.Диском.`) && removeNorm(id);
  const loadClick = () => (isNative() ? openNative() : fileRef.current?.click());
  const viewDoc = view ? norms.find((n) => n.id === view.id) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Tip title="Нормативка — ваша офлайн-база нормативов">
        Загрузите тексты СП, ГОСТ и других документов в формате .txt, .md, .pdf, .docx или .xlsx — они хранятся на устройстве и работают без интернета. Ищите по слову или фразе: приложение покажет фрагмент ±100 символов вокруг найденного. База синхронизируется через Яндекс.Диск вместе с остальными данными.
      </Tip>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.markdown,.pdf,.docx,.xlsx,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        <button className="btn btn-primary btn-lg" disabled={busy} onClick={loadClick}>
          <Upload size={20} /> Загрузить норматив
        </button>
        {isNative() && (
          <button className="btn btn-lg" disabled={busy} onClick={() => fileRef.current?.click()}>
            <FileText size={20} /> Выбрать файл
          </button>
        )}
        <div className="text-xs text-stone-500">
          {isNative() ? `Android: файлы из папки Documents/${NATIVE_NORMS_DIR} или любой файл через системный выбор.` : "Файлы .txt, .md, .pdf, .docx, .xlsx (UTF-8 или Windows-1251 для текста)."}
        </div>
      </div>

      <div className="relative">
        <Search size={20} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" />
        <input className="input input-lg !pl-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по всем нормативам: слово или фраза…" />
      </div>

      {q.trim().length >= 2 && (
        <Section title={`Найдено: ${hits.length}${hits.length >= 300 ? "+" : ""}`} hint="Поиск не учитывает регистр и «ё/е». Если фраза целиком не найдена, ищутся отдельные слова.">
          {hits.length === 0 ? (
            <p className="text-sm text-stone-500">Совпадений нет. Попробуйте другое слово или загрузите нужный документ.</p>
          ) : (
            <div className="space-y-4">
              {grouped.map(([id, hs]) => (
                <div key={id}>
                  <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-sage-800">
                    <BookOpen size={15} /> {hs[0].title} <span className="chip bg-sage-100 text-sage-700">{hs.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {hs.map((h, i) => (
                      <button key={i} className="block w-full rounded-lg border border-sand-200 bg-sand-50 p-2.5 text-left text-sm leading-relaxed hover:bg-sage-50" onClick={() => setView({ id: h.normId, title: h.title, index: h.index, length: h.length })}>
                        <span className="text-stone-500">…{h.before}</span>
                        <mark className="rounded bg-amber-200 px-0.5 text-stone-900">{h.match}</mark>
                        <span className="text-stone-500">{h.after}…</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title={`Документы (${norms.length})`}>
        {norms.length === 0 ? (
          <Empty icon={<BookOpen size={36} />} title="База пуста" text="Загрузите первый норматив или добавьте учебный пример, чтобы попробовать поиск.">
            <button className="btn btn-soft" onClick={() => report(addNorm(DEMO_TITLE, DEMO_TEXT) || undefined)}>Добавить учебный пример</button>
          </Empty>
        ) : (
          <ul className="divide-y divide-sand-200">
            {[...norms]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((n) => (
                <li key={n.id} className="flex items-center gap-3 py-3">
                  <FileText className="shrink-0 text-sage-500" size={22} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setView({ id: n.id, title: n.title, index: 0, length: 0 })}>
                    <div className="truncate font-medium text-sage-900">{n.title}</div>
                    <div className="text-xs text-stone-500">
                      {fmtDate(n.date)} · {kchars(n.text.length)}
                    </div>
                  </button>
                  <button className="btn btn-danger btn-lg !px-3" title="Удалить" onClick={() => del(n.id, n.title)}>
                    <Trash2 size={18} />
                  </button>
                </li>
              ))}
          </ul>
        )}
      </Section>

      <ModuleExchange />

      {native && (
        <Modal title={`Documents/${NATIVE_NORMS_DIR}`} onClose={() => setNative(null)}>
          {native.length === 0 ? (
            <p className="text-sm text-stone-600">Папка пока пуста. Скопируйте в неё файлы .txt, .md, .pdf, .docx или .xlsx (через «Файлы» на телефоне или с ПК по кабелю) и откройте окно снова. Либо нажмите «Выбрать файл».</p>
          ) : (
            <div className="space-y-2">
              {native.map((name) => (
                <button key={name} className="card flex w-full items-center gap-2 p-3 text-left hover:bg-sand-50" onClick={() => pickNative(name)}>
                  <FolderOpen size={18} className="text-sage-500" />
                  <span className="truncate text-sm font-medium">{name}</span>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}

      {view && viewDoc && <Viewer doc={viewDoc} view={view} onClose={() => setView(null)} />}
    </div>
  );
}

function Viewer({ doc, view, onClose }: { doc: { text: string; title: string }; view: { index: number; length: number }; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const ex = view.length ? excerpt(doc.text, view.index, view.length) : { before: "", match: "", after: doc.text.slice(0, 12000) + (doc.text.length > 12000 ? "\n…" : "") };
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <Modal title={doc.title} onClose={onClose} wide>
      <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-stone-700">
        {ex.before}
        <mark ref={ref} className="rounded bg-amber-200 px-0.5 text-stone-900">{ex.match}</mark>
        {ex.after}
      </pre>
    </Modal>
  );
}
