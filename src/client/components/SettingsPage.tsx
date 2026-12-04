import { useEffect, useRef, useState } from "react";
import { Check, Database, Download, Eraser, Globe, Info, KeyRound, Languages, Lock, Palette, RefreshCw, ShieldCheck, Trash2, TriangleAlert, Type, Upload } from "lucide-react";
import { setSettings, toast, useSettings } from "../store";
import { clearPin, hasPin, setPin, signOut, validPin, verifyPin } from "../auth";
import { LANGS, downloadLang, getLang, importLangFile, isLangInstalled, langTemplate, removeLang, setLang, t, useLang } from "../i18n";
import { backupAll, clearCachedBlobs, restoreBackup, storageInfo, wipeLocalData } from "../backup";
import { fmtSize, safeName, saveFile, today } from "../platform";
import { Field, Modal, Section, TextField } from "./ui";
import { APP_VERSION } from "../version";
import { checkForUpdate, currentRepo, type UpdateInfo } from "../update";

const ACCENTS: { k: string; l: string; c: string }[] = [
  { k: "sage", l: "Полынь", c: "#4a6a5d" },
  { k: "blue", l: "Синева", c: "#3b5b8c" },
  { k: "graphite", l: "Графит", c: "#4b5563" },
  { k: "terra", l: "Терракота", c: "#9a5b3c" },
  { k: "violet", l: "Сирень", c: "#6d5a9c" },
];

