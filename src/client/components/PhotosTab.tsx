import { useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Download, ImagePlus, Trash2, X } from "lucide-react";
import { getBlob, removeRec, save, putBlob, toast, uid, useDB } from "../store";
import type { DocKind, PhotoFolder, PhotoRec, SiteObject } from "../types";
import { photoFolderOf } from "../types";
import { BlobImg, Empty, Field, Tip } from "./ui";
import { compressImage, fmtD, saveFile, today } from "../platform";
import { fetchBlobAny } from "../yandex";
import DocsTab from "./DocsTab";
import { t } from "../i18n";

export const PHOTO_TAGS = ["Общий вид", "Армирование", "Бетонирование", "Скрытые работы", "Узлы", "Нарушение", "Устранение", "Прочее"];
const PHOTO_DOC_KINDS: DocKind[] = ["PHOTO"];

export default function PhotosTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const [folder, setFolder] = useState<PhotoFolder>("object");
  const [tag, setTag] = useState("");
  const [cur, setCur] = useState<string | null>(null);
  const [newTag, setNewTag] = useState("Общий вид");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const all = db.photos.filter((p) => p.objectId === obj.id && !p.deleted).sort((a, b) => b.takenAt.localeCompare(a.takenAt) || b.updatedAt - a.updatedAt);
  const folderPhotos = all.filter((p) => photoFolderOf(p) === folder);
  const shown = tag ? folderPhotos.filter((p) => p.tag === tag) : folderPhotos;
  const objectFiles = db.docs.filter((d) => d.objectId === obj.id && d.kind === "PHOTO" && !d.deleted).length;
  const violationsCount = all.filter((p) => photoFolderOf(p) === "violations").length;
  const objectCount = all.filter((p) => photoFolderOf(p) === "object").length + objectFiles;

  const switchFolder = (next: PhotoFolder) => {
    setFolder(next);
    setTag("");
    setCur(null);
    setNewTag(next === "violations" ? "Нарушение" : "Общий вид");
  };

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const blob = await compressImage(f);
        const id = uid();
        await putBlob(id, blob);
        const d = f.lastModified ? new Date(f.lastModified) : new Date();
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        save("photos", {
          id,
          updatedAt: 0,
          objectId: obj.id,
          title: "",
          comment: "",
          takenAt: iso || today(),
          tag: newTag,
          folder,
          mime: blob.type || "image/jpeg",
          size: blob.size,
          blobId: id,
        });
      }
      toast(t("Добавлено фото: {n}", { n: files.length }));
    } catch (e: any) {
      toast(t("Не удалось добавить фото: {msg}", { msg: e?.message || e }));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
      if (camRef.current) camRef.current.value = "";
    }
  };

  const idx = cur ? shown.findIndex((p) => p.id === cur) : -1;
  const photo = idx >= 0 ? shown[idx] : null;
  const upd = (p: PhotoRec, x: Partial<PhotoRec>) => save("photos", { ...p, ...x });
  const dl = async (p: PhotoRec) => {
    const b = (await getBlob(p.blobId)) || (await fetchBlobAny(p.blobId).catch(() => undefined));
    if (b) saveFile(`${p.takenAt}_${p.title || "foto"}.jpg`, b);
    else toast(t("Файл ещё не загружен — выполните синхронизацию"));
  };

  return (
    <div className="space-y-4">
      <Tip title={t("Фотофиксация по объекту")}>
        {t("Вкладка разделена на две папки: «Фото нарушений» и «Фотографии объекта». Перед съёмкой или загрузкой выберите папку; для уже добавленного снимка её можно поменять в карточке. Старые фото с категориями «Нарушение» и «Устранение» автоматически показываются в папке нарушений. Файловый фотоархив также находится внутри папки «Фотографии объекта». Все снимки синхронизируются через Яндекс.Диск.")}
      </Tip>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          onClick={() => switchFolder("violations")}
          className={"flex items-center justify-between rounded-xl border px-4 py-3 text-left transition " + (folder === "violations" ? "border-rose-500 bg-rose-50 text-rose-800 ring-1 ring-rose-200" : "border-sand-300 bg-white text-stone-700 hover:bg-rose-50")}
        >
          <span className="font-semibold">{t("Фото нарушений")}</span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs">{violationsCount}</span>
        </button>
        <button
          onClick={() => switchFolder("object")}
          className={"flex items-center justify-between rounded-xl border px-4 py-3 text-left transition " + (folder === "object" ? "border-sage-600 bg-sage-50 text-sage-800 ring-1 ring-sage-200" : "border-sand-300 bg-white text-stone-700 hover:bg-sage-50")}
        >
          <span className="font-semibold">{t("Фотографии объекта")}</span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs">{objectCount}</span>
        </button>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-3">
        <Field label={t("Категория для новых фото")} className="w-48" hint={t("Выберите категорию до добавления — она присвоится всем новым снимкам. Папка выбрана выше; категорию и папку можно изменить позже.")}>
          <select className="input" value={newTag} onChange={(e) => setNewTag(e.target.value)}>
            {PHOTO_TAGS.map((photoTag) => <option key={photoTag} value={photoTag}>{t(photoTag)}</option>)}
          </select>
        </Field>
        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => add(e.target.files)} />
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => add(e.target.files)} />
        <button className="btn btn-primary" disabled={busy} onClick={() => camRef.current?.click()}><Camera size={16} /> {t("Снять")}</button>
        <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus size={16} /> {t("Из галереи / с диска")}</button>
        {busy && <span className="text-xs text-stone-500">{t("Обработка…")}</span>}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {["", ...PHOTO_TAGS.filter((photoTag) => folderPhotos.some((p) => p.tag === photoTag))].map((photoTag) => (
          <button key={photoTag} onClick={() => setTag(photoTag)} className={"chip border " + (tag === photoTag ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>
            {photoTag ? t(photoTag) : t("Все ({n})", { n: folderPhotos.length })}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty icon={<Camera size={34} />} title={t("Фотографий пока нет")} text={t("Нажмите «Снять» или «Из галереи».")} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <button key={p.id} onClick={() => setCur(p.id)} className="group overflow-hidden rounded-xl border border-sand-200 bg-white text-left shadow-sm">
              <BlobImg blobId={p.blobId} className="aspect-[4/3] w-full object-cover transition group-hover:scale-[1.02]" />
              <div className="p-2">
                <div className="truncate text-xs font-medium text-sage-900">{p.title || t(p.tag)}</div>
                <div className="text-[11px] text-stone-500">{fmtD(p.takenAt)} · {t(p.tag)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {folder === "object" && (
        <div className="space-y-3 border-t border-sand-200 pt-4">
          <h3 className="text-base font-semibold text-sage-900">{t("Файлы фотографий объекта")}</h3>
          <DocsTab obj={obj} kinds={PHOTO_DOC_KINDS} />
        </div>
      )}

      {photo && (
        <div className="fixed inset-0 z-50 flex flex-col bg-stone-900/95">
          <div className="flex items-center gap-2 p-3 text-white">
            <span className="text-sm opacity-80">{idx + 1} / {shown.length}</span>
            <div className="ml-auto flex gap-2">
              <button className="btn btn-sm" onClick={() => dl(photo)}><Download size={14} /> {t("Скачать")}</button>
              <button className="btn btn-danger btn-sm" onClick={() => { if (window.confirm(t("Удалить фото?"))) { removeRec("photos", photo.id); setCur(shown[idx + 1]?.id || shown[idx - 1]?.id || null); } }}><Trash2 size={14} /></button>
              <button className="btn btn-sm" onClick={() => setCur(null)}><X size={16} /></button>
            </div>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            <BlobImg blobId={photo.blobId} className="max-h-full max-w-full rounded object-contain" />
            {idx > 0 && <button className="absolute left-2 rounded-full bg-white/80 p-2" onClick={() => setCur(shown[idx - 1].id)}><ChevronLeft /></button>}
            {idx < shown.length - 1 && <button className="absolute right-2 rounded-full bg-white/80 p-2" onClick={() => setCur(shown[idx + 1].id)}><ChevronRight /></button>}
          </div>
          <div className="grid gap-2 bg-white p-3 sm:grid-cols-5">
            <input className="input sm:col-span-2" placeholder={t("Подпись: например, армирование плиты, оси 3–7/А–Г")} value={photo.title} onChange={(e) => upd(photo, { title: e.target.value })} />
            <Field label={t("Папка")}>
              <select className="input" value={photoFolderOf(photo)} onChange={(e) => upd(photo, { folder: e.target.value as PhotoFolder })}>
                <option value="violations">{t("Фото нарушений")}</option>
                <option value="object">{t("Фотографии объекта")}</option>
              </select>
            </Field>
            <select className="input" value={photo.tag} onChange={(e) => upd(photo, { tag: e.target.value })}>
              {PHOTO_TAGS.map((photoTag) => <option key={photoTag} value={photoTag}>{t(photoTag)}</option>)}
            </select>
            <input type="date" className="input" value={photo.takenAt} onChange={(e) => upd(photo, { takenAt: e.target.value })} />
            <input className="input sm:col-span-5" placeholder={t("Комментарий (ссылка на лист РД, номер замечания…)")} value={photo.comment} onChange={(e) => upd(photo, { comment: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}
