import { useMemo, useState } from "react";
import { AlertTriangle, Building2, Camera, FolderInput, MapPin, Plus, Sparkles, Trash2 } from "lucide-react";
import { removeRec, save, uid, useDB } from "../store";
import { normCity, type SiteObject } from "../types";
import { Empty, Modal, Tip } from "./ui";
import { ImportBox } from "./ExchangeTab";
import { today } from "../platform";
import { t } from "../i18n";

export const blankObject = (city: string): SiteObject => ({
  id: uid(), updatedAt: 0, city, name: "", address: "", status: "active",
  developer: "", developerAddr: "", supervisorOrg: "", supervisorOrgAddr: "", designer: "", gip: "",
  contractor: "", contractorAddr: "", techControl: "", permit: "", cadastral: "",
  contractNo: "", contractDate: "", form: "periodic", schedule: "", startDate: "", endDate: "",
  journalStart: today(), journalEnd: "", developerHead: "", supervisorHead: "",
  contacts: [], notes: "", subs: [], staff: [],
});

const STATUS: Record<SiteObject["status"], [string, string]> = {
  active: ["В работе", "bg-emerald-100 text-emerald-800"],
  paused: ["Приостановлен", "bg-amber-100 text-amber-800"],
  done: ["Завершён", "bg-stone-200 text-stone-700"],
};

/** Недавно использованные города (подсказки при вводе) */
export function recentCities(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem("an-cities") || "[]");
    return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function rememberCity(city: string) {
  const c = normCity(city);
  if (!c) return;
  try {
    localStorage.setItem("an-cities", JSON.stringify([c, ...recentCities().filter((x) => x !== c)].slice(0, 30)));
  } catch {}
}

