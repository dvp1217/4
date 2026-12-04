import { useState } from "react";
import { CloudUpload, FileArchive } from "lucide-react";
import { toast, useSettings } from "../store";
import { saveFile, today } from "../platform";
import { exportModulesZip } from "../utils/modulesPack";
import { ImportBox, uploadToDisk } from "./ExchangeTab";
import { Section } from "./ui";
import { t } from "../i18n";

/** Кнопки «Экспорт» и «Импорт» для раздела «Нормативка» (тот же архив jszip и те же механизмы, что и у пакета объекта) */
export default function ModuleExchange() {
  const s = useSettings();
  const [busy, setBusy] = useState("");
  const file = `Пакет_Нормативы_${today()}.zip`;
  const make = () => exportModulesZip();
  const run = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name);
    try {
      await fn();
    } catch (e: any) {
      toast(t("Ошибка: {msg}", { msg: e?.message || e }));
    } finally {
      setBusy("");
    }
  };
  return (
    <Section
      title={t("Экспорт и импорт")}
      hint={t("Данные выгружаются в ZIP-архив (norms.json) — тот же формат, что у пакета объекта. Такой же архив можно получить во вкладке «Обмен» объекта (галочка «Нормативы»). Импорт возвращает данные обратно: объединением или заменой.")}
    >
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" disabled={!!busy} onClick={() => run(t("Экспорт"), async () => saveFile(file, await make()))}>
          <FileArchive size={16} /> {t("Экспорт (скачать)")}
        </button>
        <button
          className="btn"
          disabled={!!busy || !s.token}
          onClick={() =>
            run(t("Отправка"), async () => {
              await uploadToDisk(file, await make());
              toast(t("Загружено на Яндекс.Диск (папка «Экспорт»)"));
            })
          }
        >
          <CloudUpload size={16} /> {t("Экспорт на Яндекс.Диск")}
        </button>
      </div>
      {!s.token && <p className="mt-2 text-xs text-stone-500">{t("Чтобы отправлять на Яндекс.Диск, подключите его в разделе «Яндекс.Диск».")}</p>}
      {busy && <p className="mt-2 text-xs text-stone-500">⏳ {busy}…</p>}
      <div className="mt-4 border-t border-sand-200 pt-3">
        <div className="mb-2 text-xs font-medium text-stone-600">{t("Импорт")}</div>
        <ImportBox />
      </div>
    </Section>
  );
}
