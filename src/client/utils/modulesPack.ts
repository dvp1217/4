import JSZip from "jszip";
import { applyIncoming } from "./localList";
import { normStrip, normWeight, normsList, type NormDoc } from "./norms";

/**
 * Данные модуля «Нормативка» в том же архиве (jszip), что и пакет объекта:
 *   norms.json — отдельным файлом рядом с object.json.
 */
export type ImportMode = "merge" | "replace";
export interface ModuleData {
  norms?: NormDoc[];
}

export const NORMS_FILE = "norms.json";
const NORMS_FORMAT = "avtor-nadzor-norms";

/** Добавить файл норматива в архив (живые записи, без «надгробий») */
export function addModulesToZip(zip: JSZip) {
  zip.file(NORMS_FILE, JSON.stringify({ format: NORMS_FORMAT, version: 1, exportedAt: new Date().toISOString(), items: normsList.get() }, null, 1));
}

/** Отдельный архив только с нормативами (кнопка «Экспорт» в разделе «Нормативка») */
export async function exportModulesZip(): Promise<Blob> {
  const zip = new JSZip();
  addModulesToZip(zip);
  zip.file("README.txt", "Пакет из приложения «Авторский надзор».\nnorms.json — нормативные документы.\nИмпорт: раздел «Нормативка» → «Импорт» (или вкладка «Обмен» объекта).");
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

/** Распознать данные нормативов в архиве (если они там есть) */
export async function readModules(zip: JSZip): Promise<ModuleData> {
  const f = zip.file(NORMS_FILE);
  if (!f) return {};
  const j = JSON.parse(await f.async("string"));
  if (j?.format && j.format !== NORMS_FORMAT) throw new Error(`${NORMS_FILE}: неизвестный формат`);
  return { norms: Array.isArray(j) ? j : Array.isArray(j?.items) ? j.items : [] };
}
export const hasModules = (d: ModuleData) => !!d.norms;

/** Восстановить данные: «объединить» или «заменить» */
export function applyModules(d: ModuleData, mode: ImportMode) {
  const now = Date.now();
  const norms = (d.norms || []).map((n) => ({ ...n, text: n.text || "", size: n.text ? n.text.length : n.size, updatedAt: n.updatedAt || now, path: undefined }));
  return {
    norms: d.norms ? applyIncoming(normsList, norms.filter((n) => n.text), mode, normStrip, normWeight) : 0,
  };
}

/** Импорт отдельного архива нормативов */
export async function importModulesZip(file: Blob, mode: ImportMode) {
  const zip = await JSZip.loadAsync(file);
  const d = await readModules(zip);
  if (!hasModules(d)) throw new Error("В архиве нет norms.json");
  return applyModules(d, mode);
}