export default function ObjectsPage({ onOpen, onSample }: { onOpen: (id: string) => void; onSample: () => void }) {
  const db = useDB();
  const [imp, setImp] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [pick, setPick] = useState(false);
  const [newCity, setNewCity] = useState("");
  const found = db.objects.filter((o) => !o.deleted && (o.name + o.address + (o.city || "")).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updatedAt - a.updatedAt);
  const cityOf = (o: SiteObject): string => normCity(o.city) || "none";

  /** города — только те, что пользователь указал сам */
  const cities = useMemo(() => {
    const set = new Set<string>();
    db.objects.forEach((o) => !o.deleted && normCity(o.city) && set.add(normCity(o.city)));
    return [...set].sort((a, b) => a.localeCompare(b, "ru"));
  }, [db.objects]);
  const known = useMemo(() => [...new Set([...cities, ...recentCities()])].sort((a, b) => a.localeCompare(b, "ru")), [cities]);

  const count = (c: string) => db.objects.filter((o) => !o.deleted && cityOf(o) === c).length;
  const noCity = count("none");
  const list = filter === "all" ? found : found.filter((o) => cityOf(o) === filter);
  const groups = [...cities, ...(noCity ? ["none"] : [])]
    .map((c) => ({ c, items: list.filter((o) => cityOf(o) === c) }))
    .filter((g) => g.items.length > 0);

  const create = (city: string) => {
    const c = normCity(city);
    rememberCity(c);
    setPick(false);
    setNewCity("");
    const o = save("objects", blankObject(c));
    onOpen(o.id);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Tip title={t("Начните с объекта")}>
        {t("Город вы указываете сами при создании объекта — список городов формируется из ваших объектов. Каждый объект — отдельная «папка» со своей карточкой, журналом, фотографиями, ПСД (ПД, РД и сметами), письмами, техрешениями, договором АН и эскизами. Нажмите «Пример заполненного объекта», чтобы увидеть, как всё выглядит в работе — потом его можно удалить.")}
      </Tip>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => { setNewCity(filter !== "all" && filter !== "none" ? filter : recentCities()[0] || ""); setPick(true); }}><Plus size={16} /> {t("Новый объект")}</button>
        <button className="btn btn-soft" onClick={onSample}><Sparkles size={16} /> {t("Пример заполненного объекта")}</button>
        <button className="btn" onClick={() => setImp(true)}><FolderInput size={16} /> {t("Импорт")}</button>
        {found.length > 3 && <input className="input ml-auto max-w-56" placeholder={t("Поиск…")} value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {([["all", t("Все города"), db.objects.filter((o) => !o.deleted).length], ...cities.map((c) => [c, c, count(c)] as const), ...(noCity ? [["none", t("Без города"), noCity] as const] : [])] as [string, string, number][]).map(([k, l, n]) => (
          <button key={k} onClick={() => setFilter(k)} className={"flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm " + (filter === k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600 hover:bg-sand-50")}>
            {l} <span className="text-xs opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty icon={<Building2 size={40} />} title={filter === "all" ? t("Объектов пока нет") : t("В этом городе объектов пока нет")} text={t("Создайте объект или загрузите пример, чтобы познакомиться с программой.")} />
      ) : (
        <div className="space-y-5">
         {groups.map(({ c, items }) => (
          <section key={c}>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-sage-800"><MapPin size={14} /> {c === "none" ? t("Без города") : c} <span className="text-xs font-normal text-stone-400">{items.length}</span></h3>
            <div className="grid gap-3 sm:grid-cols-2">
          {items.map((o) => {
            const open = db.journal.filter((j) => j.objectId === o.id && !j.deleted && j.kind === "violation" && !j.fixedBy);
            const late = open.filter((v) => v.deadline && v.deadline < today()).length;
            const photos = db.photos.filter((p) => p.objectId === o.id && !p.deleted).length;
            const [sl, sc] = STATUS[o.status];
            return (
              <div key={o.id} className="card group cursor-pointer p-4 transition hover:border-sage-300 hover:shadow-md" onClick={() => onOpen(o.id)}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-sage-900">{o.name || t("Без названия")}</div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-stone-500"><MapPin size={12} /> {o.address || t("адрес не указан")}</div>
                  </div>
                  <span className={"chip " + sc}>{t(sl)}</span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-stone-600">
                  <span className={"flex items-center gap-1 " + (late ? "text-rose-700" : open.length ? "text-amber-700" : "")}><AlertTriangle size={13} /> {t("открыто: {n}", { n: open.length })}{late ? ` (${t("просрочено {n}", { n: late })})` : ""}</span>
                  <span className="flex items-center gap-1"><Camera size={13} /> {photos}</span>
                  <button
                    className="ml-auto rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                    title={t("Удалить объект")}
                    onClick={(e) => { e.stopPropagation(); if (window.confirm(t("Удалить объект «{name}» со всеми данными? Удаление синхронизируется с Яндекс.Диском.", { name: o.name || t("Без названия") }))) removeRec("objects", o.id); }}
                  ><Trash2 size={15} /></button>
                </div>
              </div>
            );
          })}
            </div>
          </section>
         ))}
        </div>
      )}
      {pick && (
        <Modal title={t("Новый объект — укажите город")} onClose={() => setPick(false)}>
          <p className="mb-3 text-sm text-stone-600">{t("Впишите свой город (или населённый пункт). Список городов в приложении формируется из ваших объектов; город можно изменить позже во вкладке «Информация».")}</p>
          <datalist id="cities-known">{known.map((c) => <option key={c} value={c} />)}</datalist>
          <input
            className="input input-lg mb-3"
            list="cities-known"
            placeholder={t("Например: Казань")}
            value={newCity}
            autoFocus
            onChange={(e) => setNewCity(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && create(newCity)}
          />
          {known.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {known.slice(0, 12).map((c) => (
                <button key={c} className={"chip border " + (normCity(newCity) === c ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600 hover:bg-sand-50")} onClick={() => setNewCity(c)}>
                  <MapPin size={11} className="mr-1" /> {c}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button className="btn" onClick={() => create("")}>{t("Без города")}</button>
            <button className="btn btn-primary" onClick={() => create(newCity)}><Plus size={16} /> {t("Создать объект")}</button>
          </div>
        </Modal>
      )}
      {imp && (
        <Modal title={t("Импорт пакета объекта")} onClose={() => setImp(false)}>
          <p className="mb-3 text-sm text-stone-600">{t("Выберите ZIP-пакет, выгруженный из приложения (вкладка «Обмен» объекта), из файла или с Яндекс.Диска.")}</p>
          <ImportBox onDone={() => setImp(false)} />
        </Modal>
      )}
    </div>
  );
}
