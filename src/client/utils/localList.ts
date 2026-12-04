import { useSyncExternalStore } from "react";
import { toast } from "../store";
import { t } from "../i18n";

/** Запись списка, хранящегося в localStorage и синхронизируемого между устройствами */
export interface ListRec {
  id: string;
  updatedAt: number;
  /** «надгробие»: удалённая запись остаётся в списке, чтобы удаление дошло до других устройств */
  deleted?: boolean;
}

/**
 * Слияние списков по правилу приложения: для каждой записи побеждает версия,
 * изменённая позже (как mergeDB в store.ts). При равенстве времени выигрывает более «полная» запись.
 */
export function mergeById<T extends ListRec>(a: T[], b: T[], weight: (r: T) => number = () => 0): T[] {
  const m = new Map<string, T>();
  for (const r of [...a, ...b]) {
    const o = m.get(r.id);
    if (!o || r.updatedAt > o.updatedAt || (r.updatedAt === o.updatedAt && weight(r) > weight(o))) m.set(r.id, r);
  }
  return [...m.values()];
}

/** Простое реактивное хранилище списка в localStorage (ключ задаётся снаружи: norms_list, techsolutions_list) */
export function createLocalList<T extends ListRec>(key: string, isValid: (x: any) => boolean) {
  const read = (): T[] => {
    try {
      const a = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(a) ? (a.filter((x) => x && typeof x.id === "string" && isValid(x)) as T[]) : [];
    } catch {
      return [];
    }
  };
  let all: T[] = read();
  const live = () => all.filter((r) => !r.deleted);
  let visible: T[] = live();
  const subs = new Set<() => void>();

  /** Записать весь список. Возвращает false, если браузеру не хватило места в localStorage. */
  const setAll = (next: T[]): boolean => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast(t("Не удалось сохранить: переполнено хранилище устройства. Удалите ненужные документы."));
      return false;
    }
    all = next;
    visible = live();
    subs.forEach((f) => f());
    return true;
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  };
  return {
    key,
    /** Все записи, включая удалённые (для синхронизации и экспорта) */
    getAll: () => all,
    /** Только живые записи */
    get: () => visible,
    setAll,
    subscribe,
    upsert(rec: T): boolean {
      const r = { ...rec, updatedAt: Date.now() };
      const i = all.findIndex((x) => x.id === r.id);
      return setAll(i >= 0 ? all.map((x, j) => (j === i ? r : x)) : [...all, r]);
    },
    /** Мягкое удаление; strip — какие поля очистить в «надгробии» (например, тяжёлый текст) */
    remove(id: string, strip: Partial<T> = {}): boolean {
      return setAll(all.map((x) => (x.id === id ? { ...x, ...strip, deleted: true, updatedAt: Date.now() } : x)));
    },
    /** Хук React: актуальный список живых записей */
    useList: () => useSyncExternalStore(subscribe, () => visible),
  };
}

export interface LocalList<T extends ListRec> {
  getAll: () => T[];
  setAll: (next: T[]) => boolean;
}

/** Применить импортируемые записи: «объединить» (новее побеждает) или «заменить» (локальные, которых нет в файле, удаляются) */
export function applyIncoming<T extends ListRec>(
  list: LocalList<T>,
  incoming: T[],
  mode: "merge" | "replace",
  strip: Partial<T> = {},
  weight?: (r: T) => number
): number {
  const items = incoming.filter((r) => r && typeof r.id === "string");
  if (mode === "merge") {
    list.setAll(mergeById(list.getAll(), items, weight));
    return items.filter((r) => !r.deleted).length;
  }
  const now = Date.now();
  const ids = new Set(items.map((r) => r.id));
  const fresh = items.filter((r) => !r.deleted).map((r) => ({ ...r, updatedAt: now }));
  const gone = list
    .getAll()
    .filter((r) => !ids.has(r.id) && !r.deleted)
    .map((r) => ({ ...r, ...strip, deleted: true, updatedAt: now }));
  const kept = list.getAll().filter((r) => r.deleted && !ids.has(r.id));
  list.setAll([...kept, ...gone, ...fresh]);
  return fresh.length;
}
