import { useRef, useState } from "react";
import { CloudDownload, CloudUpload, FileArchive, FileDown, FolderInput, Images, Share2 } from "lucide-react";
import { getSettings, toast, useDB, useSettings } from "../store";
import { NORM_NAME, type SiteObject } from "../types";
import { Modal, Section, Tip } from "./ui";
import { journalDocBlob } from "../docExport";
import { exportPackage, exportPhotosZip, importPackage, PackOpts } from "../pack";
import { fmtSize, safeName, saveFile, shareFile, today } from "../platform";
import type { ImportMode } from "../utils/modulesPack";
import { downloadFile, ensureFolder, join, listFolder, uploadFile } from "../yandex";
import { t } from "../i18n";

export async function uploadToDisk(name: string, blob: Blob) {
  const s = getSettings();
  if (!s.token) throw new Error(t("Яндекс.Диск не подключён — откройте раздел «Яндекс.Диск»"));
  const folder = join(s.root, "Экспорт");
  await ensureFolder(s.token, folder);
  await uploadFile(s.token, join(folder, name), blob);
}

export default function ExchangeTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const s = useSettings();
  const [opts, setOpts] = useState<PackOpts>({ photos: true, docs: false, other: true, objPhotos: false, sketches: true, journal: true, modules: false });
  const [busy, setBusy] = useState("");
  const base = safeName(obj.name.slice(0, 40) || "объект");
  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e?.message || e }));
    } finally {
      setBusy("");
    }
  };
  const doc = () => journalDocBlob(obj, db.journal);
  const pack = () => exportPackage(obj.id, opts, setBusy);
  const needDisk = !s.token;

  return (
    <div className="space-y-4">
      <Tip title={t("Обмен данными по объекту")}>
        {t("Здесь можно выгрузить журнал, фото и весь пакет объекта — скачать файлом (ПК/Android) или отправить на Яндекс.Диск в папку «Экспорт». Пакет можно импортировать на другом устройстве. Для постоянной автоматической синхронизации всех объектов используйте раздел «Яндекс.Диск».")}
      </Tip>
      {busy && <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">⏳ {busy}…</div>}

      <Section title={t("Журнал авторского надзора (.doc)")} hint={`Формат Word, форма по ${NORM_NAME}, Приложение Б. Открывается в Word, WPS, Google Docs.`}>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => saveFile(`Журнал_АН_${base}_${today()}.doc`, doc())}><FileDown size={16} /> {t("Скачать .doc")}</button>
          <button className="btn" onClick={() => shareFile(`Журнал_АН_${base}_${today()}.doc`, doc())}><Share2 size={16} /> {t("Поделиться")}</button>
          <button className="btn" disabled={needDisk} onClick={() => run(t("Отправка журнала"), async () => { await uploadToDisk(`Журнал_АН_${base}_${today()}.doc`, doc()); toast(t("Журнал загружен на Яндекс.Диск")); })}><CloudUpload size={16} /> {t("На Яндекс.Диск")}</button>
        </div>
      </Section>

      <Section title={t("Фотографии объекта (ZIP)")}>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => run(t("Сборка архива фото"), async () => saveFile(`Фото_${base}_${today()}.zip`, await exportPhotosZip(obj.id)))}><Images size={16} /> {t("Скачать фото")}</button>
          <button className="btn" disabled={needDisk} onClick={() => run(t("Отправка фото"), async () => { await uploadToDisk(`Фото_${base}_${today()}.zip`, await exportPhotosZip(obj.id)); toast(t("Фото загружены на Яндекс.Диск")); })}><CloudUpload size={16} /> {t("На Яндекс.Диск")}</button>
        </div>
      </Section>

      <Section title={t("Пакет объекта (для переноса на другое устройство)")} hint={t("Содержит данные карточки, журнал, выбранные файлы и копию журнала в .doc; по желанию — нормативы (norms.json). Повторный импорт не создаёт дубликатов — записи объединяются.")}>
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {([["journal", "Журнал"], ["other", "Письма, техрешения, договор АН"], ["modules", "Нормативы"], ["photos", "Фотографии"], ["sketches", "Эскизы"], ["objPhotos", "Фотографии объекта (файлы)"], ["docs", "ПСД: ПД, РД и сметы (может быть тяжело)"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-[var(--accent)]" checked={!!opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} /> {t(l)}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => run(t("Создание пакета"), async () => saveFile(`Пакет_${base}_${today()}.zip`, await pack()))}><FileArchive size={16} /> {t("Скачать пакет")}</button>
          <button className="btn" disabled={needDisk} onClick={() => run(t("Отправка пакета"), async () => { await uploadToDisk(`Пакет_${base}_${today()}.zip`, await pack()); toast(t("Пакет загружен на Яндекс.Диск")); })}><CloudUpload size={16} /> {t("На Яндекс.Диск")}</button>
        </div>
        {needDisk && <p className="mt-2 text-xs text-stone-500">{t("Чтобы отправлять на Яндекс.Диск, подключите его в разделе «Яндекс.Диск».")}</p>}
      </Section>

      <Section title={t("Импорт")}>
        <ImportBox />
      </Section>
    </div>
  );
}

export function ImportBox({ onDone }: { onDone?: () => void }) {
  const s = useSettings();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<ImportMode>("merge");
  const [list, setList] = useState<{ name: string; path: string; size: number; modified: string }[] | null>(null);

  const doImport = async (blob: Blob) => {
    setBusy(true);
    try {
      const r = await importPackage(blob, mode);
      const parts: string[] = [];
      if (r.hadObject) parts.push(t("объект «{name}», файлов: {f}, записей журнала: {j}", { name: r.name || "", f: r.files, j: r.journal }));
      if (r.norms) parts.push(t("нормативов: {n}", { n: r.norms }));
      toast(t("Импортировано: {x}", { x: parts.join("; ") || t("данные уже были в приложении") }));
      onDone?.();
    } catch (e: any) {
      toast(t("Не удалось импортировать: {msg}", { msg: e?.message || e }));
    } finally {
      setBusy(false);
    }
  };
  const openList = async () => {
    setBusy(true);
    try {
      const items = await listFolder(s.token, join(s.root, "Экспорт"));
      setList(items.filter((i) => i.name.toLowerCase().endsWith(".zip") && i.name.startsWith("Пакет")));
    } catch (e: any) {
      toast(e.status === 404 ? t("Папка «Экспорт» на Диске пока пуста") : t("Ошибка: {msg}", { msg: e.message }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <input ref={ref} type="file" accept=".zip" className="hidden" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        <button className="btn btn-primary" disabled={busy} onClick={() => ref.current?.click()}><FolderInput size={16} /> {t("Импорт пакета из файла")}</button>
        <button className="btn" disabled={busy || !s.token} onClick={openList}><CloudDownload size={16} /> {t("Импорт с Яндекс.Диска")}</button>
      </div>
      <label className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-600">
        {t("Нормативы из пакета:")}
        <select className="input !w-auto !py-1 text-xs" value={mode} onChange={(e) => setMode(e.target.value as ImportMode)}>
          <option value="merge">{t("объединить с имеющимися (новее побеждает)")}</option>
          <option value="replace">{t("заменить имеющиеся")}</option>
        </select>
      </label>
      {busy && <p className="mt-2 text-xs text-stone-500">{t("⏳ Обработка…")}</p>}
      {list && (
        <Modal title={t("Пакеты на Яндекс.Диске")} onClose={() => setList(null)}>
          {list.length === 0 && <p className="text-sm text-stone-500">{t("Пакетов не найдено. Сначала выгрузите пакет объекта (вкладка «Обмен»).")}</p>}
          <div className="space-y-2">
            {list.map((i) => (
              <button key={i.path} className="card flex w-full items-center justify-between p-3 text-left hover:bg-sand-50" onClick={async () => { setList(null); setBusy(true); try { await doImport(await downloadFile(s.token, i.path)); } catch (e: any) { toast("Ошибка: " + e.message); setBusy(false); } }}>
                <span className="truncate text-sm font-medium">{i.name}</span>
                <span className="ml-2 shrink-0 text-xs text-stone-500">{fmtSize(i.size)}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
