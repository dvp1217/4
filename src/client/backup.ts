/*
 * Полная резервная копия приложения: все объекты, журнал, нормативы и файлы — одним ZIP.
 * Восстановление объединяет данные (новее побеждает) или заменяет их целиком.
 */
import JSZip from "jszip";
import { allBlobIds, delBlob, getBlob, getDB, getSettings, getSyncState, mergeDB, putBlob, replaceDB, setSettings, setSyncState } from "./store";
import type { DB } from "./types";
import { normsList, type NormDoc } from "./utils/norms";
import { mergeById } from "./utils/localList";
import { normWeight } from "./utils/norms";
import { getPin, restorePinRecord } from "./auth";
import { t } from "./i18n";

const FORMAT = "avtor-nadzor-backup";

/**
 * Полная резервная копия. Если includeSession=true, дополнительно сохраняется вход
 * (токен Яндекса, настройки, PIN) — это используется при переустановке приложения,
 * чтобы не потерять авторизацию. Обычная копия вход НЕ содержит.
 */
export async function backupAll(onProgress?: (m: string) => void, includeSession = false): Promise<Blob> {
  const zip = new JSZip();
  const db = getDB();
  zip.file("data.json", JSON.stringify({ format: FORMAT, version: 1, savedAt: Date.now(), db, norms: normsList.getAll() }));
  if (includeSession) {
    const s = getSettings();
    zip.file("session.json", JSON.stringify({ format: FORMAT, savedAt: Date.now(), settings: s, pin: getPin() }));
  }
  const ids = await allBlobIds();
  let i = 0;
  for (const id of ids) {
    onProgress?.(`Файл ${++i}/${ids.length}`);
    const b = await getBlob(id);
    if (b) zip.file(`blobs/${id}`, b);
  }
  zip.file("README.txt", "Полная резервная копия приложения «Авторский надзор».\nВосстановление: Настройки → Данные → «Восстановить из копии».\ndata.json — объекты, журнал и нормативы; blobs/ — фото и файлы.");
  onProgress?.("Упаковка…");
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 3 } });
}

export interface RestoreResult {
  objects: number;
  files: number;
  norms: number;
}

export async function restoreBackup(file: Blob, mode: "merge" | "replace", onProgress?: (m: string) => void, restoreSession = false): Promise<RestoreResult> {
  const zip = await JSZip.loadAsync(file);
  const f = zip.file("data.json");
  if (!f) throw new Error(t("Это не резервная копия «Авторского надзора» (нет data.json)"));
  const data = JSON.parse(await f.async("string"));
  if (data.format !== FORMAT) throw new Error(t("Неизвестный формат копии"));
  const incoming: DB = data.db;
  const merged = mode === "merge" ? mergeDB(getDB(), incoming) : incoming;
  let files = 0;
  const blobFiles = Object.values(zip.files).filter((z) => z.name.startsWith("blobs/") && !z.dir);
  let i = 0;
  for (const zf of blobFiles) {
    onProgress?.(`Файл ${++i}/${blobFiles.length}`);
    const id = zf.name.slice(6);
    await putBlob(id, await zf.async("blob"));
    files++;
  }
  replaceDB(merged);
  const remoteNorms: NormDoc[] = Array.isArray(data.norms) ? data.norms : [];
  const norms = mode === "merge" ? mergeById(normsList.getAll(), remoteNorms, normWeight) : remoteNorms;
  normsList.setAll(norms);
  // Вход (токен, настройки, PIN) восстанавливаем последним — после данных,
  // чтобы экран входа не исчезал раньше завершения восстановления.
  if (restoreSession) {
    const sf = zip.file("session.json");
    if (sf) {
      try {
        const sess = JSON.parse(await sf.async("string"));
        if (sess && sess.settings && typeof sess.settings === "object") {
          setSettings(sess.settings);
          restorePinRecord(sess.pin);
        }
      } catch {}
    }
  }
  return {
    objects: merged.objects.filter((o) => !o.deleted).length,
    files,
    norms: norms.filter((n) => !n.deleted).length,
  };
}

/** Освободить место: удалить локальные копии файлов, которые уже отправлены на Яндекс.Диск */
export async function clearCachedBlobs(): Promise<{ n: number; bytes: number }> {
  const st = getSyncState();
  const ids = await allBlobIds();
  let n = 0;
  let bytes = 0;
  for (const id of ids) {
    if (!st.uploaded[id]) continue;
    const b = await getBlob(id);
    bytes += b?.size || 0;
    await delBlob(id);
    n++;
  }
  return { n, bytes };
}

export async function storageInfo(): Promise<{ usage: number; quota: number; blobs: number }> {
  let usage = 0;
  let quota = 0;
  try {
    const e = await navigator.storage?.estimate?.();
    usage = e?.usage || 0;
    quota = e?.quota || 0;
  } catch {}
  const blobs = (await allBlobIds()).length;
  return { usage, quota, blobs };
}

/** Полная очистка локальных данных (Диск не затрагивается) */
export async function wipeLocalData(): Promise<void> {
  const ids = await allBlobIds();
  for (const id of ids) await delBlob(id);
  replaceDB({ objects: [], photos: [], docs: [], journal: [], sketches: [] });
  normsList.setAll([]);
  setSyncState({ uploaded: {}, pendingDelete: [] });
}
