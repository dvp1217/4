import { useRef, useState } from "react";
import { CloudDownload, CloudUpload, Download, FileArchive, FilePlus2, FileText, FolderInput, Pencil, Search, Trash2 } from "lucide-react";
import { putBlob, removeRec, save, toast, uid, useBlobUrl, useDB, useSettings } from "../store";
import type { DocKind, DocRec, SiteObject } from "../types";
import { Empty, Field, Modal, Tip, TextField } from "./ui";
import { compressImage, fmtD, fmtSize, openFile, safeName, saveFile, today } from "../platform";
import { downloadFile, fetchBlobAny, join, listFolder } from "../yandex";
import { DOC_GROUPS, DOC_KINDS } from "../docKinds";
import { exportDocsZip, importDocsZip } from "../pack";
import { uploadToDisk } from "./ExchangeTab";
import { t } from "../i18n";

/**
 * Универсальное хранилище файлов объекта. Один и тот же компонент обслуживает вкладки
 * «ПД и РД», «Сметная документация», «Письма», «Техрешения», «Фотографии объекта», «Договор АН».
 * Файлы лежат в IndexedDB, синхронизируются с Яндекс.Диском (общий цикл syncNow по db.docs)
 * и входят в «Пакет объекта»; вручную — загрузка с устройства и скачивание.
 */
export default function DocsTab({ obj, kinds }: { obj: SiteObject; kinds: DocKind[] }) {
  const db = useDB();
  const [kind, setKind] = useState<DocKind>(kinds[kinds.length - 1]);
  const [q, setQ] = useState("");
  const [sec, setSec] = useState("");
  const [edit, setEdit] = useState<DocRec | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [diskList, setDiskList] = useState<{ name: string; path: string; size: number }[] | null>(null);
  const s = useSettings();
  const ref = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const group = DOC_GROUPS.find((g) => g.kinds[0] === kinds[0])!;
  const prefix = `Файлы_${safeName(group.l)}_`;
  const zipName = `${prefix}${safeName(obj.name.slice(0, 40) || "объект")}_${today()}.zip`;
  const cfg = DOC_KINDS[kind];
  const all = db.docs.filter((d) => d.objectId === obj.id && !d.deleted && kinds.includes(d.kind));
  const list = all
    .filter((d) => d.kind === kind && (!sec || d.section === sec) && (!q || (d.name + d.code + d.fileName + d.note + d.rev).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (cfg.thumbs ? b.date.localeCompare(a.date) : a.section.localeCompare(b.section) || a.code.localeCompare(b.code)));
  const tip = DOC_KINDS[kinds[0]];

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
        save("docs", {
          id, updatedAt: 0, objectId: obj.id, kind, section: sec || cfg.sections[0],
          name: f.name.replace(/\.[^.]+$/, ""), code: "", rev: "", date: today(), note: "",
          fileName, mime: blob.type || f.type || "application/octet-stream", size: blob.size, blobId: id,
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

  return (
    <div className="space-y-4">
      <Tip title={t(tip.tipTitle)}>{t(kinds.length > 1 ? tip.tip : cfg.tip)}</Tip>

      {kinds.length > 1 && (
        <div className="flex gap-2">
          {kinds.map((k) => (
            <button key={k} onClick={() => { setKind(k); setSec(""); }} className={"flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold " + (kind === k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>
              {t(DOC_KINDS[k].label)}
              <span className="ml-2 opacity-70">{all.filter((d) => d.kind === k).length}</span>
            </button>
          ))}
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
            <div key={d.id} className="card flex items-start gap-3 p-3">
              {cfg.thumbs ? <Thumb d={d} /> : <div className="mt-0.5 rounded-lg bg-sage-100 p-2 text-sage-600"><FileText size={20} /></div>}
              <button className="min-w-0 flex-1 text-left" onClick={() => open(d)}>
                <div className="truncate text-sm font-semibold text-sage-900">{d.code ? d.code + " · " : ""}{d.name}</div>
                <div className="truncate text-xs text-stone-500">{d.section}</div>
                <div className="text-xs text-stone-400">
                  {d.rev && `${d.rev} · `}{fmtD(d.date)} · {d.fileName} · {fmtSize(d.size)}
                </div>
                {d.note && <div className="mt-1 text-xs text-stone-600">{d.note}</div>}
              </button>
              <div className="flex gap-1.5">
                <button className="btn btn-sm" title={t("Скачать")} onClick={() => open(d, true)}><Download size={14} /></button>
                <button className="btn btn-sm" title={t("Изменить")} onClick={() => setEdit(d)}><Pencil size={14} /></button>
                <button className="btn btn-danger btn-sm" title={t("Удалить")} onClick={() => window.confirm(t("Удалить файл?")) && removeRec("docs", d.id)}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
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
      </div>
    </Modal>
  );
}
