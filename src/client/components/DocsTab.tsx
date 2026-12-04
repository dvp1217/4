import { useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowDownUp, CloudDownload, CloudUpload, Download, FileArchive, FilePlus2, FileText, FolderInput, Inbox, Pencil, Search, Send, Sparkles, Trash2 } from "lucide-react";
import { putBlob, removeRec, save, toast, uid, useBlobUrl, useDB, useSettings } from "../store";
import type { DocKind, DocRec, SiteObject } from "../types";
import { Empty, Field, Modal, Tip, TextField } from "./ui";
import { compressImage, fmtD, fmtSize, openFile, safeName, saveFile, today } from "../platform";
import { downloadFile, fetchBlobAny, join, listFolder } from "../yandex";
import { DOC_GROUPS, DOC_KINDS } from "../docKinds";
import { exportDocsZip, importDocsZip } from "../pack";
import { uploadToDisk } from "./ExchangeTab";
import { t } from "../i18n";
import { analyzeArchive, isArchiveKind, type ArchiveCandidate } from "../docArchive";

/**
 * Универсальное хранилище файлов объекта. Один и тот же компонент обслуживает вкладки
 * «ПД и РД», «Сметная документация», «Письма», «Техрешения», «Фотографии объекта», «Договор АН».
 * Файлы лежат в IndexedDB, синхронизируются с Яндекс.Диском (общий цикл syncNow по db.docs)
 * и входят в «Пакет объекта»; вручную — загрузка с устройства и скачивание.
 */

type SortKey = "date_desc" | "date_asc" | "name_asc" | "name_desc" | "code_asc";
const isIncoming = (d: DocRec) => d.section === "Входящие" || /^вх/i.test(d.code || "") || /входящ/i.test(d.name + " " + d.fileName);
const isOutgoing = (d: DocRec) => d.section === "Исходящие" || /^исх/i.test(d.code || "") || /исходящ/i.test(d.name + " " + d.fileName);
const defaultFolder = (k: DocKind) => (isArchiveKind(k) ? "active" : "all");

