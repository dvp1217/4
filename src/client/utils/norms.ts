import { Directory, Filesystem } from "@capacitor/filesystem";
import JSZip from "jszip";
import { isNative, saveFile } from "../platform";
import { delBlob, getBlob, putBlob, uid } from "../store";
import { createLocalList, type ListRec } from "./localList";

/**
 * Модуль «Нормативка» — офлайн-база нормативных документов.
 * Хранение: localStorage, ключ norms_list; исходные файлы — в IndexedDB (blobs).
 */
export interface NormDoc extends ListRec {
  /** Название документа */
  title: string;
  /** Дата добавления (ISO) */
  date: string;
  /** Полный текст. В «надгробии» и в облегчённом JSON на Диске — пустой */
  text: string;
  /** Путь файла с текстом на Яндекс.Диске (если синхронизация вынесла текст в отдельный файл) */
  path?: string;
  /** Размер текста (символов) — для списка и метаданных на Диске */
  size?: number;
  /** Имя исходного файла (например, СП_246.pdf) */
  fileName?: string;
  /** MIME-тип исходного файла */
  mime?: string;
  /** Размер исходного файла в байтах */
  fileSize?: number;
  /** Ключ исходного файла в IndexedDB (blobs) */
  blobId?: string;
}

export const NORMS_KEY = "norms_list";
export const normsList = createLocalList<NormDoc>(NORMS_KEY, (x) => typeof x.title === "string");
export const useNorms = normsList.useList;
export const getNorms = normsList.get;

/** Вес записи при слиянии: при одинаковом времени побеждает запись с текстом */
export const normWeight = (n: NormDoc) => (n.text ? 1 : 0);
export const normStrip: Partial<NormDoc> = { text: "", path: undefined };

export const NORM_EXT = /\.(txt|md|markdown|pdf|docx|xlsx)$/i;
export const titleFromFile = (name: string) => name.replace(NORM_EXT, "").replace(/[_]+/g, " ").trim() || "Без названия";

/* ---------- Чтение файлов ---------- */

/** Декодирование: UTF-8, а если файл в «Блокноте Windows» (cp1251) — windows-1251 */
export function decodeText(bytes: Uint8Array): string {
  let s: string;
  try {
    s = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    s = new TextDecoder("windows-1251").decode(bytes);
  }
  return s.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

/** Извлечение текста из PDF с помощью pdfjs-dist (встроенный worker без внешних файлов) */
async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const [pdfjs, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    // @ts-expect-error pdf.worker.mjs has no type declarations
    import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ]);
  if (!(globalThis as any).pdfjsWorker) {
    (globalThis as any).pdfjsWorker = workerMod;
  }
  const doc = await pdfjs.getDocument({
    data: bytes,
    useWorkerFetch: false,
    useSystemFonts: true,
  }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = "";
    const lines: string[] = [];
    for (const item of content.items as Array<{ str?: string; hasEOL?: boolean }>) {
      if (typeof item.str !== "string") continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line.trimEnd());
        line = "";
      } else if (item.str && !item.str.endsWith(" ")) {
        line += " ";
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
    const pageText = lines.join("\n").trim();
    if (pageText) pages.push(pageText);
  }
  const result = pages.join("\n\n").trim();
  if (!result) throw new Error("В PDF не найден текстовый слой (возможно, это скан)");
  return result;
}

/** Извлечение текста из DOCX (Word XML внутри ZIP) */
async function extractDocxText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const xmlFiles = ["word/document.xml", "word/footnotes.xml", "word/endnotes.xml"].filter((p) => zip.file(p));
  if (!xmlFiles.length) throw new Error("Файл .docx повреждён или не содержит текста");
  const parser = new DOMParser();
  const paragraphs: string[] = [];

  for (const path of xmlFiles) {
    const xml = await zip.file(path)!.async("string");
    const doc = parser.parseFromString(xml, "application/xml");
    const ps = Array.from(doc.getElementsByTagName("*")).filter((el) => el.localName === "p");
    for (const p of ps) {
      let line = "";
      const walk = (node: Node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as Element;
          if (el.localName === "t") {
            line += el.textContent || "";
            return;
          }
          if (el.localName === "tab") {
            line += "\t";
            return;
          }
          if (el.localName === "br" || el.localName === "cr") {
            line += "\n";
            return;
          }
        }
        for (const child of Array.from(node.childNodes)) walk(child);
      };
      walk(p);
      if (line.trim()) paragraphs.push(line.trimEnd());
    }
  }
  return paragraphs.join("\n");
}

