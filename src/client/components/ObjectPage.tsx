import { useState } from "react";
import { ArrowLeft, BookText, Calculator, Camera, FileSignature, FileText, Images, Info, Mail, PenLine, Repeat, Wrench } from "lucide-react";
import type { SiteObject } from "../types";
import InfoTab from "./InfoTab";
import JournalTab from "./JournalTab";
import PhotosTab from "./PhotosTab";
import DocsTab from "./DocsTab";
import SketchesTab from "./SketchesTab";
import ExchangeTab from "./ExchangeTab";
import { DOC_GROUPS } from "../docKinds";
import { useDB } from "../store";
import { t } from "../i18n";

const TABS = [
  { k: "info", l: "Информация", i: Info },
  { k: "journal", l: "Журнал", i: BookText },
  { k: "photos", l: "Фото", i: Camera },
  { k: "docs", l: "ПД и РД", i: FileText },
  { k: "est", l: "Сметная документация", i: Calculator },
  { k: "letters", l: "Письма", i: Mail },
  { k: "tech", l: "Техрешения", i: Wrench },
  { k: "objphotos", l: "Фотографии объекта", i: Images },
  { k: "contract", l: "Договор АН", i: FileSignature },
  { k: "sketches", l: "Эскизы", i: PenLine },
  { k: "exchange", l: "Обмен", i: Repeat },
] as const;

export default function ObjectPage({ id, onBack }: { id: string; onBack: () => void }) {
  const db = useDB();
  const [tab, setTab] = useState<(typeof TABS)[number]["k"]>("info");
  const obj: SiteObject | undefined = db.objects.find((o) => o.id === id && !o.deleted);
  if (!obj) {
    return (
      <div className="p-6 text-center text-stone-500">
        {t("Объект не найден.")} <button className="underline" onClick={onBack}>{t("К списку")}</button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-3 flex items-center gap-2">
        <button className="btn btn-sm" onClick={onBack}><ArrowLeft size={15} /> {t("Объекты")}</button>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-sage-900 sm:text-lg">{obj.name || t("Новый объект")}</h2>
          <p className="truncate text-xs text-stone-500">{[obj.city, obj.address].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <div className="sticky top-0 z-20 -mx-3 mb-4 overflow-x-auto bg-[#f6f5f1]/95 px-3 py-1 backdrop-blur">
        <div className="flex gap-1.5">
          {TABS.map(({ k, l, i: Icon }) => (
            <button key={k} onClick={() => setTab(k)} className={"flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition " + (tab === k ? "bg-sage-600 text-white shadow" : "bg-white text-stone-600 hover:bg-sage-50 border border-sand-200")}>
              <Icon size={16} /> {t(l)}
            </button>
          ))}
        </div>
      </div>
      {tab === "info" && <InfoTab obj={obj} />}
      {tab === "journal" && <JournalTab obj={obj} />}
      {tab === "photos" && <PhotosTab obj={obj} />}
      {DOC_GROUPS.filter((g) => g.k === tab).map((g) => <DocsTab key={g.k} obj={obj} kinds={g.kinds} />)}
      {tab === "sketches" && <SketchesTab obj={obj} />}
      {tab === "exchange" && <ExchangeTab obj={obj} />}
    </div>
  );
}
