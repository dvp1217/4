import { useState } from "react";
import { CheckCircle2, CloudOff, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { setSettings, toast, useSettings } from "../store";
import { diskInfo, syncNow } from "../yandex";
import { Field, Section, Tip, TextField } from "./ui";
import { ImportBox } from "./ExchangeTab";

export default function SyncPage() {
  const s = useSettings();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState("");
  const add = (m: string) => setLog((l) => [...l.slice(-80), m]);

  const check = async () => {
    try {
      const r = await diskInfo(s.token);
      setUser(r?.user?.display_name || r?.user?.login || "подключено");
      toast("Яндекс.Диск подключён ✓");
    } catch (e: any) {
      setUser("");
      toast("Ошибка: " + e.message);
    }
  };
  const run = async () => {
    setBusy(true);
    setLog([]);
    try {
      await syncNow(add);
      toast("Синхронизация завершена");
    } catch (e: any) {
      add("✖ " + e.message);
      toast("Ошибка синхронизации: " + e.message);
    } finally {
      setBusy(false);
    }
  };
  const authUrl = `https://oauth.yandex.ru/authorize?response_type=token&client_id=${encodeURIComponent(s.clientId)}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Tip title="Как работает синхронизация">
        Приложение на ПК и на Android обмениваются данными напрямую через ваш Яндекс.Диск — никаких других серверов нет. На Диске создаётся папка с файлом данных (объекты по городам, журнал, нормативы) и вложениями; если файл данных вырастает больше 10 МБ, тексты нормативов автоматически уходят в подпапку norms/. На каждом устройстве один раз подключите один и тот же аккаунт Яндекса и нажмите «Синхронизировать». При конфликте побеждает запись, изменённая позже.
      </Tip>

      <div className={"flex items-center gap-3 rounded-xl border p-4 " + (s.token ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
        {s.token ? <CheckCircle2 className="text-emerald-600" /> : <CloudOff className="text-amber-600" />}
        <div className="flex-1 text-sm">
          <div className="font-semibold">{s.token ? "Яндекс.Диск подключён" + (user ? `: ${user}` : "") : "Яндекс.Диск не подключён"}</div>
          <div className="text-xs text-stone-600">Последняя синхронизация: {s.lastSync ? new Date(s.lastSync).toLocaleString("ru-RU") : "ещё не было"}</div>
        </div>
        <button className="btn btn-primary" disabled={!s.token || busy} onClick={run}>
          <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> Синхронизировать
        </button>
      </div>

      {log.length > 0 && (
        <pre className="max-h-48 overflow-auto rounded-xl bg-sage-900 p-3 text-xs leading-relaxed text-sage-100">{log.join("\n")}</pre>
      )}

      <Section title="Подключение (один раз на каждом устройстве)" hint="Токен — это ключ доступа к вашему Диску. Он хранится только на этом устройстве.">
        <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-stone-700">
          <li>
            Откройте <a className="font-medium text-sage-700 underline" href="https://oauth.yandex.ru/client/new" target="_blank" rel="noreferrer">oauth.yandex.ru/client/new <ExternalLink size={12} className="inline" /></a> и создайте приложение: название любое, платформа — «Веб-сервисы», Callback URI — кнопка «Подставить URL для разработки».
          </li>
          <li>В правах доступа добавьте «Яндекс.Диск REST API → Чтение всего Диска» и «Запись в любое место на Диске» (или только «Доступ к папке приложения» — тогда укажите папку <code className="rounded bg-sand-100 px-1">app:/</code> ниже).</li>
          <li>Скопируйте <b>ID приложения</b> в поле ниже и нажмите «Получить токен». Разрешите доступ и скопируйте токен, показанный на странице Яндекса.</li>
          <li>Вставьте токен в поле «Токен» и нажмите «Проверить». Повторите на втором устройстве (ID и токен можно использовать те же).</li>
        </ol>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="ID приложения (client_id)" value={s.clientId} onChange={(v) => setSettings({ clientId: v.trim() })} placeholder="3f9a1c0b7d2e4a5f8c6d1e2b3a4f5c6d" />
          <Field label="Токен доступа">
            <input className="input" type="password" value={s.token} onChange={(e) => setSettings({ token: e.target.value.trim() })} placeholder="y0_AgAAAA…" autoComplete="off" />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a className={"btn " + (s.clientId ? "" : "pointer-events-none opacity-50")} href={authUrl} target="_blank" rel="noreferrer"><ShieldCheck size={16} /> Получить токен</a>
          <button className="btn btn-primary" disabled={!s.token} onClick={check}>Проверить подключение</button>
          <button className="btn btn-danger" disabled={!s.token} onClick={() => { setSettings({ token: "" }); setUser(""); }}>Отключить</button>
        </div>
      </Section>

      <Section title="Параметры">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Папка на Яндекс.Диске" value={s.root} onChange={(v) => setSettings({ root: v.trim() })} placeholder="disk:/АвторскийНадзор" hint="Путь вида disk:/Папка. Должен совпадать на всех устройствах. Для доступа только к папке приложения укажите app:/" />
          <TextField label="Название этого устройства" value={s.device} onChange={(v) => setSettings({ device: v })} placeholder="Рабочий ноутбук / Телефон" />
        </div>
        <div className="mt-3 space-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#4a6a5d]" checked={s.auto} onChange={(e) => setSettings({ auto: e.target.checked })} /> Синхронизировать автоматически при запуске и каждые 5 минут</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#4a6a5d]" checked={s.pullDocs} onChange={(e) => setSettings({ pullDocs: e.target.checked })} /> Скачивать файлы ПД и РД на это устройство (выключите на телефоне, чтобы экономить память — файлы подгрузятся при открытии)</label>
        </div>
      </Section>

      <Section title="Импорт пакета объекта" hint="Пакет — архив, выгруженный из вкладки «Обмен» объекта.">
        <ImportBox />
      </Section>
    </div>
  );
}
