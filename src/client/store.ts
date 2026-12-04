import { useEffect, useState, useSyncExternalStore } from "react";
import type { CollName, DB, Settings } from "./types";

/* ---------- IndexedDB ---------- */
let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (!dbp)
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open("avtor-nadzor-db", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("kv");
        r.result.createObjectStore("blobs");
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  return dbp;
}
async function req<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq.result as T);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}

/* ---------- Blobs ---------- */
const blobBus = new Set<(id: string) => void>();
export async function putBlob(id: string, blob: Blob) {
  await req("blobs", "readwrite", (s) => s.put(blob, id));
  blobBus.forEach((f) => f(id));
}
export const getBlob = (id: string) => req<Blob | undefined>("blobs", "readonly", (s) => s.get(id));
export async function hasBlob(id: string) {
  return (await req<number>("blobs", "readonly", (s) => s.count(id))) > 0;
}
export const delBlob = (id: string) => req("blobs", "readwrite", (s) => s.delete(id));
export const allBlobIds = () => req<string[]>("blobs", "readonly", (s) => s.getAllKeys() as IDBRequest<string[]>);

export function useBlobUrl(id?: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let cur: string | null = null;
    let alive = true;
    const load = async () => {
      const b = await getBlob(id);
      if (!alive || !b) return;
      if (cur) URL.revokeObjectURL(cur);
      cur = URL.createObjectURL(b);
      setUrl(cur);
    };
    load();
    const f = (bid: string) => bid === id && load();
    blobBus.add(f);
    return () => {
      alive = false;
      blobBus.delete(f);
      if (cur) URL.revokeObjectURL(cur);
    };
  }, [id]);
  return url;
}

/* ---------- Данные ---------- */
export const emptyDB = (): DB => ({ objects: [], photos: [], docs: [], journal: [], sketches: [] });
let state: DB = emptyDB();
const subs = new Set<() => void>();
let timer: any = null;

function persistNow() {
  clearTimeout(timer);
  timer = null;
  return req("kv", "readwrite", (s) => s.put(state, "db")).catch(() => {});
}
function emit() {
  subs.forEach((f) => f());
  clearTimeout(timer);
  timer = setTimeout(persistNow, 250);
}
export async function initStore() {
  try {
    const saved = await req<DB | undefined>("kv", "readonly", (s) => s.get("db"));
    if (saved) state = { ...emptyDB(), ...saved };
  } catch {}
  subs.forEach((f) => f());
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && timer && persistNow());
}
export const getDB = () => state;
/** Подписка на изменения данных (для отложенной автосинхронизации) */
export function subscribeDB(f: () => void) {
  subs.add(f);
  return () => subs.delete(f);
}
export function useDB() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state
  );
}
export const uid = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

export function save<K extends CollName>(coll: K, rec: DB[K][number]): DB[K][number] {
  const r = { ...rec, updatedAt: Date.now() } as DB[K][number];
  const arr = state[coll] as any[];
  const i = arr.findIndex((x) => x.id === r.id);
  state = { ...state, [coll]: i >= 0 ? arr.map((x, j) => (j === i ? r : x)) : [...arr, r] };
  emit();
  return r;
}
export function replaceDB(db: DB) {
  state = db;
  emit();
}
export function mergeDB(a: DB, b?: DB | null): DB {
  const out = emptyDB();
  (Object.keys(out) as CollName[]).forEach((k) => {
    const m = new Map<string, any>();
    for (const r of [...(a[k] || []), ...((b && b[k]) || [])] as any[]) {
      const o = m.get(r.id);
      if (!o || r.updatedAt > o.updatedAt) m.set(r.id, r);
    }
    (out as any)[k] = [...m.values()];
  });
  return out;
}

export interface SyncState {
  uploaded: Record<string, 1>;
  pendingDelete: string[];
}
export function getSyncState(): SyncState {
  try {
    return { uploaded: {}, pendingDelete: [], ...JSON.parse(localStorage.getItem("an-sync") || "{}") };
  } catch {
    return { uploaded: {}, pendingDelete: [] };
  }
}
export const setSyncState = (s: SyncState) => localStorage.setItem("an-sync", JSON.stringify(s));

async function dropBlob(blobId?: string) {
  if (!blobId) return;
  await delBlob(blobId).catch(() => {});
  const s = getSyncState();
  if (s.uploaded[blobId]) {
    delete s.uploaded[blobId];
    s.pendingDelete.push(blobId);
    setSyncState(s);
  }
}
/** Мягкое удаление (с «надгробием», чтобы удаление синхронизировалось) */
export async function removeRec(coll: CollName, id: string) {
  const now = Date.now();
  const mark = (r: any) => ({ ...r, deleted: true, updatedAt: now });
  const next: DB = { ...state };
  const gone: (string | undefined)[] = [];
  const touch = (c: CollName, pred: (r: any) => boolean) => {
    (next as any)[c] = (state[c] as any[]).map((r) => {
      if (!pred(r) || r.deleted) return r;
      gone.push(r.blobId);
      return mark(r);
    });
  };
  if (coll === "objects") {
    touch("objects", (r) => r.id === id);
    (["photos", "docs", "journal", "sketches"] as CollName[]).forEach((c) => touch(c, (r) => r.objectId === id));
  } else touch(coll, (r) => r.id === id);
  state = next;
  emit();
  for (const b of gone) await dropBlob(b);
}
export const dropBlobPublic = dropBlob;

/* ---------- Настройки (локально, не синхронизируются) ---------- */
const defaults: Settings = {
  token: "",
  clientId: "",
  root: "disk:/АвторскийНадзор",
  device: "",
  auto: true,
  pullDocs: true,
  tips: true,
  ghRepo: "dvp1217/4",
  exeUrl: "",
  apkUrl: "",
  lastSync: 0,
  lang: "ru",
  theme: "light",
  accent: "sage",
  fontScale: 1,
  autoLockMin: 5,
  syncEveryMin: 5,
  syncOnEdit: true,
  autoCheckUpdates: true,
  yaLogin: "",
  yaName: "",
};
let settings: Settings = (() => {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem("an-settings") || "{}") };
  } catch {
    return defaults;
  }
})();
const sSubs = new Set<() => void>();
export const getSettings = () => settings;
export function setSettings(p: Partial<Settings>) {
  settings = { ...settings, ...p };
  localStorage.setItem("an-settings", JSON.stringify(settings));
  sSubs.forEach((f) => f());
}
export function useSettings() {
  return useSyncExternalStore(
    (f) => {
      sSubs.add(f);
      return () => sSubs.delete(f);
    },
    () => settings
  );
}

/* ---------- Уведомления ---------- */
const tSubs = new Set<(m: string) => void>();
export const toast = (m: string) => tSubs.forEach((f) => f(m));
export const onToast = (f: (m: string) => void) => {
  tSubs.add(f);
  return () => tSubs.delete(f);
};
