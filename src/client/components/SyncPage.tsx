import { useState } from "react";
import { CheckCircle2, CloudOff, Folder, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { setSettings, toast, useSettings } from "../store";
import { diskInfo, syncNow } from "../yandex";
import { signOut, startOAuth } from "../auth";
import { Field, Modal, Section, Tip, TextField } from "./ui";
import { ImportBox } from "./ExchangeTab";
import DiskPicker from "./DiskPicker";
import { t } from "../i18n";

export default function SyncPage() {
  const s = useSettings();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState("");
  const [picker, setPicker] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const add = (m: string) => setLog((l) => [...l.slice(-80), m]);

  const check = async () => {
    try {
      const r = await diskInfo(s.token);
      const name = r?.user?.display_name || r?.user?.login || t("подключено");
      setUser(name);
      setSettings({ yaLogin: r?.user?.login || s.yaLogin, yaName: r?.user?.display_name || s.yaName });
      toast(t("Яндекс.Диск подключён ✓"));
    } catch (e: any) {
      setUser("");
      toast(t("Ошибка: {msg}", { msg: e.message }));
    }
  };
  const run = async () => {
    setBusy(true);
    setLog([]);
    try {
      await syncNow(add);
      toast(t("Синхронизация завершена"));
    } catch (e: any) {
      add("✖ " + e.message);
      toast(t("Ошибка синхронизации: {msg}", { msg: e.message }));
    } finally {
      setBusy(false);
    }
  };
  const reconnect = async () => {
    try {
      const token = await startOAuth(s.clientId);
      if (token) {
        setSettings({ token });
        await check();
        toast(t("Аккаунт переподключён"));
      }
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e.message }));
    }
  };

  const account = user || s.yaName || s.yaLogin;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Tip title={t("Как работает синхронизация")}>
        {t("Приложение на ПК и на Android обменивается данными напрямую через ваш Яндекс.Диск — никаких других серверов нет. На Диске создаётся выбранная вами папка с файлом данных (объекты, журнал, нормативы) и вложениями; если файл данных вырастает больше 10 МБ, тексты нормативов автоматически уходят в подпапку norms/. Подключите один и тот же аккаунт и папку на всех устройствах. При конфликте побеждает запись, изменённая позже.")}
      </Tip>

      <div className={"flex items-center gap-3 rounded-xl border p-4 " + (s.token ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
        {s.token ? <CheckCircle2 className="shrink-0 text-emerald-600" /> : <CloudOff className="shrink-0 text-amber-600" />}
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold">{s.token ? t("Яндекс.Диск подключён") + (account ? `: ${account}` : "") : t("Яндекс.Диск не подключён")}</div>
          <div className="truncate text-xs text-stone-600">{t("Папка")}: {s.root}</div>
          <div className="text-xs text-stone-600">{t("Последняя синхронизация")}: {s.lastSync ? new Date(s.lastSync).toLocaleString("ru-RU") : t("ещё не было")}</div>
        </div>
        <button className="btn btn-primary shrink-0" disabled={!s.token || busy} onClick={run}>
          <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {t("Синхронизировать")}
        </button>
      </div>

      {log.length > 0 && (
        <pre className="max-h-48 overflow-auto rounded-xl bg-sage-900 p-3 text-xs leading-relaxed text-sage-100">{log.join("\n")}</pre>
      )}

      <Section title={t("Аккаунт и папка")} hint={t("Авторизация выполняется на странице Яндекса; приложение получает только токен доступа к Диску. Токен хранится на этом устройстве.")}>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!s.token} onClick={check}><ShieldCheck size={16} /> {t("Проверить подключение")}</button>
          <button className="btn" disabled={!s.token} onClick={() => setPicker(true)}><Folder size={16} /> {t("Сменить папку на Диске")}</button>
          <button className="btn" onClick={reconnect}><RefreshCw size={16} /> {t("Переподключить аккаунт")}</button>
          <button className="btn btn-danger" disabled={!s.token} onClick={() => { if (window.confirm(t("Выйти из аккаунта Яндекса? PIN-код будет сброшен, данные останутся на устройстве. Вход — заново через Яндекс."))) signOut(); }}>
            <LogOut size={16} /> {t("Выйти из аккаунта")}
          </button>
        </div>
        <button className="mt-3 text-xs text-stone-400 underline" onClick={() => setAdvanced(!advanced)}>{t("Дополнительно: ID приложения и токен вручную")}</button>
        {advanced && (
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <TextField label={t("ID приложения (client_id)")} value={s.clientId} onChange={(v) => setSettings({ clientId: v.trim() })} placeholder="a1b2c3d4e5f6…" hint={t("Создаётся один раз на oauth.yandex.ru/client/new; используется на всех устройствах.")} />
            <Field label={t("Токен доступа")}>
              <input className="input" type="password" value={s.token} onChange={(e) => setSettings({ token: e.target.value.trim() })} placeholder="y0_AgAAAA…" autoComplete="off" />
            </Field>
          </div>
        )}
      </Section>

      <Section title={t("Параметры синхронизации")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t("Папка на Яндекс.Диске")} value={s.root} onChange={(v) => setSettings({ root: v.trim() })} placeholder="disk:/АвторскийНадзор" hint={t("Путь вида disk:/Папка. Должен совпадать на всех устройствах. Для доступа только к папке приложения укажите app:/АвторскийНадзор")} />
          <TextField label={t("Название этого устройства")} value={s.device} onChange={(v) => setSettings({ device: v })} placeholder={t("Рабочий ноутбук / Телефон")} />
        </div>
        <div className="mt-3 space-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--accent)]" checked={s.auto} onChange={(e) => setSettings({ auto: e.target.checked })} /> {t("Синхронизировать автоматически при запуске и периодически")}</label>
          {s.auto && (
            <label className="flex flex-wrap items-center gap-2 pl-6 text-stone-600">
              {t("Интервал")}
              <select className="input !w-auto !py-1 text-sm" value={String(s.syncEveryMin)} onChange={(e) => setSettings({ syncEveryMin: Number(e.target.value) })}>
                <option value="1">{t("1 минута")}</option>
                <option value="5">{t("5 минут")}</option>
                <option value="15">{t("15 минут")}</option>
                <option value="30">{t("30 минут")}</option>
              </select>
            </label>
          )}
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--accent)]" checked={s.syncOnEdit} onChange={(e) => setSettings({ syncOnEdit: e.target.checked })} /> {t("Отправлять изменения на Диск через минуту после правок")}</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[var(--accent)]" checked={s.pullDocs} onChange={(e) => setSettings({ pullDocs: e.target.checked })} /> {t("Скачивать файлы ПД и РД на это устройство (выключите на телефоне, чтобы экономить память — файлы подгрузятся при открытии)")}</label>
        </div>
      </Section>

      <Section title={t("Импорт пакета объекта")} hint={t("Пакет — архив, выгруженный из вкладки «Обмен» объекта.")}>
        <ImportBox />
      </Section>

      {picker && (
        <Modal title={t("Выбор папки на Яндекс.Диске")} onClose={() => setPicker(false)} wide>
          <DiskPicker token={s.token} initial={s.root} onPick={(root) => { setSettings({ root }); setPicker(false); toast(t("Папка изменена: {p} — выполните синхронизацию", { p: root })); }} />
        </Modal>
      )}
    </div>
  );
}
