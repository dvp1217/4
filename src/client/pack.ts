import JSZip from "jszip";
import { photoFolderOf, type DB, type DocKind, type DocRec } from "./types";
import { DOC_KINDS } from "./docKinds";
import { getBlob, getDB, mergeDB, putBlob, replaceDB, save, uid } from "./store";
import { journalDocBlob } from "./docExport";
import { safeName, today } from "./platform";
import { fetchBlobAny } from "./yandex";
import { addModulesToZip, applyModules, hasModules, readModules, type ImportMode } from "./utils/modulesPack";
import { t } from "./i18n";

export interface PackOpts {
  photos: boolean;
  /** ПСД: ПД, РД и сметы */
  docs: boolean;
  /** письма, техрешения, договор АН */
  other: boolean;
  /** «Фотографии объекта» (файлы) */
  objPhotos: boolean;
  sketches: boolean;
  journal: boolean;
  /** нормативы (norms.json) */
  modules?: boolean;
}
/** Папка в архиве для каждого вида документа */
const DOC_DIR: Record<DocKind, string> = { PD: "PD", RD: "RD", EST: "estimates", LET: "letters", TECH: "techsolutions", PHOTO: "objphotos", CONTRACT: "contract" };
const extOf = (mime: string, fallback = "bin") =>
  ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" } as Record<string, string>)[mime] || fallback;

/** Полный пакет объекта: данные + журнал (.doc) + файлы. Можно импортировать на другом устройстве. */
export async function exportPackage(objectId: string, opts: PackOpts, onProgress?: (m: string) => void) {
  const db = getDB();
  const obj = db.objects.find((o) => o.id === objectId)!;
  const zip = new JSZip();
  const files: Record<string, string> = {};
  const pick = <T extends { objectId: string; deleted?: boolean }>(a: T[]) => a.filter((x) => x.objectId === objectId && !x.deleted);
  const data = {
    format: "avtor-nadzor-pack",
    version: 1,
    exportedAt: new Date().toISOString(),
    object: obj,
    photos: opts.photos ? pick(db.photos) : [],
    docs: pick(db.docs).filter((d) => (d.kind === "PD" || d.kind === "RD" || d.kind === "EST" ? opts.docs : d.kind === "PHOTO" ? opts.objPhotos : opts.other)),
    sketches: opts.sketches ? pick(db.sketches) : [],
    journal: opts.journal ? pick(db.journal) : [],
    files,
  };
  const add = async (folder: string, blobId: string, name: string) => {
    const b = await fetchBlobAny(blobId).catch(() => undefined);
    if (!b) return;
    const path = `${folder}/${name}`;
    zip.file(path, b);
    files[blobId] = path;
  };
  if (opts.photos) {
    let i = 0;
    for (const p of data.photos) {
      onProgress?.(`Фото ${++i}/${data.photos.length}`);
      const folder = photoFolderOf(p) === "violations" ? "Фото нарушений" : "Фотографии объекта";
      await add(folder, p.blobId, `${String(i).padStart(3, "0")}_${safeName(p.title || "foto")}.${extOf(p.mime, "jpg")}`);
    }
  }
  if (opts.sketches) for (const s of data.sketches) {
    const b = await fetchBlobAny(s.blobId).catch(() => undefined);
    if (!b) continue;
    const path = `sketches/${safeName(s.title || "eskiz")}_${s.blobId.slice(0, 6)}.${extOf(b.type, "jpg")}`;
    zip.file(path, b);
    files[s.blobId] = path;
  }
  {
    for (const d of data.docs) {
      onProgress?.(`Документ ${d.fileName}`);
      await add(DOC_DIR[d.kind] || "docs", d.blobId, `${d.blobId.slice(0, 6)}_${safeName(d.fileName)}`);
    }
  }
  zip.file("object.json", JSON.stringify(data, null, 1));
  if (opts.modules) addModulesToZip(zip);
  if (opts.journal) zip.file("Журнал_авторского_надзора.doc", journalDocBlob(obj, db.journal));
  zip.file("README.txt", "Пакет объекта из приложения «Авторский надзор».\nИмпорт: вкладка «Обмен» → «Импорт пакета».\nobject.json — данные, папки «Фото нарушений»/«Фотографии объекта», PD/RD/estimates/letters/techsolutions/objphotos/contract/sketches — файлы; norms.json — нормативы (если выбраны).");
  onProgress?.(t("Упаковка…"));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 3 } });
}

