import { useEffect, useState } from "react";
import { Download, FileCode2, Monitor, Smartphone } from "lucide-react";
import { setSettings, toast, useSettings } from "../store";
import { isAndroid, isElectron, isNative, isWindows, saveFile } from "../platform";
import { Section, Tip, TextField } from "./ui";
import { t } from "../i18n";
import { normalizeGitHubRepo } from "../version";

export default function AppsPage() {
  const s = useSettings();
  const [pwa, setPwa] = useState<any>((window as any).__pwa);
  useEffect(() => {
    const f = () => setPwa((window as any).__pwa);
    window.addEventListener("pwa-ready", f);
    return () => window.removeEventListener("pwa-ready", f);
  }, []);

  const gh = normalizeGitHubRepo(s.ghRepo);
  const exe = s.exeUrl || (gh ? `https://github.com/${gh}/releases/latest/download/AvtorNadzor-Setup.exe` : "");
  const apk = s.apkUrl || (gh ? `https://github.com/${gh}/releases/latest/download/AvtorNadzor.apk` : "");
  const here = isElectron() ? t("Windows (программа)") : isNative() ? t("Android (приложение)") : isAndroid() ? t("Android (браузер)") : isWindows() ? t("Windows (браузер)") : t("браузер");

  const Card = ({ icon, title, sub, url, label, rec }: { icon: React.ReactNode; title: string; sub: string; url: string; label: string; rec: boolean }) => (
    <div className={"card p-4 " + (rec ? "ring-2 ring-sage-300" : "")}>
      <div className="mb-2 flex items-center gap-3">
        <div className="rounded-xl bg-sage-100 p-3 text-sage-600">{icon}</div>
        <div>
          <div className="font-semibold text-sage-900">{title}</div>
          <div className="text-xs text-stone-500">{sub}</div>
        </div>
        {rec && <span className="chip ml-auto bg-sage-100 text-sage-700">{t("для вашего устройства")}</span>}
      </div>
      {url ? (
        <a className="btn btn-primary w-full" href={url} target="_blank" rel="noreferrer"><Download size={16} /> {label}</a>
      ) : (
        <button className="btn w-full" onClick={() => toast(t("Сначала укажите ссылку или репозиторий GitHub ниже"))}><Download size={16} /> {label} (ссылка не задана)</button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Tip title={t("Установка приложений")}>
        {t("Вы сейчас используете:")} <b>{here}</b>. {t("Установочные файлы собираются автоматически и выкладываются в релиз GitHub. Укажите ссылку один раз — она сохранится, и кнопки скачивания будут работать на обоих устройствах.")}
      </Tip>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card icon={<Monitor size={26} />} title="Windows 10 / 11" sub={t("Установщик .exe")} url={exe} label={t("Скачать EXE")} rec={isWindows() && !isElectron()} />
        <Card icon={<Smartphone size={26} />} title="Android" sub={t("Установочный файл .apk")} url={apk} label={t("Скачать APK")} rec={isAndroid() && !isNative()} />
      </div>
      <p className="text-xs text-stone-500">{t("Android: после скачивания откройте APK и разрешите установку из этого источника. Windows: если SmartScreen предупреждает — «Подробнее → Выполнить в любом случае» (файл не подписан сертификатом).")}</p>

      <Section title={t("Быстрая установка без файлов")} hint={t("Работает в Chrome / Edge на Windows и Chrome на Android: приложение появится на рабочем столе и будет работать без интернета.")}>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            disabled={!pwa}
            onClick={async () => {
              pwa.prompt();
              await pwa.userChoice;
              (window as any).__pwa = null;
              setPwa(null);
            }}
          >
            <Download size={16} /> {t("Установить как приложение")}
          </button>
          <button
            className="btn"
            onClick={async () => {
              try {
                const r = await fetch(location.href.split("#")[0]);
                saveFile("AvtorNadzor.html", await r.blob());
              } catch {
                toast(t("Автономный файл доступен только при открытии приложения по ссылке"));
              }
            }}
          >
            <FileCode2 size={16} /> {t("Скачать автономный файл (.html)")}
          </button>
        </div>
        {!pwa && <p className="mt-2 text-xs text-stone-500">{t("Кнопка станет активной, если браузер поддерживает установку и приложение ещё не установлено. В Chrome на Android: меню ⋮ → «Установить приложение». В Safari/iOS: «Поделиться → На экран “Домой”».")}</p>}
      </Section>

      <Section title={t("Ссылки на установочные файлы")} hint={t("Самый простой способ: укажите свой репозиторий GitHub с включённой сборкой (файл .github/workflows/build-apps.yml уже в проекте) — ссылки сформируются сами.")}>
        <div className="grid gap-3">
          <TextField label={t("Репозиторий GitHub (owner/repo или ссылка)")} value={s.ghRepo} onChange={(v) => setSettings({ ghRepo: v })} placeholder="dvp1217/4" hint={t("Можно вставить полную ссылку на страницу репозитория или релиза — программа сама определит owner/repo.")} />
          <TextField label={t("Или прямая ссылка на EXE")} value={s.exeUrl} onChange={(v) => setSettings({ exeUrl: v.trim() })} placeholder={t("https://disk.yandex.ru/d/…  или любая другая")} />
          <TextField label={t("Или прямая ссылка на APK")} value={s.apkUrl} onChange={(v) => setSettings({ apkUrl: v.trim() })} placeholder="https://disk.yandex.ru/d/…" />
        </div>
        <p className="mt-2 text-xs text-stone-500">{t("Подойдёт и публичная ссылка на файл в вашем Яндекс.Диске — так приложения можно раздать коллегам без сторонних серверов.")}</p>
      </Section>
    </div>
  );
}