/** Извлечение текста из XLSX (Excel XML внутри ZIP) */
async function extractXlsxText(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();

  // Общая таблица строк (sharedStrings.xml)
  const sharedStrings: string[] = [];
  const ssFile = zip.file("xl/sharedStrings.xml");
  if (ssFile) {
    const ssDoc = parser.parseFromString(await ssFile.async("string"), "application/xml");
    const sis = Array.from(ssDoc.getElementsByTagName("*")).filter((el) => el.localName === "si");
    for (const si of sis) {
      const ts = Array.from(si.getElementsByTagName("*")).filter((el) => el.localName === "t");
      sharedStrings.push(ts.map((t) => t.textContent || "").join(""));
    }
  }

  // Список листов и их путей
  const sheets: Array<{ name: string; path: string }> = [];
  const wbFile = zip.file("xl/workbook.xml");
  const relsFile = zip.file("xl/_rels/workbook.xml.rels");
  if (wbFile && relsFile) {
    const relsDoc = parser.parseFromString(await relsFile.async("string"), "application/xml");
    const relMap = new Map<string, string>();
    for (const rel of Array.from(relsDoc.getElementsByTagName("*")).filter((el) => el.localName === "Relationship")) {
      const id = rel.getAttribute("Id");
      const target = rel.getAttribute("Target");
      if (id && target) {
        const clean = target.replace(/^\/+/, "");
        relMap.set(id, clean.startsWith("xl/") ? clean : `xl/${clean}`);
      }
    }
    const wbDoc = parser.parseFromString(await wbFile.async("string"), "application/xml");
    for (const sh of Array.from(wbDoc.getElementsByTagName("*")).filter((el) => el.localName === "sheet")) {
      const name = sh.getAttribute("name") || "Лист";
      const rId = sh.getAttribute("r:id") || sh.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      const target = rId ? relMap.get(rId) : undefined;
      if (target && zip.file(target)) sheets.push({ name, path: target });
    }
  }
  if (!sheets.length) {
    const fallback = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    fallback.forEach((p, idx) => sheets.push({ name: `Лист ${idx + 1}`, path: p }));
  }
  if (!sheets.length) throw new Error("Файл .xlsx повреждён или не содержит листов");

  const blocks: string[] = [];
  for (const sh of sheets) {
    const shDoc = parser.parseFromString(await zip.file(sh.path)!.async("string"), "application/xml");
    const rows = Array.from(shDoc.getElementsByTagName("*")).filter((el) => el.localName === "row");
    const lines: string[] = [];
    for (const row of rows) {
      const cells = Array.from(row.children).filter((el) => el.localName === "c");
      const vals: string[] = [];
      for (const c of cells) {
        const type = c.getAttribute("t");
        let val = "";
        if (type === "s") {
          const v = Array.from(c.children).find((el) => el.localName === "v");
          const idx = v ? Number(v.textContent) : NaN;
          if (!Number.isNaN(idx) && sharedStrings[idx] !== undefined) val = sharedStrings[idx];
        } else if (type === "inlineStr") {
          const ts = Array.from(c.getElementsByTagName("*")).filter((el) => el.localName === "t");
          val = ts.map((t) => t.textContent || "").join("");
        } else {
          const v = Array.from(c.children).find((el) => el.localName === "v");
          if (v?.textContent) val = v.textContent;
        }
        val = val.trim();
        if (val) vals.push(val);
      }
      if (vals.length) lines.push(vals.join(" | "));
    }
    if (lines.length) {
      blocks.push(sheets.length > 1 ? `=== ${sh.name} ===\n${lines.join("\n")}` : lines.join("\n"));
    }
  }
  return blocks.join("\n\n");
}

