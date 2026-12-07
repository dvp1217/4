import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, Copy, Delete, KeyRound, LogIn, ShieldCheck, TriangleAlert } from "lucide-react";
import { acceptToken, clearPin, hasPin, lockUntil, onAndroidOAuth, redirectUriForPlatform, setPin, signOut, startOAuth, validPin, verifyPin } from "../auth";
import { getSettings, setSettings, toast, useSettings } from "../store";
import { diskInfo } from "../yandex";
import { isAndroid, isElectron, isNative } from "../platform";
import { LANGS, isLangInstalled, setLang, t, useLang } from "../i18n";
import { Modal } from "./ui";
import DiskPicker from "./DiskPicker";
import { APP_VERSION } from "../version";
import { restoreBackup } from "../backup";
import { findUpdateBackup, removeUpdateBackup, restoreUpdateBackup } from "../migration";
import { ArchiveRestore } from "lucide-react";

/* ---------- Общая шапка экранов входа ---------- */
function AuthShell({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-[var(--app-bg)] px-3 py-8" style={{ paddingTop: "calc(env(safe-area-inset-top) + 2rem)", paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)" }}>
      <div className="w-full max-w-md">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-sage-600 text-white shadow-lg"><Building2 size={32} /></div>
          <h1 className="text-xl font-bold text-sage-900">{t("Авторский надзор")}</h1>
          <p className="mt-0.5 text-xs text-stone-500">{sub || t("Журнал по СП 246.1325800.2026 · фотографии · ПСД · Яндекс.Диск")}</p>
        </div>
        <div className="card p-4 sm:p-5">{children}</div>
        <p className="mt-4 text-center text-[11px] text-stone-400">{t("Версия {v} · данные хранятся на вашем устройстве и вашем Яндекс.Диске", { v: APP_VERSION })}</p>
      </div>
    </div>
  );
}

/* ---------- Клавиатура PIN ---------- */
function PinPad({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const press = useCallback(
    (d: string) => {
      if (disabled) return;
      if (d === "del") onChange(value.slice(0, -1));
      else if (value.length < 4) onChange(value + d);
    },
    [value, onChange, disabled]
  );
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [press]);
  const Key = ({ d, children }: { d: string; children?: React.ReactNode }) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => press(d)}
      className="flex h-14 items-center justify-center rounded-xl border border-sand-200 bg-white text-xl font-semibold text-sage-900 shadow-sm transition hover:bg-sand-50 active:scale-95 disabled:opacity-40 sm:h-16"
    >
      {children ?? d}
    </button>
  );
  return (
    <div className="mx-auto grid max-w-64 grid-cols-3 gap-2">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => <Key key={d} d={d} />)}
      <div />
      <Key d="0" />
      <Key d="del"><Delete size={22} /></Key>
    </div>
  );
}

const Dots = ({ n, error }: { n: number; error?: boolean }) => (
  <div className={"mb-5 flex justify-center gap-3 " + (error ? "animate-pulse" : "")}>
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className={"h-3.5 w-3.5 rounded-full border-2 transition " + (error ? "border-rose-500 bg-rose-500" : i < n ? "border-sage-600 bg-sage-600" : "border-sand-300 bg-transparent")} />
    ))}
  </div>
);