export default function SettingsPage({ onLock }: { onLock: () => void }) {
  const s = useSettings();
  const lang = useLang();
  const [pinModal, setPinModal] = useState(false);
  const [resetModal, setResetModal] = useState(false);
  const [wipeModal, setWipeModal] = useState(false);
  const [restore, setRestore] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [dl, setDl] = useState("");
  const [storage, setStorage] = useState<{ usage: number; quota: number; blobs: number } | null>(null);
  const [upd, setUpd] = useState<UpdateInfo | null | "none" | "err">(null);
  const [updErr, setUpdErr] = useState("");
  const langFileRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    storageInfo().then(setStorage);
  }, [busy]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e?.message || e }));
    } finally {
      setBusy("");
    }
  };

  const checkUpdate = async () => {
    setUpd(null);
    setUpdErr("");
    try {
      const info = await checkForUpdate({ force: true, prompt: true });
      setUpd(info || "none");
    } catch (e: any) {
      setUpd("err");
      setUpdErr(String(e?.message || e || ""));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* ---------- Внешний вид ---------- */}
      <Section title={t("Внешний вид")} hint={t("Оформление применяется сразу и сохраняется на этом устройстве.")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Тема")}>
            <select className="input" value={s.theme} onChange={(e) => setSettings({ theme: e.target.value as any })}>
              <option value="light">{t("Светлая")}</option>
              <option value="dark">{t("Тёмная")}</option>
              <option value="auto">{t("Как в системе")}</option>
            </select>
          </Field>
          <Field label={t("Размер шрифта")}>
            <select className="input" value={String(s.fontScale)} onChange={(e) => setSettings({ fontScale: Number(e.target.value) })}>
              <option value="0.9">{t("Мелкий")}</option>
              <option value="1">{t("Обычный")}</option>
              <option value="1.15">{t("Крупный")}</option>
              <option value="1.3">{t("Очень крупный")}</option>
            </select>
          </Field>
        </div>
        <div className="mt-3">
          <div className="label"><Palette size={13} /> {t("Акцентный цвет")}</div>
          <div className="flex flex-wrap gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.k}
                onClick={() => setSettings({ accent: a.k as any })}
                className={"flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm " + (s.accent === a.k ? "border-sage-600 bg-sage-50 font-semibold text-sage-900" : "border-sand-300 bg-white text-stone-600 hover:bg-sand-50")}
              >
                <span className="h-4 w-4 rounded-full" style={{ background: a.c }} />
                {t(a.l)}
                {s.accent === a.k && <Check size={14} />}
              </button>
            ))}
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" className="accent-[var(--accent)]" checked={s.tips} onChange={(e) => setSettings({ tips: e.target.checked })} />
          {t("Показывать подсказки в разделах")}
        </label>
      </Section>

      {/* ---------- Язык ---------- */}
      <Section title={t("Язык интерфейса")} hint={t("Русский — основной и встроен всегда. Остальные языки (включая английский) скачиваются одним файлом и потом работают офлайн. Непереведённые строки показываются по-русски.")}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Globe size={16} className="text-sage-600" />
          <select className="input !w-auto" value={lang} onChange={(e) => run("lang", () => setLang(e.target.value))}>
            {LANGS.filter((l) => isLangInstalled(l.code)).map((l) => (
              <option key={l.code} value={l.code}>{l.native}</option>
            ))}
          </select>
          <span className="text-xs text-stone-500">{t("Текущий язык: {l}", { l: LANGS.find((l) => l.code === lang)?.name || lang })}</span>
        </div>
        <div className="space-y-1.5">
          {LANGS.map((l) => {
            const inst = isLangInstalled(l.code);
            return (
              <div key={l.code} className="flex items-center gap-2 rounded-lg border border-sand-200 bg-white px-3 py-2">
                <span className="text-base leading-none">{l.flag}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-sage-900">{l.native}</div>
                  <div className="text-[11px] text-stone-500">{l.name}</div>
                </div>
                {l.builtin ? (
                  <span className="chip bg-sage-100 text-sage-700">{t("встроен")}</span>
                ) : inst ? (
                  <>
                    <span className="chip bg-emerald-100 text-emerald-800">{t("установлен")}</span>
                    <button className="btn btn-sm" title={t("Обновить пакет")} disabled={dl === l.code} onClick={() => run("dl", async () => { setDl(l.code); try { await downloadLang(l.code); toast(t("Языковой пакет обновлён")); if (lang === l.code) await setLang(l.code); } finally { setDl(""); } })}>
                      <RefreshCw size={13} className={dl === l.code ? "animate-spin" : ""} />
                    </button>
                    <button className="btn btn-danger btn-sm" title={t("Удалить пакет")} onClick={() => { removeLang(l.code); toast(t("Пакет удалён")); }}><Trash2 size={13} /></button>
                  </>
                ) : (
                  <button className="btn btn-soft btn-sm" disabled={dl === l.code} onClick={() => run("dl", async () => { setDl(l.code); try { await downloadLang(l.code); toast(t("Языковой пакет скачан")); } finally { setDl(""); } })}>
                    <Download size={13} className={dl === l.code ? "animate-spin" : ""} /> {t("Скачать")}
                  </button>
                )}
                {inst && lang !== l.code && (
                  <button className="btn btn-primary btn-sm" onClick={() => run("lang", () => setLang(l.code))}>{t("Включить")}</button>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <input ref={langFileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run("import", async () => { const p = await importLangFile(f); toast(t("Пакет «{n}» установлен", { n: p.name || p.code })); }); }} />
          <button className="btn btn-sm" onClick={() => langFileRef.current?.click()}><Upload size={14} /> {t("Установить пакет из файла")}</button>
          <button className="btn btn-sm" onClick={() => saveFile("lang-template-ru.json", langTemplate())}><Languages size={14} /> {t("Шаблон для перевода")}</button>
        </div>
        <p className="mt-2 text-[11px] text-stone-400">{t("Пакеты скачиваются из репозитория приложения (GitHub). Свой перевод: скачайте шаблон, заполните значения и установите файл.")}</p>
      </Section>

      {/* ---------- Безопасность ---------- */}
      <Section title={t("Безопасность и вход")} hint={t("Вход в приложение защищён 4-значным PIN-кодом. PIN хранится на устройстве в виде хеша; сброс возможен только через повторную авторизацию в Яндексе.")}>
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-sand-50 px-3 py-2 text-sm text-stone-700">
          <ShieldCheck size={16} className="shrink-0 text-emerald-600" />
          <span className="min-w-0 flex-1 truncate">{s.yaName || s.yaLogin ? t("Аккаунт Яндекса: {a}", { a: s.yaName || s.yaLogin }) : t("Аккаунт Яндекса подключён")}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Автоблокировка")}>
            <select className="input" value={String(s.autoLockMin)} onChange={(e) => setSettings({ autoLockMin: Number(e.target.value) })}>
              <option value="0">{t("Выключена")}</option>
              <option value="1">{t("Через 1 минуту в фоне")}</option>
              <option value="5">{t("Через 5 минут в фоне")}</option>
              <option value="15">{t("Через 15 минут в фоне")}</option>
              <option value="60">{t("Через час в фоне")}</option>
            </select>
          </Field>
          <div className="flex items-end gap-2">
            <button className="btn" onClick={() => setPinModal(true)}><KeyRound size={15} /> {hasPin() ? t("Сменить PIN-код") : t("Установить PIN-код")}</button>
            <button className="btn" onClick={onLock}><Lock size={15} /> {t("Заблокировать")}</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-danger btn-sm" onClick={() => setResetModal(true)}>{t("Сбросить PIN и выйти из Яндекса")}</button>
        </div>
        <p className="mt-2 text-[11px] text-stone-400">{t("После сброса потребуется заново войти через Яндекс и задать новый PIN. Данные не удаляются.")}</p>
      </Section>

      {/* ---------- Данные ---------- */}
      <Section title={t("Данные и память")} hint={t("Полная копия включает все объекты, журнал, нормативы, фото и файлы одним ZIP-архивом.")}>
        {storage && (
          <div className="mb-3 rounded-lg bg-sand-50 px-3 py-2 text-xs text-stone-600">
            <div className="flex items-center gap-2"><Database size={14} className="text-sage-600" /> {t("Занято на устройстве: {a} · файлов в памяти: {n}", { a: fmtSize(storage.usage), n: storage.blobs })}{storage.quota > 0 && ` · ${t("доступно")}: ${fmtSize(storage.quota)}`}</div>
            {storage.quota > 0 && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sand-200">
                <div className="h-full rounded-full bg-sage-500" style={{ width: Math.min(100, (storage.usage / storage.quota) * 100) + "%" }} />
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!!busy} onClick={() => run(t("Создание копии"), async () => { saveFile(`Резервная_копия_АН_${today()}.zip`, await backupAll(setBusy)); toast(t("Резервная копия сохранена")); })}>
            <Download size={15} /> {t("Создать резервную копию")}
          </button>
          <input ref={restoreRef} type="file" accept=".zip" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setRestore(f); }} />
          <button className="btn" disabled={!!busy} onClick={() => restoreRef.current?.click()}><Upload size={15} /> {t("Восстановить из копии")}</button>
          <button className="btn" disabled={!!busy} title={t("Удаляет локальные копии файлов, уже отправленных на Яндекс.Диск. При открытии они скачаются снова.")} onClick={() => run(t("Очистка"), async () => { const r = await clearCachedBlobs(); toast(t("Освобождено {a} (файлов: {n})", { a: fmtSize(r.bytes), n: r.n })); })}>
            <Eraser size={15} /> {t("Очистить кэш файлов")}
          </button>
          <button className="btn btn-danger" disabled={!!busy} onClick={() => setWipeModal(true)}><Trash2 size={15} /> {t("Удалить все данные с устройства")}</button>
        </div>
        {busy && <p className="mt-2 text-xs text-stone-500">⏳ {busy}…</p>}
        <p className="mt-2 text-[11px] text-stone-400">{t("Копия с Яндекс.Диска хранится в папке синхронизации (db.json + blobs). Резервный ZIP — дополнительная защита: храните его в надёжном месте.")}</p>
      </Section>

      {/* ---------- О приложении ---------- */}
      <Section title={t("О приложении")}>
        <div className="flex flex-wrap items-center gap-3 text-sm text-stone-700">
          <Info size={16} className="text-sage-600" />
          <span>{t("Авторский надзор")} · {t("версия")} <b>{APP_VERSION}</b></span>
          <button className="btn btn-sm" onClick={checkUpdate}><RefreshCw size={13} /> {t("Проверить обновления")}</button>
        </div>
        {upd === "none" && <p className="mt-2 text-sm text-emerald-700">{t("У вас последняя версия")}</p>}
        {upd === "err" && <p className="mt-2 text-sm text-amber-700">{t("Не удалось проверить обновления (нет связи или релизов)")}{updErr ? ` — ${updErr}` : ""}</p>}
        {upd && typeof upd === "object" && (
          <p className="mt-2 text-sm text-sage-800">
            {t("Доступна версия {v}", { v: upd.tag })} — <a className="font-medium underline" href={upd.url} target="_blank" rel="noreferrer">{t("скачать")}</a>
          </p>
        )}
        <label className="mt-3 flex items-center gap-2 text-sm text-stone-700">
          <input type="checkbox" className="accent-[var(--accent)]" checked={s.autoCheckUpdates} onChange={(e) => setSettings({ autoCheckUpdates: e.target.checked })} />
          {t("Проверять обновления автоматически при запуске")}
        </label>
        <p className="mt-1 text-[11px] text-stone-400">{t("При выходе новой версии приложение спросит разрешение на обновление. Объекты, журнал, фото и настройки сохраняются.")}</p>
        <p className="mt-2 text-xs text-stone-500">
          <a className="underline" href={`https://github.com/${currentRepo()}/releases`} target="_blank" rel="noreferrer">{t("Страница релизов (EXE, APK, справка)")}</a>
          {" · "}
          <a className="underline" href={`https://github.com/${currentRepo()}`} target="_blank" rel="noreferrer">{t("Исходный код")}</a>
        </p>
      </Section>

      {pinModal && <PinChangeModal onClose={() => setPinModal(false)} />}
      {resetModal && (
        <Modal title={t("Сброс PIN-кода")} onClose={() => setResetModal(false)} footer={<><button className="btn" onClick={() => setResetModal(false)}>{t("Отмена")}</button><button className="btn btn-danger" onClick={() => { signOut(); setResetModal(false); }}>{t("Сбросить и выйти")}</button></>}>
          <div className="flex gap-3 text-sm text-stone-700">
            <TriangleAlert size={20} className="shrink-0 text-amber-600" />
            <p>{t("PIN-код будет удалён, вход в аккаунт Яндекса — завершён. Все данные останутся на устройстве. Для входа заново потребуется авторизация в Яндексе, затем вы зададите новый PIN.")}</p>
          </div>
        </Modal>
      )}
      {wipeModal && (
        <Modal title={t("Удаление всех данных")} onClose={() => setWipeModal(false)} footer={<><button className="btn" onClick={() => setWipeModal(false)}>{t("Отмена")}</button><button className="btn btn-danger" onClick={() => run(t("Удаление"), async () => { await wipeLocalData(); setWipeModal(false); toast(t("Локальные данные удалены")); })}>{t("Удалить всё")}</button></>}>
          <div className="flex gap-3 text-sm text-stone-700">
            <TriangleAlert size={20} className="shrink-0 text-rose-600" />
            <p>{t("С этого устройства будут удалены все объекты, журнал, фото, файлы и нормативы. Копия на Яндекс.Диске не затрагивается — после следующей синхронизации данные вернутся. Сначала сделайте резервную копию, если она нужна.")}</p>
          </div>
        </Modal>
      )}
      {restore && <RestoreModal file={restore} onClose={() => setRestore(null)} run={run} />}
    </div>
  );
}

function PinChangeModal({ onClose }: { onClose: () => void }) {
  const had = hasPin();
  const [old, setOld] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setErr("");
    if (had && !(await verifyPin(old))) return setErr(t("Текущий PIN неверен"));
    if (!validPin(a)) return setErr(t("PIN должен состоять из 4 цифр"));
    if (a !== b) return setErr(t("Коды не совпадают"));
    setBusy(true);
    try {
      await setPin(a);
      toast(t("PIN-код изменён"));
      onClose();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const pinInput = (v: string, set: (s: string) => void, label: string) => (
    <TextField label={label} type="password" value={v} onChange={(x) => set(x.replace(/\D/g, "").slice(0, 4))} placeholder="••••" />
  );
  return (
    <Modal title={had ? t("Смена PIN-кода") : t("Установка PIN-кода")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Отмена")}</button><button className="btn btn-primary" disabled={busy} onClick={submit}>{t("Сохранить")}</button></>}>
      <div className="grid gap-3">
        {had && pinInput(old, setOld, t("Текущий PIN"))}
        {pinInput(a, setA, t("Новый PIN (4 цифры)"))}
        {pinInput(b, setB, t("Повторите новый PIN"))}
        {err && <p className="text-sm text-rose-700">{err}</p>}
      </div>
    </Modal>
  );
}

function RestoreModal({ file, onClose, run }: { file: File; onClose: () => void; run: (l: string, fn: () => Promise<void>) => Promise<void> }) {
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [withSession, setWithSession] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <Modal title={t("Восстановление из копии")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Отмена")}</button><button className="btn btn-primary" onClick={() => run(t("Восстановление"), async () => { const r = await restoreBackup(file, mode, setMsg, withSession); toast(t("Восстановлено: объектов {o}, файлов {f}, нормативов {n}", { o: r.objects, f: r.files, n: r.norms })); onClose(); })}>{t("Восстановить")}</button></>}>
      <p className="mb-3 text-sm text-stone-600">{safeName(file.name)} · {fmtSize(file.size)}</p>
      <div className="space-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="radio" name="rmode" checked={mode === "merge"} onChange={() => setMode("merge")} /> {t("Объединить с текущими данными (новее побеждает)")}</label>
        <label className="flex items-center gap-2"><input type="radio" name="rmode" checked={mode === "replace"} onChange={() => setMode("replace")} /> {t("Заменить данные целиком")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--accent)]" checked={withSession} onChange={(e) => setWithSession(e.target.checked)} /> {t("Восстановить также вход (токен Яндекса и PIN), если он есть в копии")}</label>
      </div>
      {msg && <p className="mt-3 text-xs text-stone-500">⏳ {msg}…</p>}
    </Modal>
  );
}

export { clearPin };
