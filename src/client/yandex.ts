import { getBlob, getDB, getSettings, getSyncState, hasBlob, mergeDB, putBlob, replaceDB, setSettings, setSyncState } from "./store";
import type { DB } from "./types";
import { mergeById } from "./utils/localList";
import { t } from "./i18n";
import { getNormFilesState, normWeight, normsList, setNormFilesState, type NormDoc } from "./utils/norms";

const API = "https://cloud-api.yandex.net/v1/disk";

export class YError extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

async function call(token: string, endpoint: string, params: Record<string, string> = {}, method = "GET") {
  const url = `${API}${endpoint}?` + new URLSearchParams(params).toString();
  let r: Response;
  try {
    r = await fetch(url, { method, headers: { Authorization: `OAuth ${token}` } });
  } catch {
    throw new YError(0, t("Нет связи с Яндекс.Диском (проверьте интернет)"));
  }
  if (!r.ok) {
    let m = "";
    try {
      m = (await r.json()).description || "";
    } catch {}
    const hint = r.status === 401 ? t("Токен недействителен — войдите через Яндекс заново") : r.status === 404 ? t("Не найдено") : m || r.statusText;
    throw new YError(r.status, hint);
  }
  if (r.status === 204) return null;
  return r.json().catch(() => null);
}

export const join = (root: string, ...p: string[]) => root.replace(/\/+$/, "") + "/" + p.join("/");

export const diskInfo = (token: string) => call(token, "", {});

export async function ensureFolder(token: string, path: string) {
  const m = path.match(/^(disk:|app:)\/?(.*)$/);
  const prefix = m ? m[1] : "disk:";
  const parts = (m ? m[2] : path).split("/").filter(Boolean);
  let cur = prefix;
  for (const p of parts) {
    cur += "/" + p;
    try {
      await call(token, "/resources", { path: cur }, "PUT");
    } catch (e: any) {
      if (e.status !== 409) throw e;
    }
  }
}
export async function uploadFile(token: string, path: string, blob: Blob) {
  const { href } = await call(token, "/resources/upload", { path, overwrite: "true" });
  let r: Response;
  try {
    r = await fetch(href, { method: "PUT", body: blob });
  } catch {
    throw new YError(0, t("Не удалось отправить файл на Яндекс.Диск"));
  }
  if (!r.ok) throw new YError(r.status, t("Ошибка загрузки файла: {s}", { s: r.status }));
}
export async function downloadFile(token: string, path: string): Promise<Blob> {
  const { href } = await call(token, "/resources/download", { path });
  const r = await fetch(href);
  if (!r.ok) throw new YError(r.status, t("Ошибка скачивания: {s}", { s: r.status }));
  return r.blob();
}
export async function listFolder(token: string, path: string) {
  const r = await call(token, "/resources", {
    path,
    limit: "200",
    sort: "-modified",
    fields: "_embedded.items.name,_embedded.items.path,_embedded.items.size,_embedded.items.modified,_embedded.items.type",
  });
  return ((r?._embedded?.items as any[]) || []).filter((i) => i.type === "file") as { name: string; path: string; size: number; modified: string }[];
}
export const removeFile = (token: string, path: string) => call(token, "/resources", { path, permanently: "true" }, "DELETE");

/** Список подпапок папки (для выбора папки синхронизации на Диске) */
export async function listDirs(token: string, path: string) {
  const r = await call(token, "/resources", {
    path,
    limit: "500",
    sort: "name",
    fields: "_embedded.items.name,_embedded.items.path,_embedded.items.type",
  });
  return ((r?._embedded?.items as any[]) || []).filter((i) => i.type === "dir") as { name: string; path: string }[];
}

/** Получить файл вложения: сначала локально, затем (если подключён Диск) — с Диска */
export async function fetchBlobAny(blobId: string): Promise<Blob | undefined> {
  const local = await getBlob(blobId);
  if (local) return local;
  const s = getSettings();
  if (!s.token) return undefined;
  const b = await downloadFile(s.token, join(s.root, "blobs", blobId));
  await putBlob(blobId, b);
  const st = getSyncState();
  st.uploaded[blobId] = 1;
  setSyncState(st);
  return b;
}

/** Захват токена, если Яндекс вернул его в адресе (#access_token=...) */
export function captureToken() {
  const m = location.hash.match(/access_token=([^&]+)/);
  if (m) {
    setSettings({ token: decodeURIComponent(m[1]) });
    history.replaceState(null, "", location.pathname + location.search);
    return true;
  }
  return false;
}

/** Если файл данных больше этого размера — тексты нормативов уходят на Диск отдельными файлами (norms/<id>.txt) */
export const SYNC_INLINE_LIMIT = 10 * 1024 * 1024;
const jsonSize = (v: unknown) => new Blob([JSON.stringify(v)]).size;

/** Метаданные норматива без текста (для режима «отдельные файлы») */
const normMeta = (n: NormDoc, root: string): NormDoc => ({
  id: n.id,
  title: n.title,
  date: n.date,
  updatedAt: n.updatedAt,
  deleted: n.deleted,
  size: n.size ?? n.text.length,
  text: "",
  path: n.deleted ? undefined : join(root, "norms", `${n.id}.txt`),
});

