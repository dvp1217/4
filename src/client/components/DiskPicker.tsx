import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Cloud, FolderPlus, Folder, HardDrive, Lock, RefreshCw } from "lucide-react";
import { diskInfo, ensureFolder, listDirs } from "../yandex";
import { fmtSize } from "../platform";
import { t } from "../i18n";
import { toast } from "../store";

/**
 * Выбор «своего» Яндекс.Диска: аккаунт, занятость, папка для данных.
 * Можно выбрать любую существующую папку, создать новую или использовать
 * защищённую папку приложения (app:/).
 */
export default function DiskPicker({ token, initial, onPick }: { token: string; initial?: string; onPick: (root: string) => void }) {
  const [info, setInfo] = useState<any>(null);
  const [mode, setMode] = useState<"disk" | "app">(initial?.startsWith("app:") ? "app" : "disk");
  const [path, setPath] = useState("disk:/");
  const [dirs, setDirs] = useState<{ name: string; path: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [newName, setNewName] = useState("");

  const load = useCallback(
    async (p: string) => {
      setBusy(true);
      setErr("");
      try {
        const d = await listDirs(token, p);
        setDirs(d);
        setPath(p);
      } catch (e: any) {
        setErr(e.message || String(e));
      } finally {
        setBusy(false);
      }
    },
    [token]
  );

  useEffect(() => {
    diskInfo(token)
      .then(setInfo)
      .catch((e) => setErr(e.message));
    load("disk:/");
  }, [token, load]);

  const crumbs = path.replace(/^disk:\/?/, "").split("/").filter(Boolean);
  const up = () => load("disk:/" + crumbs.slice(0, -1).join("/"));
  const create = async () => {
    const name = newName.trim().replace(/[\\/]/g, "");
    if (!name) return;
    setBusy(true);
    try {
      const p = path.replace(/\/+$/, "") + "/" + name;
      await ensureFolder(token, p);
      setNewName("");
      await load(p);
      toast(t("Папка создана"));
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e.message }));
    } finally {
      setBusy(false);
    }
  };

  const used = info?.used_space ?? 0;
  const total = info?.total_space ?? 0;
  const login = info?.user?.display_name || info?.user?.login || "";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl border border-sand-200 bg-white p-3">
        <div className="rounded-xl bg-sage-100 p-2.5 text-sage-600"><Cloud size={22} /></div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-sage-900">{login || t("Яндекс.Диск")}</div>
          {total > 0 && (
            <>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand-200">
                <div className="h-full rounded-full bg-sage-500" style={{ width: Math.min(100, (used / total) * 100) + "%" }} />
              </div>
              <div className="mt-0.5 text-[11px] text-stone-500">{t("Занято {a} из {b}", { a: fmtSize(used), b: fmtSize(total) })}</div>
            </>
          )}
        </div>
        <HardDrive size={18} className="shrink-0 text-stone-400" />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          className={"rounded-xl border p-3 text-left text-sm " + (mode === "disk" ? "border-sage-600 bg-sage-50" : "border-sand-300 bg-white hover:bg-sand-50")}
          onClick={() => setMode("disk")}
        >
          <div className="flex items-center gap-2 font-semibold text-sage-900"><Folder size={16} /> {t("Папка на моём Диске")}</div>
          <div className="mt-0.5 text-xs text-stone-500">{t("Любая папка вашего Яндекс.Диска — данные будут лежать в ней")}</div>
        </button>
        <button
          className={"rounded-xl border p-3 text-left text-sm " + (mode === "app" ? "border-sage-600 bg-sage-50" : "border-sand-300 bg-white hover:bg-sand-50")}
          onClick={() => setMode("app")}
        >
          <div className="flex items-center gap-2 font-semibold text-sage-900"><Lock size={16} /> {t("Папка приложения")}</div>
          <div className="mt-0.5 text-xs text-stone-500">{t("Скрытая папка, доступная только этому приложению (нужно право «Доступ к папке приложения»)")}</div>
        </button>
      </div>

      {mode === "disk" ? (
        <div className="rounded-xl border border-sand-200 bg-white">
          <div className="flex flex-wrap items-center gap-1 border-b border-sand-200 px-3 py-2 text-xs text-stone-600">
            <button className="rounded px-1.5 py-0.5 font-medium hover:bg-sand-100" onClick={() => load("disk:/")}>{t("Мой Диск")}</button>
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                <ChevronRight size={12} className="text-stone-400" />
                <button className="rounded px-1.5 py-0.5 hover:bg-sand-100" onClick={() => load("disk:/" + crumbs.slice(0, i + 1).join("/"))}>{c}</button>
              </span>
            ))}
            <button className="ml-auto rounded p-1 text-stone-400 hover:bg-sand-100" title={t("Обновить")} onClick={() => load(path)}>
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto p-2">
            {err && <p className="p-2 text-xs text-rose-700">{err}</p>}
            {!err && !busy && dirs.length === 0 && <p className="p-2 text-xs text-stone-400">{t("Вложенных папок нет")}</p>}
            {crumbs.length > 0 && (
              <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-stone-600 hover:bg-sand-50" onClick={up}>
                <Folder size={15} className="text-stone-400" /> ..
              </button>
            )}
            {dirs.map((d) => (
              <button key={d.path} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-sage-900 hover:bg-sand-50" onClick={() => load(d.path)}>
                <Folder size={15} className="shrink-0 text-sage-500" /> <span className="truncate">{d.name}</span>
                <ChevronRight size={14} className="ml-auto shrink-0 text-stone-300" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-sand-200 p-2">
            <input className="input !w-auto min-w-0 flex-1" placeholder={t("Новая папка…")} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
            <button className="btn btn-sm" disabled={busy || !newName.trim()} onClick={create}><FolderPlus size={14} /> {t("Создать")}</button>
            <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => onPick(path)}>{t("Выбрать эту папку")}</button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-sand-200 bg-white p-3 text-sm text-stone-600">
          {t("Данные будут храниться в служебной папке приложения на вашем Диске (app:/АвторскийНадзор). В файловом интерфейсе Диска она не видна.")}
          <div className="mt-3">
            <button className="btn btn-primary btn-sm" onClick={() => onPick("app:/АвторскийНадзор")}>{t("Использовать папку приложения")}</button>
          </div>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-stone-400">
        {t("Выбранная папка должна совпадать на всех устройствах. Для любой папки нужны права «Чтение всего Диска» и «Запись в любое место на Диске»; для папки приложения — только «Доступ к папке приложения».")}
      </p>
    </div>
  );
}