/* ---------- Установка PIN (после авторизации в Яндексе) ---------- */
export function PinSetup({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState<1 | 2>(1);
  const [pin, setPinVal] = useState("");
  const [first, setFirst] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const change = async (v: string) => {
    setErr("");
    setPinVal(v);
    if (v.length < 4) return;
    if (stage === 1) {
      setFirst(v);
      setPinVal("");
      setStage(2);
      return;
    }
    if (v !== first) {
      setErr(t("Коды не совпадают — попробуйте ещё раз"));
      setPinVal("");
      setFirst("");
      setStage(1);
      return;
    }
    setBusy(true);
    try {
      await setPin(v);
      toast(t("PIN-код установлен"));
      onDone();
    } catch (e: any) {
      setErr(e.message);
      setPinVal("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell sub={t("Защитите вход в приложение")}>
      <div className="mb-4 text-center">
        <div className="mb-1 flex items-center justify-center gap-2 font-semibold text-sage-900"><KeyRound size={18} /> {stage === 1 ? t("Придумайте PIN-код") : t("Повторите PIN-код")}</div>
        <p className="text-xs text-stone-500">{t("4 цифры. Код будет запрашиваться при каждом запуске приложения.")}</p>
      </div>
      <Dots n={pin.length} error={!!err} />
      {err && <p className="mb-3 text-center text-sm text-rose-700">{err}</p>}
      <PinPad value={pin} onChange={change} disabled={busy} />
      {stage === 2 && (
        <button className="mt-4 w-full text-center text-xs text-stone-500 underline" onClick={() => { setStage(1); setPinVal(""); setFirst(""); }}>
          {t("Ввести заново")}
        </button>
      )}
    </AuthShell>
  );
}

/* ---------- Экран блокировки: вход по PIN ---------- */
export function PinGate({ onUnlock }: { onUnlock: () => void }) {
  const s = useSettings();
  const [pin, setPinVal] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (!wait) return;
    const t1 = setInterval(() => setWait((w) => (w > Date.now() ? w : 0)), 500);
    return () => clearInterval(t1);
  }, [wait]);

  const change = async (v: string) => {
    setErr("");
    setPinVal(v);
    if (v.length < 4 || busy) return;
    const until = lockUntil();
    if (until) {
      setWait(until);
      setPinVal("");
      return;
    }
    setBusy(true);
    const ok = await verifyPin(v);
    setBusy(false);
    if (ok) {
      onUnlock();
    } else {
      const u = lockUntil();
      if (u) setWait(u);
      setErr(t("Неверный PIN-код"));
      setPinVal("");
    }
  };

  const doReset = () => {
    signOut();
    setReset(false);
    toast(t("PIN сброшен. Войдите через Яндекс ещё раз — данные сохранятся."));
  };

  return (
    <AuthShell sub={s.yaName || s.yaLogin ? t("Аккаунт: {a}", { a: s.yaName || s.yaLogin }) : undefined}>
      <div className="mb-4 text-center">
        <div className="mb-1 font-semibold text-sage-900">{t("Введите PIN-код")}</div>
        <p className="text-xs text-stone-500">{t("Вход в приложение")}</p>
      </div>
      <Dots n={pin.length} error={!!err} />
      {err && <p className="mb-3 text-center text-sm text-rose-700">{err}</p>}
      {wait > 0 && <p className="mb-3 text-center text-sm text-amber-700">{t("Слишком много попыток. Подождите {n} с.", { n: Math.max(1, Math.ceil((wait - Date.now()) / 1000)) })}</p>}
      <PinPad value={pin} onChange={change} disabled={busy || wait > Date.now()} />
      <button className="mt-5 w-full text-center text-xs text-stone-500 underline" onClick={() => setReset(true)}>
        {t("Забыли PIN-код?")}
      </button>
      {reset && (
        <Modal
          title={t("Сброс PIN-кода")}
          onClose={() => setReset(false)}
          footer={
            <>
              <button className="btn" onClick={() => setReset(false)}>{t("Отмена")}</button>
              <button className="btn btn-danger" onClick={doReset}>{t("Сбросить и войти через Яндекс")}</button>
            </>
          }
        >
          <div className="flex gap-3 text-sm text-stone-700">
            <TriangleAlert size={20} className="shrink-0 text-amber-600" />
            <p>{t("PIN-код можно сбросить только через повторную авторизацию в Яндексе. Объекты, журнал и файлы останутся на устройстве; после входа вы зададите новый PIN.")}</p>
          </div>
        </Modal>
      )}
    </AuthShell>
  );
}

/* ---------- Первый вход: Яндекс → выбор Диска → PIN ---------- */
export default function AuthScreen({ onReady }: { onReady: () => void }) {
  const s = useSettings();
  useLang();
  const [step, setStep] = useState<"welcome" | "disk" | "pin">(s.token ? (hasPin() ? "pin" : "disk") : "welcome");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [manual, setManual] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const redirect = redirectUriForPlatform();
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  /* Восстановление входа и данных из резервной копии (после переустановки). */
  const restoreRef = useRef<HTMLInputElement>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [updateBackup, setUpdateBackup] = useState(false);
  useEffect(() => {
    if (isNative()) findUpdateBackup().then((v) => mounted.current && setUpdateBackup(v)).catch(() => {});
  }, []);
  const doRestoreFile = async (file: File) => {
    setRestoreBusy(true);
    setErr("");
    try {
      await restoreBackup(file, "merge", undefined, true);
      toast(t("Восстановлено. Введите PIN-код для входа."));
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      if (mounted.current) setRestoreBusy(false);
    }
  };
  const doRestoreUpdate = async () => {
    setRestoreBusy(true);
    setErr("");
    try {
      await restoreUpdateBackup();
      await removeUpdateBackup();
      toast(t("Восстановлено. Введите PIN-код для входа."));
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      if (mounted.current) setRestoreBusy(false);
    }
  };

  // возврат из браузера Яндекса на Android
  useEffect(
    () =>
      onAndroidOAuth((r) => {
        if (r.error) setErr(r.error);
        else if (r.token) {
          acceptToken(r.token);
          setStep("disk");
        }
      }),
    []
  );

  // если токен уже есть (возврат по redirect в браузере) — сохраняем данные аккаунта
  useEffect(() => {
    if (step === "disk" && s.token)
      diskInfo(s.token)
        .then((r) => acceptToken(s.token, r?.user))
        .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, s.token]);

  const login = async () => {
    setErr("");
    setBusy(true);
    try {
      const token = await startOAuth(s.clientId);
      if (token) {
        acceptToken(token);
        setStep("disk");
      }
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const acceptManual = async () => {
    setErr("");
    const tok = tokenInput.trim();
    if (!tok) return;
    setBusy(true);
    try {
      const r = await diskInfo(tok);
      acceptToken(tok, r?.user);
      setTokenInput("");
      setStep("disk");
    } catch (e: any) {
      setErr(t("Токен не принят: {msg}", { msg: e.message }));
    } finally {
      setBusy(false);
    }
  };

  const installed = LANGS.filter((l) => isLangInstalled(l.code));

  if (step === "pin") return <PinSetup onDone={onReady} />;

  if (step === "disk")
    return (
      <AuthShell sub={t("Шаг 2 из 3 — выберите свой Яндекс.Диск")}>
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-sage-900"><ShieldCheck size={17} className="text-emerald-600" /> {t("Яндекс подключён")}</div>
        <DiskPicker
          token={s.token}
          initial={s.root}
          onPick={(root) => {
            setSettings({ root });
            setStep("pin");
          }}
        />
        <button className="mt-3 w-full text-center text-xs text-stone-500 underline" onClick={() => { signOut(); setStep("welcome"); }}>
          {t("Войти под другим аккаунтом")}
        </button>
      </AuthShell>
    );

  return (
    <AuthShell sub={t("Шаг 1 из 3 — вход через Яндекс")}>
      {installed.length > 1 && (
        <div className="mb-4 flex items-center justify-center gap-2 text-xs text-stone-500">
          {t("Язык")}:
          <select className="input !w-auto !py-1 text-xs" value={s.lang} onChange={(e) => setLang(e.target.value)}>
            {installed.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
        </div>
      )}
      <input ref={restoreRef} type="file" accept=".zip,application/zip" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) doRestoreFile(f); }} />
      {updateBackup && (
        <div className="mb-4 rounded-xl border border-sage-300 bg-sage-50 p-3">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-sage-900"><ArchiveRestore size={16} /> {t("Найдена резервная копия после обновления")}</div>
          <p className="mb-2 text-xs text-stone-600">{t("Восстановите вход, PIN и все данные из копии, сохранённой перед переустановкой.")}</p>
          <button className="btn btn-primary btn-sm w-full" disabled={restoreBusy} onClick={doRestoreUpdate}>
            {restoreBusy ? t("Восстанавливаю…") : t("Восстановить вход и данные")}
          </button>
        </div>
      )}
      <p className="mb-4 text-sm leading-relaxed text-stone-600">
        {t("Приложение хранит журнал и файлы на вашем Яндекс.Диске. Войдите через Яндекс, выберите папку для данных и задайте PIN-код для быстрых последующих входов.")}
      </p>
      <label className="label">{t("ID приложения (client_id)")}</label>
      <input className="input mb-3" value={s.clientId} onChange={(e) => setSettings({ clientId: e.target.value.trim() })} placeholder="a1b2c3d4e5f6…" autoComplete="off" />
      {err && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      <button className="btn btn-primary btn-lg w-full" disabled={busy || !s.clientId} onClick={login}>
        <LogIn size={18} /> {busy ? t("Открываю Яндекс…") : t("Войти через Яндекс")}
      </button>
      {!s.clientId && <p className="mt-2 text-center text-xs text-stone-400">{t("Сначала укажите ID приложения — как его получить, раскройте ниже")}</p>}

      <button className="mt-4 flex w-full items-center justify-center gap-1 text-xs font-medium text-sage-700" onClick={() => setShowHelp(!showHelp)}>
        <ChevronDown size={14} className={showHelp ? "rotate-180 transition" : "transition"} /> {t("Как получить ID приложения (один раз, 2 минуты)")}
      </button>
      {showHelp && (
        <ol className="mt-2 list-decimal space-y-2 rounded-xl bg-sand-50 p-3 pl-7 text-xs leading-relaxed text-stone-700">
          <li>
            {t("Откройте страницу создания OAuth-приложения Яндекса:")}{" "}
            <a className="font-medium text-sage-700 underline" href="https://oauth.yandex.ru/client/new" target="_blank" rel="noreferrer">oauth.yandex.ru/client/new</a>.
          </li>
          <li>{t("Название — любое (например «Авторский надзор»), платформа — «Веб-сервисы».")}</li>
          <li>
            {t("В поле Redirect URI добавьте адрес:")}
            <div className="mt-1 flex items-center gap-1">
              <code className="min-w-0 flex-1 truncate rounded bg-white px-2 py-1">{redirect}</code>
              <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(redirect); toast(t("Скопировано")); }}><Copy size={13} /></button>
            </div>
          </li>
          <li>{t("В правах доступа выберите «Яндекс.Диск REST API»: «Чтение всего Диска» и «Запись в любое место на Диске» (или только «Доступ к папке приложения»).")}</li>
          <li>{t("Создайте приложение и скопируйте его ClientID в поле выше. Этот же ID используется на всех ваших устройствах.")}</li>
        </ol>
      )}

      <button className="mt-3 w-full text-center text-xs text-stone-400 underline" onClick={() => setManual(!manual)}>
        {t("Другой способ: вставить токен вручную")}
      </button>
      {manual && (
        <div className="mt-2 space-y-2 rounded-xl bg-sand-50 p-3">
          <p className="text-xs text-stone-600">
            {t("Откройте страницу Яндекса, разрешите доступ и скопируйте показанный токен:")}{" "}
            <a className="font-medium text-sage-700 underline" href={`https://oauth.yandex.ru/authorize?response_type=token&client_id=${encodeURIComponent(s.clientId)}`} target="_blank" rel="noreferrer">
              {t("получить токен")}
            </a>
          </p>
          <input className="input" type="password" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="y0_AgAAAA…" autoComplete="off" />
          <button className="btn btn-primary btn-sm w-full" disabled={busy || !tokenInput.trim()} onClick={acceptManual}>{t("Подключить")}</button>
        </div>
      )}
      <button className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-sage-700" disabled={restoreBusy} onClick={() => restoreRef.current?.click()}>
        <ArchiveRestore size={14} /> {restoreBusy ? t("Восстанавливаю…") : t("Восстановить из резервной копии (вход и данные)")}
      </button>
      {(isElectron() || isNative() || isAndroid()) && (
        <p className="mt-3 text-center text-[11px] text-stone-400">
          {isElectron() ? t("Откроется окно авторизации Яндекса — войдите в свой аккаунт.") : t("Откроется браузер — после разрешения доступа приложение откроется само.")}
        </p>
      )}
    </AuthShell>
  );
}

export { clearPin };
