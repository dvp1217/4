import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Building2, Cloud, HelpCircle, Lightbulb, Lock, MonitorSmartphone, RefreshCw, Settings } from "lucide-react";
import { getSettings, initStore, setSettings, subscribeDB, toast, useSettings } from "./store";
import { captureToken, syncNow } from "./yandex";
import { hasPin } from "./auth";
import { initI18n, t, useLang } from "./i18n";
import { createSample } from "./sample";
import ObjectsPage from "./components/ObjectsPage";
import ObjectPage from "./components/ObjectPage";
import SyncPage from "./components/SyncPage";
import AppsPage from "./components/AppsPage";
import HelpPage from "./components/HelpPage";
import NormsPanel from "./components/NormsPanel";
import SettingsPage from "./components/SettingsPage";
import AuthScreen, { PinGate } from "./components/AuthScreen";
import UpdateModal from "./components/UpdateModal";
import { checkForUpdate, onUpdateAvailable, type UpdateInfo } from "./update";
import { Toaster } from "./components/ui";

type View = "objects" | "norms" | "sync" | "apps" | "settings" | "help";
const NAV = [
  { k: "objects", l: "Объекты", i: Building2 },
  { k: "norms", l: "Нормативка", i: BookOpen },
  { k: "sync", l: "Яндекс.Диск", i: Cloud },
  { k: "apps", l: "Приложения", i: MonitorSmartphone },
  { k: "settings", l: "Настройки", i: Settings },
  { k: "help", l: "Справка", i: HelpCircle },
] as const;

export default function App() {
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(true);
  const [view, setView] = useState<View>("objects");
  const [obj, setObj] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const syncingRef = useRef(false);
  const lockedRef = useRef(true);
  lockedRef.current = locked;
  const s = useSettings();
  useLang();

  useEffect(() => {
    const captured = captureToken();
    Promise.all([initStore(), initI18n()]).then(() => {
      setReady(true);
      if (captured) toast(t("Яндекс подключён — выберите папку для данных"));
    });
  }, []);

  /* Тема, акцент и масштаб шрифта */
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = s.theme === "dark" || (s.theme === "auto" && mq.matches);
      root.dataset.theme = dark ? "dark" : "light";
      root.dataset.accent = s.accent;
      root.style.fontSize = 16 * (s.fontScale || 1) + "px";
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", dark ? "#151b18" : "#4a6a5d");
    };
    apply();
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, [s.theme, s.accent, s.fontScale]);

  /* Автоблокировка PIN после времени в фоне */
  useEffect(() => {
    if (!s.autoLockMin) return;
    let hiddenAt = 0;
    const f = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > s.autoLockMin * 60_000 && hasPin()) {
        setLocked(true);
        hiddenAt = 0;
      }
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [s.autoLockMin]);

  /* Автообновление: спрашиваем пользователя, данные не трогаем */
  useEffect(() => onUpdateAvailable(setUpdateInfo), []);
  useEffect(() => {
    if (!ready || locked || !s.autoCheckUpdates) return;
    const run = () => { checkForUpdate().catch(() => {}); };
    const t0 = setTimeout(run, 4000);
    const t1 = setInterval(run, 6 * 60 * 60 * 1000);
    return () => { clearTimeout(t0); clearInterval(t1); };
  }, [ready, locked, s.autoCheckUpdates]);

  const doSync = useCallback(async (silent = false) => {
    const st = getSettings();
    if (!st.token || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      await syncNow(() => {});
      if (!silent) toast(t("Синхронизировано ✓"));
    } catch (e: any) {
      if (!silent) toast(t("Ошибка синхронизации: {msg}", { msg: e.message }));
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, []);

  /* Периодическая автосинхронизация */
  useEffect(() => {
    if (!ready || !s.token || !s.auto || locked) return;
    const t0 = setTimeout(() => doSync(true), 1500);
    const every = Math.max(1, s.syncEveryMin || 5) * 60_000;
    const t1 = setInterval(() => document.visibilityState === "visible" && navigator.onLine && doSync(true), every);
    return () => {
      clearTimeout(t0);
      clearInterval(t1);
    };
  }, [ready, s.token, s.auto, s.syncEveryMin, locked, doSync]);

  /* Отправка изменений на Диск через минуту после правок */
  useEffect(() => {
    if (!ready || !s.token || !s.auto || !s.syncOnEdit || locked) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribeDB(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => navigator.onLine && doSync(true), 60_000);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [ready, s.token, s.auto, s.syncOnEdit, locked, doSync]);

  const sample = async () => {
    const id = await createSample();
    setView("objects");
    setObj(id);
    toast(t("Пример создан — пролистайте вкладки. Удалить объект можно в списке."));
  };
  const go = (v: View) => {
    setView(v);
    setObj(null);
  };

  if (!ready) return <div className="flex h-full items-center justify-center text-sage-600">{t("Загрузка…")}</div>;

  /* Вход: Яндекс → выбор Диска → PIN; далее — только PIN */
  if (!s.token || !hasPin())
    return (
      <>
        <AuthScreen onReady={() => setLocked(false)} />
        <Toaster />
      </>
    );
  if (locked)
    return (
      <>
        <PinGate onUnlock={() => setLocked(false)} />
        <Toaster />
      </>
    );

  return (
    <div key={s.lang} className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-sage-700 bg-sage-600 text-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
            <Building2 size={18} />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">{t("Авторский надзор")}</div>
            <div className="hidden text-[11px] text-sage-200 sm:block">{t("журнал по СП 246.1325800.2026")}</div>
          </div>
          <nav className="ml-4 hidden gap-1 sm:flex">
            {NAV.map(({ k, l, i: Icon }) => (
              <button key={k} onClick={() => go(k)} className={"flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm " + (view === k ? "bg-white/20" : "hover:bg-white/10")}>
                <Icon size={16} /> {t(l)}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button title={t("Подсказки")} onClick={() => setSettings({ tips: !s.tips })} className={"rounded-lg p-2 " + (s.tips ? "bg-white/20" : "hover:bg-white/10 opacity-70")}>
              <Lightbulb size={18} />
            </button>
            <button title={t("Синхронизировать с Яндекс.Диском")} onClick={() => doSync()} className="rounded-lg p-2 hover:bg-white/10">
              <RefreshCw size={18} className={syncing ? "animate-spin" : ""} />
            </button>
            <button title={t("Заблокировать приложение")} onClick={() => setLocked(true)} className="rounded-lg p-2 hover:bg-white/10">
              <Lock size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-3 pb-24 pt-4 sm:pb-8">
        {view === "objects" && (obj ? <ObjectPage key={obj} id={obj} onBack={() => setObj(null)} /> : <ObjectsPage onOpen={setObj} onSample={sample} />)}
        {view === "norms" && <NormsPanel />}
        {view === "sync" && <SyncPage />}
        {view === "apps" && <AppsPage />}
        {view === "settings" && <SettingsPage onLock={() => setLocked(true)} />}
        {view === "help" && <HelpPage onSample={sample} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-sand-200 bg-white sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {NAV.map(({ k, l, i: Icon }) => (
          <button key={k} onClick={() => go(k)} className={"flex flex-col items-center gap-0.5 py-2 text-[10px] " + (view === k ? "text-sage-700 font-semibold" : "text-stone-500")}>
            <Icon size={20} /> {t(l)}
          </button>
        ))}
      </nav>
      {updateInfo && <UpdateModal info={updateInfo} onClose={() => setUpdateInfo(null)} />}
      <Toaster />
    </div>
  );
}
