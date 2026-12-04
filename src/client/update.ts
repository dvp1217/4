/*
 * Автообновление приложения из релизов текущего репозитория GitHub.
 * Данные пользователя (IndexedDB/localStorage/Яндекс.Диск) не затрагиваются:
 * обновляется только оболочка приложения (EXE/APK/веб-оболочка).
 */
import { registerPlugin } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { APP_REPO, APP_VERSION } from "./version";
import { getSettings } from "./store";
import { isElectron, isNative } from "./platform";
import { syncNow } from "./yandex";
import { saveUpdateBackup } from "./migration";
import { t } from "./i18n";

export interface UpdateInfo {
  version: string;
  tag: string;
  url: string;
  notes: string;
  publishedAt: string;
  exe?: string;
  apk?: string;
  html?: string;
}

interface ApkInstallerPlugin {
  downloadAndInstall(opts: { url: string }): Promise<void>;
}
const ApkInstaller = registerPlugin<ApkInstallerPlugin>("ApkInstaller");

declare global {
  interface Window {
    anDesktop?: {
      yaAuth?: (clientId: string) => Promise<{ token?: string; error?: string }>;
      installUpdate?: (url: string) => Promise<{ ok: boolean }>;
      checkUpdate?: (repo: string) => Promise<any>;
    };
  }
}

/**
 * Начиная с этой версии APK подписывается постоянным ключом. Более ранние сборки
 * подписывались случайным debug-ключом CI, поэтому обновление с них на постоянный
 * ключ требует однократной переустановки (Android не даёт обновить приложение с
 * другой подписью). Чтобы не потерять вход и данные, перед такой переустановкой
 * приложение делает резервную копию (включая вход) в общую папку Documents.
 */
export const STABLE_SIGNING_SINCE = "1.0.6";
/** Требуется ли однократная переустановка при обновлении с текущей (установленной) версии. */
export const needsReinstallToUpdate = () => isNative() && compareVersions(APP_VERSION, STABLE_SIGNING_SINCE) < 0;

const LS_DISMISSED = "an-update-dismissed";
const LS_LAST_CHECK = "an-update-last-check";

export function compareVersions(a: string, b: string): number {
  const pa = String(a).replace(/^v/i, "").split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, "").split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export const currentRepo = () =>
  (getSettings().ghRepo || APP_REPO).trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/+$/, "") || APP_REPO;

/** Последняя версия в репозитории; null — если релизов нет или сеть недоступна. */
export async function fetchLatestUpdate(): Promise<UpdateInfo | null> {
  const repo = currentRepo();
  let j: any;
  if (isElectron() && window.anDesktop?.checkUpdate) {
    // Windows: проверка в главном процессе (надёжнее, чем fetch из file://-рендерера).
    try {
      j = await window.anDesktop.checkUpdate(repo);
    } catch (e: any) {
      if (/404/.test(String(e?.message || e))) return null;
      throw e;
    }
    if (!j) return null;
  } else {
    const r = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-cache",
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("HTTP " + r.status);
    j = await r.json();
  }
  const tag = String(j.tag_name || "");
  const version = tag.replace(/^v/i, "");
  if (!version || compareVersions(version, APP_VERSION) <= 0) return null;
  const assets: any[] = Array.isArray(j.assets) ? j.assets : [];
  const find = (re: RegExp) => assets.find((a) => re.test(String(a.name || "")))?.browser_download_url;
  return {
    version,
    tag,
    url: String(j.html_url || `https://github.com/${repo}/releases/tag/${tag}`),
    notes: String(j.body || "").slice(0, 2000),
    publishedAt: String(j.published_at || ""),
    exe: find(/\.exe$/i),
    apk: find(/\.apk$/i),
    html: find(/\.html$/i),
  };
}

type Listener = (info: UpdateInfo) => void;
const listeners = new Set<Listener>();
export function onUpdateAvailable(cb: Listener): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const emit = (info: UpdateInfo) => listeners.forEach((cb) => cb(info));

export function dismissedVersion(): string {
  try { return localStorage.getItem(LS_DISMISSED) || ""; } catch { return ""; }
}
export function dismissUpdate(version: string) {
  try { localStorage.setItem(LS_DISMISSED, version); } catch {}
}

/**
 * Проверить обновления. force=true — спросить даже если эту версию уже откладывали.
 * Возвращает найденное обновление (или null).
 */
export async function checkForUpdate(opts: { force?: boolean; prompt?: boolean } = {}): Promise<UpdateInfo | null> {
  const { force = false, prompt = true } = opts;
  try { localStorage.setItem(LS_LAST_CHECK, String(Date.now())); } catch {}
  const info = await fetchLatestUpdate();
  if (info && prompt && (force || dismissedVersion() !== info.version)) emit(info);
  return info;
}

/** Запустить обновление на текущей платформе (данные сохраняются). */
export async function installUpdate(info: UpdateInfo, onStage?: (m: string) => void): Promise<void> {
  if (isElectron()) {
    const url = info.exe || info.url;
    if (!window.anDesktop?.installUpdate) throw new Error(t("Обновление недоступно в этой сборке"));
    onStage?.(t("Скачиваю установщик…"));
    await window.anDesktop.installUpdate(url);
    return;
  }
  if (isNative()) {
    const url = info.apk || info.url;
    // Однократная переустановка (переход на постоянную подпись): сохраняем вход и данные.
    if (needsReinstallToUpdate()) {
      try {
        if (getSettings().token) {
          onStage?.(t("Синхронизирую данные с Яндекс.Диском…"));
          await syncNow(() => {});
        }
      } catch {}
      try {
        onStage?.(t("Сохраняю резервную копию со входом…"));
        await saveUpdateBackup();
      } catch {}
      // Скачиваем APK системным загрузчиком в общую папку Download — она переживает
      // удаление приложения (в отличие от кэша). Встроенный установщик здесь не
      // используем: подпись отличается, Android всё равно потребует переустановку.
      onStage?.(t("Скачиваю APK…"));
      await Browser.open({ url });
      return;
    }
    try {
      onStage?.(t("Скачиваю обновление…"));
      await ApkInstaller.downloadAndInstall({ url });
      return;
    } catch (e: any) {
      // запасной вариант — открыть ссылку в браузере (системный загрузчик)
      await Browser.open({ url });
      return;
    }
  }
  // Веб/PWA: открываем страницу релиза (или новую HTML-оболочку)
  window.open(info.html || info.url, "_blank", "noopener");
}
