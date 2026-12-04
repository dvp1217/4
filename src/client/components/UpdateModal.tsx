import { useState } from "react";
import { Download, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { Modal } from "./ui";
import { t } from "../i18n";
import { toast } from "../store";
import { dismissUpdate, installUpdate, type UpdateInfo } from "../update";
import { isAndroid, isElectron, isNative } from "../platform";
import { APP_VERSION } from "../version";

export default function UpdateModal({ info, onClose }: { info: UpdateInfo; onClose: () => void }) {
  const [busy, setBusy] = useState(false);

  const doInstall = async () => {
    setBusy(true);
    try {
      await installUpdate(info);
      if (!isElectron()) onClose();
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e?.message || e }));
      setBusy(false);
    }
  };
  const later = () => {
    dismissUpdate(info.version);
    onClose();
  };

  const hint = isElectron()
    ? t("Установщик скачается и запустится автоматически. Приложение закроется на время установки. Все объекты, журнал, фото и настройки сохранятся.")
    : isNative() || isAndroid()
      ? t("APK новой версии скачается и откроется системный установщик. Разрешите установку из этого источника, если Android спросит. Данные приложения сохранятся.")
      : t("Откроется страница релиза с новой версией. Данные в браузере сохраняются; после установки новой оболочки просто откройте приложение снова.");

  return (
    <Modal
      title={t("Доступно обновление")}
      onClose={busy ? () => {} : later}
      footer={
        <>
          <button className="btn" disabled={busy} onClick={later}>{t("Позже")}</button>
          <button className="btn btn-primary" disabled={busy} onClick={doInstall}>
            {busy ? <RefreshCw size={16} className="animate-spin" /> : <Download size={16} />}
            {busy ? t("Скачиваю обновление…") : t("Обновить сейчас")}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-stone-700">
        <div className="flex items-center gap-2 rounded-xl bg-sage-50 p-3 text-sage-900">
          <ShieldCheck size={20} className="shrink-0 text-sage-600" />
          <div>
            <div className="font-semibold">{t("Авторский надзор")} {info.tag}</div>
            <div className="text-xs text-stone-600">{t("Установлена версия {v}", { v: APP_VERSION })}</div>
          </div>
        </div>
        <p>{hint}</p>
        {info.notes && (
          <details className="rounded-lg border border-sand-200 p-2">
            <summary className="cursor-pointer font-medium text-sage-800">{t("Что нового")}</summary>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-stone-600">{info.notes}</pre>
          </details>
        )}
        <a className="inline-flex items-center gap-1 text-xs font-medium text-sage-700 underline" href={info.url} target="_blank" rel="noreferrer">
          <ExternalLink size={13} /> {t("Открыть страницу релиза")}
        </a>
      </div>
    </Modal>
  );
}
