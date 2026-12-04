import { useState } from "react";
import { Download, ExternalLink, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Modal } from "./ui";
import { t } from "../i18n";
import { toast } from "../store";
import { dismissUpdate, installUpdate, needsReinstallToUpdate, type UpdateInfo } from "../update";
import { isAndroid, isElectron, isNative } from "../platform";
import { APP_VERSION } from "../version";

export default function UpdateModal({ info, onClose }: { info: UpdateInfo; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [reinstallDone, setReinstallDone] = useState(false);
  const reinstall = needsReinstallToUpdate();

  const doInstall = async () => {
    setBusy(true);
    setStage("");
    try {
      await installUpdate(info, setStage);
      if (reinstall) {
        // APK скачан в системную папку Download; показываем шаги переустановки.
        setReinstallDone(true);
        setBusy(false);
      } else if (!isElectron()) {
        onClose();
      }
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
    : reinstall
      ? t("Это обновление меняет подпись приложения, поэтому нужна однократная переустановка. Приложение сначала сохранит резервную копию со входом в папку Documents и скачает новый APK. Данные на Яндекс.Диске не затрагиваются.")
      : isNative() || isAndroid()
        ? t("APK новой версии скачается и откроется системный установщик. Разрешите установку из этого источника, если Android спросит. Данные приложения сохранятся.")
        : t("Откроется страница релиза с новой версией. Данные в браузере сохраняются; после установки новой оболочки просто откройте приложение снова.");

  return (
    <Modal
      title={t("Доступно обновление")}
      onClose={busy ? () => {} : later}
      footer={
        reinstallDone ? (
          <button className="btn btn-primary" onClick={later}>{t("Понятно")}</button>
        ) : (
          <>
            <button className="btn" disabled={busy} onClick={later}>{t("Позже")}</button>
            <button className="btn btn-primary" disabled={busy} onClick={doInstall}>
              {busy ? <RefreshCw size={16} className="animate-spin" /> : <Download size={16} />}
              {busy ? (stage || t("Скачиваю обновление…")) : reinstall ? t("Создать копию и скачать APK") : t("Обновить сейчас")}
            </button>
          </>
        )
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

        {reinstallDone ? (
          <div className="space-y-2 rounded-xl bg-sand-50 p-3">
            <div className="flex items-center gap-2 font-semibold text-sage-900"><TriangleAlert size={16} className="text-amber-600" /> {t("Как установить это обновление")}</div>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-stone-700">
              <li>{t("Новый APK скачан в папку Download (Загрузки). Резервная копия со входом сохранена в Documents/АвторскийНадзор.")}</li>
              <li>{t("Удалите старое приложение «Авторский надзор» (настройки → приложения → удалить).")}</li>
              <li>{t("Откройте скачанный APK из папки Download и установите его. Разрешите установку из этого источника, если Android спросит.")}</li>
              <li>{t("Запустите приложение и на экране входа нажмите «Восстановить из копии» — вход, PIN и все данные вернутся автоматически.")}</li>
            </ol>
            <p className="text-xs text-stone-500">{t("Это нужно только один раз. Последующие обновления будут устанавливаться без удаления и без потери входа.")}</p>
          </div>
        ) : (
          <>
            {reinstall && (
              <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-amber-800">
                <TriangleAlert size={18} className="mt-0.5 shrink-0" />
                <p className="text-xs leading-relaxed">{t("Ранние версии подписывались временным ключом, поэтому Android не может обновить их «поверх». Один раз потребуется переустановка — вход и данные будут сохранены в резервной копии и восстановятся в один тап.")}</p>
              </div>
            )}
            <p>{hint}</p>
          </>
        )}

        {info.notes && !reinstallDone && (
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