export default function DocsTab({ obj, kinds }: { obj: SiteObject; kinds: DocKind[] }) {
  const db = useDB();
  const [kind, setKind] = useState<DocKind>(kinds[kinds.length - 1]);
  const [q, setQ] = useState("");
  const [sec, setSec] = useState("");
  const [folder, setFolder] = useState(defaultFolder(kinds[kinds.length - 1]));
  const [sort, setSort] = useState<SortKey>("date_desc");
  const [edit, setEdit] = useState<DocRec | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [diskList, setDiskList] = useState<{ name: string; path: string; size: number }[] | null>(null);
  const [ai, setAi] = useState<ArchiveCandidate[] | null>(null);
  const [aiSel, setAiSel] = useState<Set<string>>(new Set());
  const s = useSettings();
  const ref = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const group = DOC_GROUPS.find((g) => g.kinds[0] === kinds[0])!;
  const prefix = `Файлы_${safeName(group.l)}_`;
  const zipName = `${prefix}${safeName(obj.name.slice(0, 40) || "объект")}_${today()}.zip`;
  const cfg = DOC_KINDS[kind];
  const hasArchive = isArchiveKind(kind);
  const isLetters = kind === "LET";
  const all = db.docs.filter((d) => d.objectId === obj.id && !d.deleted && kinds.includes(d.kind));
  const kindDocs = all.filter((d) => d.kind === kind);

  const folderDocs = kindDocs.filter((d) => {
    if (hasArchive) return folder === "archive" ? !!d.archived : !d.archived;
    if (isLetters) {
      if (folder === "in") return isIncoming(d);
      if (folder === "out") return isOutgoing(d);
      if (folder === "other") return !isIncoming(d) && !isOutgoing(d);
      return true;
    }
    return true;
  });
  const list = folderDocs
    .filter((d) => (!sec || d.section === sec) && (!q || (d.name + d.code + d.fileName + d.note + d.rev).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => {
      const name = (d: DocRec) => (d.name || d.fileName).toLowerCase();
      switch (sort) {
        case "date_asc": return (a.date || "").localeCompare(b.date || "") || name(a).localeCompare(name(b), "ru");
        case "name_asc": return name(a).localeCompare(name(b), "ru");
        case "name_desc": return name(b).localeCompare(name(a), "ru");
        case "code_asc": return (a.code || "").localeCompare(b.code || "", "ru") || name(a).localeCompare(name(b), "ru");
        default: return (b.date || "").localeCompare(a.date || "") || name(a).localeCompare(name(b), "ru");
      }
    });
  const tip = DOC_KINDS[kinds[0]];
  const cnt = (f: string) => kindDocs.filter((d) => {
    if (hasArchive) return f === "archive" ? !!d.archived : !d.archived;
    if (isLetters) {
      if (f === "in") return isIncoming(d);
      if (f === "out") return isOutgoing(d);
      if (f === "other") return !isIncoming(d) && !isOutgoing(d);
      return true;
    }
    return true;
  }).length;

  const switchKind = (k: DocKind) => { setKind(k); setSec(""); setFolder(defaultFolder(k)); };

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const id = uid();
        let blob: Blob = f;
        let fileName = f.name;
        if (cfg.thumbs && f.type.startsWith("image/")) {
          blob = await compressImage(f);
          if (blob !== f) fileName = f.name.replace(/\.[^.]+$/, "") + ".jpg";
        }
        await putBlob(id, blob);
        const defSection = isLetters && folder === "in" ? "Входящие" : isLetters && folder === "out" ? "Исходящие" : isLetters && folder === "other" ? "Прочее" : cfg.sections[0];
        save("docs", {
          id, updatedAt: 0, objectId: obj.id, kind, section: sec || defSection,
          name: f.name.replace(/\.[^.]+$/, ""), code: "", rev: "", date: today(), note: "",
          fileName, mime: blob.type || f.type || "application/octet-stream", size: blob.size, blobId: id,
          archived: hasArchive && folder === "archive" ? true : undefined,
        });
      }
      toast(t("Загружено файлов: {n}. Реквизиты можно заполнить по кнопке ✎", { n: files.length }));
    } catch (e: any) {
      toast("Не удалось загрузить: " + (e?.message || e));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };
  const run = async (label: string, fn: () => Promise<void>) => {
    setStatus(label);
    try {
      await fn();
    } catch (e: any) {
      toast("Ошибка: " + (e?.message || e));
    } finally {
      setStatus("");
    }
  };
  const doImport = (blob: Blob) =>
    run(t("Импорт"), async () => {
      const n = await importDocsZip(obj.id, kind, blob);
      toast(n ? t("Импортировано файлов: {n}", { n }) : t("Новых файлов нет — всё уже есть в приложении"));
    });
  const openDiskList = () =>
    run(t("Чтение папки на Диске"), async () => {
      try {
        const items = await listFolder(s.token, join(s.root, "Экспорт"));
        setDiskList(items.filter((i) => i.name.toLowerCase().endsWith(".zip") && i.name.startsWith(prefix)));
      } catch (e: any) {
        if (e.status === 404) setDiskList([]);
        else throw e;
      }
    });
  const open = async (d: DocRec, download = false) => {
    try {
      const b = await fetchBlobAny(d.blobId);
      if (!b) return toast(t("Файл не найден на устройстве. Выполните синхронизацию."));
      const blob = b.type ? b : new Blob([b], { type: d.mime });
      download ? await saveFile(d.fileName, blob) : await openFile(d.fileName, blob);
    } catch (e: any) {
      toast("Не удалось получить файл: " + e.message);
    }
  };
  const setArchived = (d: DocRec, archived: boolean, reason?: string) => {
    save("docs", { ...d, archived, archiveReason: archived ? reason || d.archiveReason || "" : "", archivedAt: archived ? today() : "" });
    toast(archived ? t("Перенесено в архив") : t("Возвращено из архива"));
  };
  const runAi = () =>
    run(t("Анализ ревизий"), async () => {
      const cands = await analyzeArchive(kindDocs, fetchBlobAny);
      setAi(cands);
      setAiSel(new Set(cands.filter((c) => c.confidence >= 0.8).map((c) => c.doc.id)));
    });
  const applyAi = () => {
    if (!ai) return;
    const chosen = ai.filter((c) => aiSel.has(c.doc.id));
    chosen.forEach((c) => save("docs", { ...c.doc, archived: true, archiveReason: c.reason, archivedAt: today() }));
    toast(t("В архив перенесено: {n}", { n: chosen.length }));
    setAi(null);
    setFolder("archive");
  };

  const FolderBtn = ({ f, label, icon }: { f: string; label: string; icon?: React.ReactNode }) => (
    <button onClick={() => setFolder(f)} className={"flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium " + (folder === f ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>
      {icon}{label}<span className="opacity-70">{cnt(f)}</span>
    </button>
  );

  return (
    <div className="space-y-4">
      <Tip title={t(tip.tipTitle)}>{t(kinds.length > 1 ? tip.tip : cfg.tip)}</Tip>

      {kinds.length > 1 && (
        <div className="flex gap-2">
          {kinds.map((k) => (
            <button key={k} onClick={() => switchKind(k)} className={"flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold " + (kind === k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>
              {t(DOC_KINDS[k].label)}
              <span className="ml-2 opacity-70">{all.filter((d) => d.kind === k).length}</span>
            </button>
          ))}
        </div>
      )}

      {(hasArchive || isLetters) && (
        <div className="flex flex-wrap items-center gap-2">
          {hasArchive ? (
            <>
              <FolderBtn f="active" label={t("Актуальные")} icon={<FileText size={15} />} />
              <FolderBtn f="archive" label={t("Архив")} icon={<Archive size={15} />} />
              <button className="btn btn-soft btn-sm ml-auto" disabled={!!status} onClick={runAi}><Sparkles size={14} /> {t("ИИ-архив: проверить ревизии")}</button>
            </>
          ) : (
            <>
              <FolderBtn f="all" label={t("Все")} />
              <FolderBtn f="in" label={t("Входящие")} icon={<Inbox size={15} />} />
              <FolderBtn f="out" label={t("Исходящие")} icon={<Send size={15} />} />
              <FolderBtn f="other" label={t("Другие")} />
            </>
          )}
        </div>
      )}

      <div className="card flex flex-wrap items-end gap-3 p-3">
        <div className="relative min-w-40 flex-1">
          <Search size={14} className="absolute left-2.5 top-3 text-stone-400" />
          <input className="input pl-8" placeholder={t("Поиск по номеру, названию…")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto max-w-full sm:max-w-xs" value={sec} onChange={(e) => setSec(e.target.value)}>
          <option value="">{t("Все разделы")}</option>
          {cfg.sections.map((s) => <option key={s} value={s}>{t(s)}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-stone-600">
          <ArrowDownUp size={14} />
          <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="date_desc">{t("Дата: новые сначала")}</option>
            <option value="date_asc">{t("Дата: старые сначала")}</option>
            <option value="name_asc">{t("Имя: А → Я")}</option>
            <option value="name_desc">{t("Имя: Я → А")}</option>
            <option value="code_asc">{t("Номер / шифр")}</option>
          </select>
        </label>
        <input ref={ref} type="file" multiple accept={cfg.accept || undefined} className="hidden" onChange={(e) => add(e.target.files)} />
        <button className="btn btn-primary" disabled={busy} onClick={() => ref.current?.click()}><FilePlus2 size={16} /> {busy ? t("Загрузка…") : t("Загрузить файлы")}</button>
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-3">
        <span className="mr-1 text-xs font-medium text-stone-600">{t("Обмен:")}</span>
        <button className="btn btn-sm" disabled={!!status || !all.length} onClick={() => run(t("Сборка архива"), async () => saveFile(zipName, await exportDocsZip(obj.id, kinds, setStatus)))}><FileArchive size={14} /> {t("Экспорт ZIP")}</button>
        <button className="btn btn-sm" disabled={!!status || !all.length || !s.token} title={s.token ? "" : "Подключите Яндекс.Диск в разделе «Яндекс.Диск»"} onClick={() => run(t("Отправка на Яндекс.Диск"), async () => { await uploadToDisk(zipName, await exportDocsZip(obj.id, kinds, setStatus)); toast(t("Архив загружен на Яндекс.Диск (папка «Экспорт»)")); })}><CloudUpload size={14} /> {t("На Яндекс.Диск")}</button>
        <input ref={zipRef} type="file" accept=".zip" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) doImport(f); }} />
        <button className="btn btn-sm" disabled={!!status} onClick={() => zipRef.current?.click()}><FolderInput size={14} /> {t("Импорт ZIP")}</button>
        <button className="btn btn-sm" disabled={!!status || !s.token} onClick={openDiskList}><CloudDownload size={14} /> {t("Импорт с Яндекс.Диска")}</button>
        <span className="ml-auto text-xs text-stone-500">{status ? `⏳ ${status}…` : t("Файлов в разделе: {n}", { n: all.length })}</span>
      </div>

      {list.length === 0 ? (
        <Empty icon={<FileText size={34} />} title={t("В разделе {x} пока пусто", { x: t(cfg.emptyIn) })} text={t("Загрузите файлы кнопкой выше или синхронизируйтесь с Яндекс.Диском.")} />
      ) : (
        <div className="space-y-2">
          {list.map((d) => (
            <div key={d.id} className={"card flex items-start gap-3 p-3 " + (d.archived ? "opacity-80" : "")}>
              {cfg.thumbs ? <Thumb d={d} /> : <div className="mt-0.5 rounded-lg bg-sage-100 p-2 text-sage-600">{d.archived ? <Archive size={20} /> : <FileText size={20} />}</div>}
              <button className="min-w-0 flex-1 text-left" onClick={() => open(d)}>
                <div className="truncate text-sm font-semibold text-sage-900">{d.code ? d.code + " · " : ""}{d.name}{d.archived ? <span className="ml-2 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">{t("Архив")}</span> : null}</div>
                <div className="truncate text-xs text-stone-500">{t(d.section)}</div>
                <div className="text-xs text-stone-400">
                  {d.rev && `${d.rev} · `}{fmtD(d.date)} · {d.fileName} · {fmtSize(d.size)}
                </div>
                {d.note && <div className="mt-1 text-xs text-stone-600">{d.note}</div>}
                {d.archived && d.archiveReason && <div className="mt-1 text-xs text-amber-700">{d.archiveReason}</div>}
              </button>
              <div className="flex gap-1.5">
                {hasArchive && (d.archived ? (
                  <button className="btn btn-sm" title={t("Вернуть из архива")} onClick={() => setArchived(d, false)}><ArchiveRestore size={14} /></button>
                ) : (
                  <button className="btn btn-sm" title={t("В архив")} onClick={() => setArchived(d, true, t("Перенесено вручную"))}><Archive size={14} /></button>
                ))}
                <button className="btn btn-sm" title={t("Скачать")} onClick={() => open(d, true)}><Download size={14} /></button>
                <button className="btn btn-sm" title={t("Изменить")} onClick={() => setEdit(d)}><Pencil size={14} /></button>
                <button className="btn btn-danger btn-sm" title={t("Удалить")} onClick={() => window.confirm(t("Удалить файл?")) && removeRec("docs", d.id)}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {ai && (
        <Modal
          title={t("ИИ-архив: неактуальные ревизии")}
          onClose={() => setAi(null)}
          footer={<>
            <button className="btn" onClick={() => setAi(null)}>{t("Отмена")}</button>
            <button className="btn btn-primary" disabled={!aiSel.size} onClick={applyAi}><Archive size={15} /> {t("Перенести в архив ({n})", { n: aiSel.size })}</button>
          </>}
        >
          {ai.length === 0 ? (
            <p className="text-sm text-stone-600">{t("Неактуальных ревизий не найдено. Если документ устарел, перенесите его в архив кнопкой на карточке.")}</p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-stone-500">{t("Локальный помощник сравнил шифр, ревизии, даты и доступный текст листа изменений. Отметьте, что перенести в архив. Данные не удаляются — документ можно вернуть.")}</p>
              {ai.map((c) => (
                <label key={c.doc.id} className="card flex items-start gap-2 p-2.5">
                  <input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={aiSel.has(c.doc.id)} onChange={(e) => { const n = new Set(aiSel); e.target.checked ? n.add(c.doc.id) : n.delete(c.doc.id); setAiSel(n); }} />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium text-sage-900">{c.doc.code ? c.doc.code + " · " : ""}{c.doc.name}</div>
                    <div className="text-xs text-stone-500">{c.doc.rev || c.doc.fileName} · {fmtD(c.doc.date)}</div>
                    <div className="mt-0.5 text-xs text-amber-700">{c.reason}{c.newerLabel ? ` → ${c.newerLabel}` : ""}</div>
                  </div>
                  <span className="shrink-0 rounded bg-sage-100 px-1.5 py-0.5 text-[10px] text-sage-700">{Math.round(c.confidence * 100)}%</span>
                </label>
              ))}
            </div>
          )}
        </Modal>
      )}

      {diskList && (
        <Modal title={t("Архивы «{g}» на Яндекс.Диске", { g: t(group.l) })} onClose={() => setDiskList(null)}>
          {diskList.length === 0 && <p className="text-sm text-stone-500">{t("Архивов не найдено. Сначала выгрузите архив кнопкой «На Яндекс.Диск» (на другом устройстве). Обычные файлы раздела приходят сами при синхронизации.")}</p>}
          <div className="space-y-2">
            {diskList.map((i) => (
              <button key={i.path} className="card flex w-full items-center justify-between p-3 text-left hover:bg-sand-50" onClick={() => { setDiskList(null); run(t("Скачивание с Диска"), async () => { await doImport(await downloadFile(s.token, i.path)); }); }}>
                <span className="truncate text-sm font-medium">{i.name}</span>
                <span className="ml-2 shrink-0 text-xs text-stone-500">{fmtSize(i.size)}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}

      {edit && <DocModal d={edit} kinds={kinds} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Thumb({ d }: { d: DocRec }) {
  const url = useBlobUrl(d.blobId);
  return (
    <div className="mt-0.5 flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sage-100 text-sage-600">
      {url && d.mime.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <FileText size={20} />
      )}
    </div>
  );
}

function DocModal({ d, kinds, onClose }: { d: DocRec; kinds: DocKind[]; onClose: () => void }) {
  const [x, setX] = useState(d);
  const cfg = DOC_KINDS[x.kind];
  const p = (v: Partial<DocRec>) => setX((o) => ({ ...o, ...v }));
  return (
    <Modal title={t("Карточка документа")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Отмена")}</button><button className="btn btn-primary" onClick={() => { save("docs", x); onClose(); }}>{t("Сохранить")}</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {kinds.length > 1 && (
          <Field label={t("Тип")}>
            <select className="input" value={x.kind} onChange={(e) => p({ kind: e.target.value as DocKind, section: "" })}>
              {kinds.map((k) => <option key={k} value={k}>{t(DOC_KINDS[k].label)}</option>)}
            </select>
          </Field>
        )}
        <Field label={t("Раздел / марка")} className={kinds.length > 1 ? "" : "sm:col-span-2"}>
          <select className="input" value={x.section} onChange={(e) => p({ section: e.target.value })}>
            <option value="">—</option>
            {cfg.sections.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </Field>
        <TextField label={t(cfg.codeLabel)} value={x.code} onChange={(v) => p({ code: v })} placeholder={t(cfg.codePh)} />
        <TextField label={t(cfg.revLabel)} value={x.rev} onChange={(v) => p({ rev: v })} placeholder={t(cfg.revPh)} />
        <TextField label={t(cfg.nameLabel)} value={x.name} onChange={(v) => p({ name: v })} className="sm:col-span-2" placeholder={t(cfg.namePh)} />
        <TextField label={t(cfg.dateLabel)} type="date" value={x.date} onChange={(v) => p({ date: v })} />
        <TextField label={t("Примечание")} value={x.note} onChange={(v) => p({ note: v })} placeholder={t(cfg.notePh)} />
        {isArchiveKind(x.kind) && (
          <label className="flex items-center gap-2 text-sm text-stone-700 sm:col-span-2">
            <input type="checkbox" className="accent-[var(--accent)]" checked={!!x.archived} onChange={(e) => p({ archived: e.target.checked, archivedAt: e.target.checked ? today() : "" })} />
            {t("В архиве (старая ревизия)")}
          </label>
        )}
      </div>
    </Modal>
  );
}
