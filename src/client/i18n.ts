/*
 * Интернационализация. Базовый язык — русский: ключи строк совпадают с русским текстом.
 * Русский встроен всегда; английский встроен в сборку; остальные языки скачиваются
 * как языковые пакеты (JSON) и кэшируются на устройстве. Непереведённые строки
 * показываются по-русски.
 */
import { useSyncExternalStore } from "react";
import en from "../../public/lang/en.json";
import { getSettings, setSettings } from "./store";

export interface LangInfo {
  code: string;
  /** название языка по-русски */
  name: string;
  /** самоназвание */
  native: string;
  flag: string;
  builtin?: boolean;
}

export const LANGS: LangInfo[] = [
  { code: "ru", name: "Русский", native: "Русский", flag: "🇷", builtin: true },
  { code: "en", name: "Английский", native: "English", flag: "🇬", builtin: true },
  { code: "uk", name: "Украинский", native: "Українська", flag: "🇺" },
  { code: "be", name: "Белорусский", native: "Беларуская", flag: "🇧" },
  { code: "kk", name: "Казахский", native: "Қазақша", flag: "🇰🇿" },
  { code: "uz", name: "Узбекский", native: "Oʻzbekcha", flag: "🇺" },
  { code: "tr", name: "Турецкий", native: "Türkçe", flag: "🇹🇷" },
  { code: "de", name: "Немецкий", native: "Deutsch", flag: "🇩🇪" },
  { code: "fr", name: "Французский", native: "Français", flag: "🇫" },
  { code: "es", name: "Испанский", native: "Español", flag: "🇪" },
  { code: "zh", name: "Китайский", native: "中文（简体）", flag: "🇨🇳" },
];

const LS_PREFIX = "an-lang-";
const dicts: Record<string, Record<string, string>> = { en: (en as { strings: Record<string, string> }).strings };
let current = "ru";
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Все строки, прошедшие через t() — используются для шаблона перевода */
const seen = new Set<string>();

/** Перевод строки. Ключ — русский текст; {x} — подстановка переменных. */
export function t(s: string, vars?: Record<string, string | number>): string {
  seen.add(s);
  let out = (current !== "ru" && dicts[current]?.[s]) || s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split("{" + k + "}").join(String(v));
  return out;
}

export const getLang = () => current;
export function useLang(): string {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => current
  );
}

export const langInfo = (code: string) => LANGS.find((l) => l.code === code);

/** Установлен ли пакет языка (встроен или скачан) */
export function isLangInstalled(code: string): boolean {
  if (code === "ru" || code === "en") return true;
  try {
    return !!localStorage.getItem(LS_PREFIX + code);
  } catch {
    return false;
  }
}

function readCached(code: string): Record<string, string> | null {
  try {
    const raw = localStorage.getItem(LS_PREFIX + code);
    if (!raw) return null;
    const j = JSON.parse(raw);
    return j && typeof j.strings === "object" ? j.strings : null;
  } catch {
    return null;
  }
}

/** Источники языковых пакетов: свой сервер → GitHub репозитория → CDN-зеркало */
const packUrls = (code: string) => [
  `lang/${code}.json`,
  `https://raw.githubusercontent.com/dvp1217/Avtornadzor/HEAD/public/lang/${code}.json`,
  `https://cdn.jsdelivr.net/gh/dvp1217/Avtornadzor/public/lang/${code}.json`,
];

export interface LangPack {
  code: string;
  name?: string;
  version?: string;
  strings: Record<string, string>;
}

export function validatePack(j: unknown): LangPack {
  const p = j as LangPack;
  if (!p || typeof p !== "object" || typeof p.code !== "string" || !/^[a-z]{2}(-[A-Za-z]+)?$/.test(p.code) || !p.strings || typeof p.strings !== "object")
    throw new Error("Это не языковой пакет (ожидается JSON с полями code и strings)");
  const strings: Record<string, string> = {};
  for (const [k, v] of Object.entries(p.strings)) if (typeof v === "string" && v.trim()) strings[k] = v;
  if (!Object.keys(strings).length) throw new Error("В пакете нет переведённых строк");
  return { code: p.code, name: p.name, version: p.version, strings };
}

/** Скачать языковой пакет и сохранить на устройстве */
export async function downloadLang(code: string): Promise<LangPack> {
  let lastErr: unknown = null;
  for (const url of packUrls(code)) {
    try {
      const r = await fetch(url, { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const pack = validatePack(await r.json());
      localStorage.setItem(LS_PREFIX + pack.code, JSON.stringify({ ...pack, savedAt: Date.now() }));
      dicts[pack.code] = pack.strings;
      emit();
      return pack;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error("Не удалось скачать пакет: " + (lastErr instanceof Error ? lastErr.message : String(lastErr)));
}

/** Установить пакет из файла (для своих переводов) */
export async function importLangFile(file: File): Promise<LangPack> {
  const pack = validatePack(JSON.parse(await file.text()));
  localStorage.setItem(LS_PREFIX + pack.code, JSON.stringify({ ...pack, savedAt: Date.now() }));
  dicts[pack.code] = pack.strings;
  if (!LANGS.some((l) => l.code === pack.code))
    LANGS.push({ code: pack.code, name: pack.name || pack.code, native: pack.name || pack.code, flag: "🌐" });
  emit();
  return pack;
}

export function removeLang(code: string) {
  try {
    localStorage.removeItem(LS_PREFIX + code);
  } catch {}
  delete dicts[code];
  if (current === code) void setLang("ru");
  emit();
}

/** Переключить язык интерфейса (пакет должен быть установлен) */
export async function setLang(code: string): Promise<void> {
  if (code !== "ru" && code !== "en" && !dicts[code]) {
    const cached = readCached(code);
    if (cached) dicts[code] = cached;
    else await downloadLang(code);
  }
  current = code;
  setSettings({ lang: code });
  try {
    document.documentElement.lang = code;
  } catch {}
  emit();
}

/** Вызывается при запуске: восстанавливает выбранный язык */
export async function initI18n(): Promise<void> {
  const code = getSettings().lang || "ru";
  if (code === "ru") return;
  try {
    await setLang(code);
  } catch {
    current = "ru";
    emit();
  }
}

/** Шаблон для переводчиков: все строки интерфейса с пустыми значениями */
export function langTemplate(): Blob {
  const strings: Record<string, string> = {};
  [...seen].sort((a, b) => a.localeCompare(b, "ru")).forEach((k) => (strings[k] = ""));
  const pack = { code: "xx", name: "Название языка", version: "1", base: "ru", strings };
  return new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
}