/** Извлечь текст из файла норматива по расширению */
export async function extractNormText(name: string, bytes: Uint8Array): Promise<string> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return extractPdfText(bytes);
  if (lower.endsWith(".docx")) return extractDocxText(bytes);
  if (lower.endsWith(".xlsx")) return extractXlsxText(bytes);
  return decodeText(bytes);
}

function mimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "text/markdown;charset=utf-8";
  return "text/plain;charset=utf-8";
}

/** Добавить (или обновить, если документ с таким названием уже есть) норматив из текста */
export function addNorm(
  title: string,
  text: string,
  meta?: { fileName?: string; mime?: string; fileSize?: number; blobId?: string }
): { doc: NormDoc; updated: boolean } | null {
  const clean = text.trim();
  if (!clean) throw new Error("Файл пустой");
  const same = normsList.get().find((n) => n.title.toLowerCase() === title.toLowerCase());
  const id = same?.id || uid();
  const doc: NormDoc = {
    id,
    title,
    date: new Date().toISOString(),
    text: clean,
    size: clean.length,
    fileName: meta?.fileName ?? same?.fileName,
    mime: meta?.mime ?? same?.mime,
    fileSize: meta?.fileSize ?? same?.fileSize,
    blobId: meta?.blobId ?? same?.blobId,
    updatedAt: Date.now(),
  };
  if (!normsList.upsert(doc)) return null;
  return { doc, updated: !!same };
}