/** Слияние нормативов с Диска с локальными (новее побеждает) + подтягивание текстов из norms/ */
async function pullModules(token: string, remoteNorms: NormDoc[], log: (m: string) => void) {
  const norms = mergeById(normsList.getAll(), remoteNorms, normWeight);
  let got = 0;
  for (let i = 0; i < norms.length; i++) {
    const n = norms[i];
    if (n.deleted || n.text || !n.path) continue;
    try {
      const text = await (await downloadFile(token, n.path)).text();
      norms[i] = { ...n, text, size: text.length };
      got++;
      log(t("↓ норматив: {x}", { x: n.title }));
    } catch (e: any) {
      log(t("⚠ Текст норматива «{x}» не получен: {msg}", { x: n.title, msg: e.message }));
    }
  }
  normsList.setAll(norms);
  return { norms: norms.filter((n) => !n.deleted).length, got };
}

/** Формирование поля norms для db.json; при превышении 10 МБ — тексты отдельными файлами */
async function buildModulesPayload(token: string, root: string, remoteNorms: NormDoc[], log: (m: string) => void, base: Record<string, unknown>) {
  // записи без текста (не удалось скачать) не затираем на Диске — оставляем как есть
  // (на случай переполнения localStorage берём объединение с Диском — чтобы ничего не потерять на Диске)
  const norms = mergeById(normsList.getAll(), remoteNorms, normWeight).map((n) => (!n.deleted && !n.text ? remoteNorms.find((r) => r.id === n.id) || n : n));
  const inline = { ...base, norms, normsMode: "inline" };
  if (jsonSize(inline) <= SYNC_INLINE_LIMIT) return inline;

  log(t("Файл данных больше 10 МБ — тексты нормативов сохраняю отдельными файлами (norms/)…"));
  await ensureFolder(token, join(root, "norms"));
  const st = getNormFilesState();
  let up = 0;
  for (const n of norms) {
    if (n.deleted) {
      if (st[n.id]) {
        await removeFile(token, join(root, "norms", `${n.id}.txt`)).catch(() => {});
        delete st[n.id];
      }
      continue;
    }
    if (!n.text || st[n.id] === n.updatedAt) continue;
    await uploadFile(token, join(root, "norms", `${n.id}.txt`), new Blob([n.text], { type: "text/plain;charset=utf-8" }));
    st[n.id] = n.updatedAt;
    up++;
    log(t("↑ норматив: {x}", { x: n.title }));
    setNormFilesState(st);
  }
  setNormFilesState(st);
  return { ...base, norms: norms.map((n) => (n.text || n.deleted ? normMeta(n, root) : n)), normsMode: "files" };
}

let running = false;
/** Двусторонняя синхронизация: слияние по времени изменения записей + обмен файлами */
export async function syncNow(log: (m: string) => void) {
  if (running) throw new Error(t("Синхронизация уже выполняется"));
  const s = getSettings();
  if (!s.token) throw new Error(t("Сначала подключите Яндекс.Диск"));
  running = true;
  try {
    const { token, root } = s;
    log(t("Проверяю папку на Диске…"));
    await ensureFolder(token, root);
    await ensureFolder(token, join(root, "blobs"));

    log(t("Читаю данные с Диска…"));
    let remote: DB | null = null;
    let remoteNorms: NormDoc[] = [];
    try {
      const b = await downloadFile(token, join(root, "db.json"));
      const parsed = JSON.parse(await b.text());
      remote = parsed.db;
      remoteNorms = Array.isArray(parsed.norms) ? parsed.norms : [];
    } catch (e: any) {
      if (e.status !== 404) throw e;
    }
    const merged = mergeDB(getDB(), remote);
    replaceDB(merged);
    log(remote ? t("Данные объединены") : t("На Диске пока пусто — загружаю с этого устройства"));
    const mod = await pullModules(token, remoteNorms, log);
    log(t("Нормативы: {n}", { n: mod.norms }) + (mod.got ? t(", получено текстов: {n}", { n: mod.got }) : ""));

    const st = getSyncState();
    const recs = [...merged.photos, ...merged.docs, ...merged.sketches].filter((r) => !r.deleted && r.blobId);
    let up = 0,
      down = 0,
      fail = 0;
    for (const r of recs) {
      const id = r.blobId;
      try {
        if (await hasBlob(id)) {
          if (!st.uploaded[id]) {
            const b = await getBlob(id);
            if (b) {
              await uploadFile(token, join(root, "blobs", id), b);
              st.uploaded[id] = 1;
              up++;
              log(`↑ ${(r as any).fileName || (r as any).title || id}`);
              setSyncState(st);
            }
          }
        } else if (!("fileName" in r) || s.pullDocs) {
          const b = await downloadFile(token, join(root, "blobs", id));
          await putBlob(id, b);
          st.uploaded[id] = 1;
          down++;
          log(`↓ ${(r as any).fileName || (r as any).title || id}`);
          setSyncState(st);
        }
      } catch (e: any) {
        fail++;
        log(t("⚠ Пропуск файла: {msg}", { msg: e.message }));
      }
    }
    for (const id of [...st.pendingDelete]) {
      try {
        await removeFile(token, join(root, "blobs", id));
      } catch {}
      st.pendingDelete = st.pendingDelete.filter((x) => x !== id);
    }
    setSyncState(st);

    log(t("Сохраняю данные на Диск…"));
    const payload = await buildModulesPayload(token, root, remoteNorms, log, { version: 1, savedAt: Date.now(), device: s.device || t("устройство"), db: getDB() });
    await uploadFile(token, join(root, "db.json"), new Blob([JSON.stringify(payload)], { type: "application/json" }));
    setSettings({ lastSync: Date.now() });
    log(t("Готово: отправлено файлов {u}, получено {d}", { u: up, d: down }) + (fail ? t(", ошибок {n}", { n: fail }) : ""));
    return { up, down, fail };
  } finally {
    running = false;
  }
}