/** Фотофиксация и файловый фотоархив объекта в ZIP с подпапками и списком файлов. */
export async function exportPhotosZip(objectId: string) {
  const db = getDB();
  const zip = new JSZip();
  const list = db.photos.filter((p) => p.objectId === objectId && !p.deleted).sort((a, b) => a.takenAt.localeCompare(b.takenAt));
  const photoFiles = db.docs.filter((d) => d.objectId === objectId && d.kind === "PHOTO" && !d.deleted).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  let i = 0;
  const idx: string[] = [];
  for (const p of list) {
    const b = await fetchBlobAny(p.blobId).catch(() => undefined);
    if (!b) continue;
    const name = `${String(++i).padStart(3, "0")}_${p.takenAt}_${safeName(p.title || "foto")}.${extOf(p.mime, "jpg")}`;
    const folder = photoFolderOf(p) === "violations" ? "Фото нарушений" : "Фотографии объекта";
    zip.file(`${folder}/${name}`, b);
    idx.push(`${folder}/${name}\t${p.tag}\t${p.comment.replace(/\s+/g, " ")}`);
  }
  for (const d of photoFiles) {
    const b = await fetchBlobAny(d.blobId).catch(() => undefined);
    if (!b) continue;
    const name = `${String(++i).padStart(3, "0")}_${safeName(d.fileName || d.name || "foto")}`;
    const path = `Фотографии объекта/Файловый фотоархив/${name}`;
    zip.file(path, b);
    idx.push(`${path}\t${[d.section, d.code, d.rev, d.date].filter(Boolean).join(" · ")}\t${(d.note || "").replace(/\s+/g, " ")}`);
  }
  zip.file("Список_фото.txt", idx.join("\n"));
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

export interface ImportResult {
  name?: string;
  files: number;
  journal: number;
  norms: number;
  hadObject: boolean;
}

/** Импорт пакета: объект (если есть object.json) и/или данные норматива norms.json */
export async function importPackage(file: Blob, mode: ImportMode = "merge"): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(file);
  const mods = await readModules(zip);
  const f = zip.file("object.json");
  if (!f && !hasModules(mods)) throw new Error(t("Это не пакет приложения «Авторский надзор» (нет object.json или norms.json)"));
  const res: ImportResult = { files: 0, journal: 0, norms: 0, hadObject: !!f };
  if (f) {
    const data = JSON.parse(await f.async("string"));
    if (data.format !== "avtor-nadzor-pack") throw new Error(t("Неизвестный формат пакета"));
    const incoming: DB = {
      objects: [data.object],
      photos: data.photos || [],
      docs: data.docs || [],
      sketches: data.sketches || [],
      journal: data.journal || [],
    };
    for (const [blobId, path] of Object.entries<string>(data.files || {})) {
      const zf = zip.file(path);
      if (!zf) continue;
      const rec: any = [...incoming.photos, ...incoming.docs, ...incoming.sketches].find((r: any) => r.blobId === blobId);
      const blob = await zf.async("blob");
      await putBlob(blobId, rec?.mime ? new Blob([blob], { type: rec.mime }) : blob);
      res.files++;
    }
    replaceDB(mergeDB(getDB(), incoming));
    res.name = data.object?.name as string;
    res.journal = incoming.journal.length;
  }
  if (hasModules(mods)) {
    const m = applyModules(mods, mode);
    res.norms = m.norms;
  }
  return res;
}
export { getBlob };

/* ---------- Файлы одного раздела (сметы, письма, техрешения, фото объекта, договор, ПД/РД) ---------- */
const MANIFEST = "files.json";
const MANIFEST_FORMAT = "avtor-nadzor-files";

/** ZIP со всеми файлами выбранных видов документов объекта + files.json с реквизитами (для импорта обратно) */
export async function exportDocsZip(objectId: string, kinds: DocKind[], onProgress?: (m: string) => void) {
  const zip = new JSZip();
  const list = getDB().docs.filter((d) => d.objectId === objectId && !d.deleted && kinds.includes(d.kind));
  const items: { path: string; rec: (typeof list)[number] }[] = [];
  let i = 0;
  for (const d of list) {
    onProgress?.(`Файл ${++i}/${list.length}`);
    const b = await fetchBlobAny(d.blobId).catch(() => undefined);
    if (!b) continue;
    const path = `${DOC_DIR[d.kind]}/${String(i).padStart(3, "0")}_${safeName(d.fileName)}`;
    zip.file(path, b);
    items.push({ path, rec: d });
  }
  zip.file(MANIFEST, JSON.stringify({ format: MANIFEST_FORMAT, version: 1, exportedAt: new Date().toISOString(), items }, null, 1));
  zip.file("README.txt", "Файлы раздела объекта из приложения «Авторский надзор».\nИмпорт: тот же раздел → «Импорт ZIP».\nfiles.json хранит реквизиты (шифр, раздел, дата); без него файлы тоже можно импортировать.");
  onProgress?.(t("Упаковка…"));
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

/** Импорт ZIP в раздел: с files.json — с реквизитами, без него — все файлы как новые записи вида `kind` */
export async function importDocsZip(objectId: string, kind: DocKind, file: Blob): Promise<number> {
  const zip = await JSZip.loadAsync(file);
  let n = 0;
  const mf = zip.file(MANIFEST);
  if (mf) {
    const data = JSON.parse(await mf.async("string"));
    if (data.format !== MANIFEST_FORMAT) throw new Error(t("Неизвестный формат архива"));
    const known = new Set(getDB().docs.filter((d) => d.objectId === objectId && !d.deleted).map((d) => d.blobId));
    for (const it of data.items as { path: string; rec: DocRec }[]) {
      const zf = zip.file(it.path);
      if (!zf || known.has(it.rec.blobId)) continue; // повторный импорт не создаёт дубликатов
      const blob = await zf.async("blob");
      await putBlob(it.rec.blobId, new Blob([blob], { type: it.rec.mime }));
      save("docs", { ...it.rec, objectId, deleted: false });
      n++;
    }
    return n;
  }
  for (const zf of Object.values(zip.files)) {
    if (zf.dir || /(^|\/)(README\.txt|__MACOSX)/.test(zf.name)) continue;
    const fileName = zf.name.split("/").pop() || zf.name;
    const raw = await zf.async("blob");
    const mime = guessMime(fileName);
    const id = uid();
    await putBlob(id, new Blob([raw], { type: mime }));
    save("docs", { id, updatedAt: 0, objectId, kind, section: DOC_KINDS[kind].sections[0], name: fileName.replace(/\.[^.]+$/, ""), code: "", rev: "", date: today(), note: "", fileName, mime, size: raw.size, blobId: id });
    n++;
  }
  return n;
}
const guessMime = (n: string) =>
  ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", txt: "text/plain", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } as Record<string, string>)[n.split(".").pop()?.toLowerCase() || ""] || "application/octet-stream";