/** ПК (и браузер): файл из <input type="file"> */
export async function importNormFile(file: File) {
  if (!NORM_EXT.test(file.name)) throw new Error(`«${file.name}»: поддерживаются файлы .txt, .md, .pdf, .docx, .xlsx`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = await extractNormText(file.name, bytes);
  const title = titleFromFile(file.name);
  const same = normsList.get().find((n) => n.title.toLowerCase() === title.toLowerCase());
  const blobId = same?.blobId || `norm_${same?.id || uid()}`;
  const mime = file.type || mimeFromName(file.name);
  await putBlob(blobId, new Blob([bytes], { type: mime }));
  return addNorm(title, text, { fileName: file.name, mime, fileSize: bytes.byteLength, blobId });
}

/* ---------- Android: @capacitor/filesystem ---------- */
/** Папка в «Документах» телефона, откуда приложение читает нормативы */
export const NATIVE_NORMS_DIR = "АвторскийНадзор/Нормативы";

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Список .txt/.md/.pdf/.docx/.xlsx в папке Documents/АвторскийНадзор/Нормативы (папка создаётся при первом обращении) */
export async function listNativeNormFiles(): Promise<string[]> {
  if (!isNative()) return [];
  try {
    await Filesystem.requestPermissions();
  } catch {}
  try {
    await Filesystem.mkdir({ path: NATIVE_NORMS_DIR, directory: Directory.Documents, recursive: true });
  } catch {} // папка уже существует
  const r = await Filesystem.readdir({ path: NATIVE_NORMS_DIR, directory: Directory.Documents });
  return r.files.map((f) => f.name).filter((n) => NORM_EXT.test(n)).sort((a, b) => a.localeCompare(b, "ru"));
}

export async function importNativeNormFile(name: string) {
  const r = await Filesystem.readFile({ path: `${NATIVE_NORMS_DIR}/${name}`, directory: Directory.Documents });
  if (typeof r.data !== "string") throw new Error("Не удалось прочитать файл");
  const bytes = b64ToBytes(r.data);
  const text = await extractNormText(name, bytes);
  const title = titleFromFile(name);
  const same = normsList.get().find((n) => n.title.toLowerCase() === title.toLowerCase());
  const blobId = same?.blobId || `norm_${same?.id || uid()}`;
  const mime = mimeFromName(name);
  await putBlob(blobId, new Blob([bytes.buffer as ArrayBuffer], { type: mime }));
  return addNorm(title, text, { fileName: name, mime, fileSize: bytes.byteLength, blobId });
}

/** Скачать / открыть исходный файл норматива во внешнем приложении устройства */
export async function downloadNormFile(doc: NormDoc) {
  if (doc.blobId) {
    const blob = await getBlob(doc.blobId);
    if (blob) {
      await saveFile(doc.fileName || `${doc.title}.bin`, blob);
      return;
    }
  }
  const fallbackName = doc.fileName && /\.(txt|md|markdown)$/i.test(doc.fileName) ? doc.fileName : `${doc.title}.txt`;
  const blob = new Blob([doc.text], { type: "text/plain;charset=utf-8" });
  await saveFile(fallbackName, blob);
}

/* ---------- Удаление ---------- */
export const removeNorm = (id: string) => {
  const existing = normsList.get().find((n) => n.id === id);
  if (existing?.blobId) delBlob(existing.blobId).catch(() => {});
  return normsList.remove(id, normStrip);
};

/* ---------- Полнотекстовый поиск ---------- */
export interface NormHit {
  normId: string;
  title: string;
  /** позиция совпадения в тексте документа */
  index: number;
  length: number;
  /** ±100 символов вокруг найденного фрагмента */
  before: string;
  match: string;
  after: string;
}
export const SNIPPET = 100;
const MAX_PER_DOC = 25;
const MAX_TOTAL = 300;

/** Приведение для поиска: регистр и «ё/е» не важны (длина строки сохраняется) */
const fold = (s: string) => s.toLowerCase().replace(/ё/g, "е");

function findAll(text: string, folded: string, q: string, norm: NormDoc, out: NormHit[]) {
  let from = 0;
  let n = 0;
  while (n < MAX_PER_DOC && out.length < MAX_TOTAL) {
    const i = folded.indexOf(q, from);
    if (i < 0) break;
    out.push({
      normId: norm.id,
      title: norm.title,
      index: i,
      length: q.length,
      before: text.slice(Math.max(0, i - SNIPPET), i),
      match: text.slice(i, i + q.length),
      after: text.slice(i + q.length, i + q.length + SNIPPET),
    });
    n++;
    from = i + Math.max(q.length, 1);
  }
}

/**
 * Поиск по всем загруженным нормативам. Сначала ищется фраза целиком;
 * если её нет нигде, — отдельные слова (длиной от 3 символов).
 */
export function searchInNorms(query: string): NormHit[] {
  const q = fold(query.trim().replace(/\s+/g, " "));
  if (q.length < 2) return [];
  const docs = normsList.get().filter((n) => n.text);
  const run = (terms: string[]) => {
    const out: NormHit[] = [];
    for (const d of docs) {
      const folded = fold(d.text);
      for (const t of terms) findAll(d.text, folded, t, d, out);
    }
    return out;
  };
  const exact = run([q]);
  if (exact.length || !q.includes(" ")) return exact;
  const words = [...new Set(q.split(" ").filter((w) => w.length >= 3))];
  return words.length ? run(words).sort((a, b) => a.title.localeCompare(b.title, "ru") || a.index - b.index) : [];
}

/** Фрагмент документа вокруг позиции (для просмотра) */
export function excerpt(text: string, index: number, length: number, radius = 3000) {
  const a = Math.max(0, index - radius);
  const b = Math.min(text.length, index + length + radius);
  return {
    before: (a > 0 ? "…" : "") + text.slice(a, index),
    match: text.slice(index, index + length),
    after: text.slice(index + length, b) + (b < text.length ? "…" : ""),
  };
}

/* ---------- Состояние выгрузки текстов на Яндекс.Диск ---------- */
const FILES_KEY = "norms_sync_files";
/** id → updatedAt версии, текст которой уже лежит на Диске отдельным файлом */
export function getNormFilesState(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FILES_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
export const setNormFilesState = (s: Record<string, number>) => localStorage.setItem(FILES_KEY, JSON.stringify(s));
