/*
 * Однократная переустановка Android при переходе на постоянную подпись (v1.0.6).
 * Чтобы не потерять вход и данные, перед переустановкой приложение сохраняет полную
 * резервную копию (включая вход) в ОБЩУЮ папку Documents — она переживает удаление
 * приложения. После переустановки копию можно восстановить в один тап (экран входа).
 */
import { Directory, Filesystem } from "@capacitor/filesystem";
import { backupAll, restoreBackup, type RestoreResult } from "./backup";
import { isNative, saveFile } from "./platform";
import { t } from "./i18n";

const DIR = "АвторскийНадзор";
export const UPDATE_BACKUP_NAME = "Резервная_копия_АН_обновление.zip";
const PATH = `${DIR}/${UPDATE_BACKUP_NAME}`;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] || "");
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string, type = "application/zip"): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Сохранить копию (со входом) в Documents. Возвращает человекочитаемый путь. */
export async function saveUpdateBackup(onProgress?: (m: string) => void): Promise<string> {
  if (!isNative()) throw new Error(t("Доступно только на Android"));
  onProgress?.(t("Создаю резервную копию со входом…"));
  const blob = await backupAll(onProgress, true);
  const data = await blobToBase64(blob);
  try {
    await Filesystem.requestPermissions();
  } catch {}
  try {
    await Filesystem.mkdir({ path: DIR, directory: Directory.Documents, recursive: true });
  } catch {}
  try {
    await Filesystem.writeFile({ path: PATH, data, directory: Directory.Documents });
    return `Documents/${PATH}`;
  } catch {
    // Не удалось записать в общие Documents — отдаём копию через системное меню
    // «Сохранить / Отправить», чтобы пользователь сохранил её в надёжное место.
    await saveFile(UPDATE_BACKUP_NAME, blob);
    return t("копия сохранена через меню «Сохранить / Отправить»");
  }
}

/** Есть ли сохранённая копия обновления в Documents (Android). */
export async function findUpdateBackup(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    await Filesystem.stat({ path: PATH, directory: Directory.Documents });
    return true;
  } catch {
    return false;
  }
}

/** Прочитать копию обновления как Blob. */
export async function readUpdateBackup(): Promise<Blob> {
  const r = await Filesystem.readFile({ path: PATH, directory: Directory.Documents });
  if (typeof r.data !== "string") throw new Error(t("Не удалось прочитать резервную копию"));
  return base64ToBlob(r.data);
}

/** Восстановить вход и данные из копии обновления (объединением). */
export async function restoreUpdateBackup(onProgress?: (m: string) => void): Promise<RestoreResult> {
  const blob = await readUpdateBackup();
  return restoreBackup(blob, "merge", onProgress, true);
}

/** Удалить копию обновления после успешного восстановления. */
export async function removeUpdateBackup(): Promise<void> {
  try {
    await Filesystem.deleteFile({ path: PATH, directory: Directory.Documents });
  } catch {}
}
