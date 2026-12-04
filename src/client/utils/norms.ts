import { Directory, Filesystem } from "@capacitor/filesystem";
import { isNative } from "../platform";
import { uid } from "../store";
import { t } from "../i18n";
import { createLocalList, type ListRec } from "./localList";

/**
 * Модуль «Нормативка» — офлайн-база нормативных документов.
 * Хранение: localStorage, ключ norms_list.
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
}

export const NORMS_KEY = "norms_list";
export const normsList = createLocalList<NormDoc>(NORMS_KEY, (x) => typeof x.title === "string");
export const useNorms = normsList.useList;
export const getNorms = normsList.get;

/** Вес записи при слиянии: при одинаковом времени побеждает запись с текстом */
export const normWeight = (n: NormDoc) => (n.text ? 1 : 0);
export const normStrip: Partial<NormDoc> = { text: "", path: undefined };

export const NORM_EXT = /\.(txt|md|markdown)$/i;
export const titleFromFile = (name: string) => name.replace(NORM_EXT, "").replace(/[_]+/g, " ").trim() || t("Без названия");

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

/** Добавить (или обновить, если документ с таким названием уже есть) норматив из текста */
export function addNorm(title: string, text: string): { doc: NormDoc; updated: boolean } | null {
  const clean = text.trim();
  if (!clean) throw new Error(t("Файл пустой"));
  const same = normsList.get().find((n) => n.title.toLowerCase() === title.toLowerCase());
  const doc: NormDoc = {
    id: same?.id || uid(),
    title,
    date: new Date().toISOString(),
    text: clean,
    size: clean.length,
    updatedAt: Date.now(),
  };
  if (!normsList.upsert(doc)) return null;
  return { doc, updated: !!same };
}

/** ПК (и браузер): файл из <input type="file"> */
export async function importNormFile(file: File) {
  if (!NORM_EXT.test(file.name)) throw new Error(t("«{name}»: поддерживаются только файлы .txt и .md", { name: file.name }));
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  return addNorm(titleFromFile(file.name), text);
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

/** Список .txt/.md в папке Documents/АвторскийНадзор/Нормативы (папка создаётся при первом обращении) */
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
  if (typeof r.data !== "string") throw new Error(t("Не удалось прочитать файл"));
  return addNorm(titleFromFile(name), decodeText(b64ToBytes(r.data)));
}

/* ---------- Удаление ---------- */
export const removeNorm = (id: string) => normsList.remove(id, normStrip);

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
