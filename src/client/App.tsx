import { useEffect, useState } from "react";
import { BookOpen, Building2, Cloud, HelpCircle, Lightbulb, MonitorSmartphone, RefreshCw } from "lucide-react";
import { initStore, setSettings, toast, useSettings } from "./store";
import { captureToken, syncNow } from "./yandex";
import { createSample } from "./sample";
import ObjectsPage from "./components/ObjectsPage";
import ObjectPage from "./components/ObjectPage";
import SyncPage from "./components/SyncPage";
import AppsPage from "./components/AppsPage";
import HelpPage from "./components/HelpPage";
import NormsPanel from "./components/NormsPanel";
import { Toaster } from "./components/ui";

type View = "objects" | "norms" | "sync" | "apps" | "help";
const NAV = [
  { k: "objects", l: "Объекты", i: Building2 },
  { k: "norms", l: "Нормативка", i: BookOpen },
  { k: "sync", l: "Яндекс.Диск", i: Cloud },
  { k: "apps", l: "Приложения", i: MonitorSmartphone },
  { k: "help", l: "Справка", i: HelpCircle },
] as const;

export default function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("objects");
  const [obj, setObj] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const s = useSettings();

  useEffect(() => {
    if (captureToken()) setView("sync");
    initStore().then(() => setReady(true));
  }, []);

  const doSync = async (silent = false) => {
    if (!s.token || syncing) return;
    setSyncing(true);
    try {
      await syncNow(() => {});
      if (!silent) toast("Синхронизировано ✓");
    } catch (e: any) {
      if (!silent) toast("Ошибка синхронизации: " + e.message);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!ready || !s.token || !s.auto) return;
    const t0 = setTimeout(() => doSync(true), 1500);
    const t = setInterval(() => document.visibilityState === "visible" && navigator.onLine && doSync(true), 5 * 60 * 1000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
    // eslint-disable-next-line
  }, [ready, s.token, s.auto]);

  const sample = async () => {
    const id = await createSample();
    setView("objects");
    setObj(id);
    toast("Пример создан — пролистайте вкладки. Удалить объект можно в списке.");
  };
  const go = (v: View) => {
    setView(v);
    setObj(null);
  };

  if (!ready) return <div className="flex h-full items-center justify-center text-sage-600">Загрузка…</div>;

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-sage-700 bg-sage-600 text-white" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
            <Building2 size={18} />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Авторский надзор</div>
            <div className="hidden text-[11px] text-sage-200 sm:block">журнал по СП 246.1325800.2026</div>
          </div>
          <nav className="ml-4 hidden gap-1 sm:flex">
            {NAV.map(({ k, l, i: Icon }) => (
              <button key={k} onClick={() => go(k)} className={"flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm " + (view === k ? "bg-white/20" : "hover:bg-white/10")}>
                <Icon size={16} /> {l}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button title="Подсказки" onClick={() => setSettings({ tips: !s.tips })} className={"rounded-lg p-2 " + (s.tips ? "bg-white/20" : "hover:bg-white/10 opacity-70")}>
              <Lightbulb size={18} />
            </button>
            <button title={s.token ? "Синхронизировать с Яндекс.Диском" : "Яндекс.Диск не подключён"} onClick={() => (s.token ? doSync() : go("sync"))} className="rounded-lg p-2 hover:bg-white/10">
              <RefreshCw size={18} className={syncing ? "animate-spin" : s.token ? "" : "opacity-50"} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-3 pb-24 pt-4 sm:pb-8">
        {view === "objects" && (obj ? <ObjectPage key={obj} id={obj} onBack={() => setObj(null)} /> : <ObjectsPage onOpen={setObj} onSample={sample} />)}
        {view === "norms" && <NormsPanel />}
        {view === "sync" && <SyncPage />}
        {view === "apps" && <AppsPage />}
        {view === "help" && <HelpPage onSample={sample} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-sand-200 bg-white sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {NAV.map(({ k, l, i: Icon }) => (
          <button key={k} onClick={() => go(k)} className={"flex flex-col items-center gap-0.5 py-2 text-[10px] " + (view === k ? "text-sage-700 font-semibold" : "text-stone-500")}>
            <Icon size={20} /> {l}
          </button>
        ))}
      </nav>
      <Toaster />
    </div>
  );
}
