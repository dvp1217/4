import { useState } from "react";
import { AlertTriangle, Building2, Camera, FolderInput, MapPin, Plus, Sparkles, Trash2 } from "lucide-react";
import { removeRec, save, uid, useDB } from "../store";
import { CITIES, isCity, type City, type SiteObject } from "../types";
import { Empty, Modal, Tip } from "./ui";
import { ImportBox } from "./ExchangeTab";
import { today } from "../platform";

export const blankObject = (city: City): SiteObject => ({
  id: uid(), updatedAt: 0, city, name: "", address: "", status: "active",
  developer: "", developerAddr: "", supervisorOrg: "", supervisorOrgAddr: "", designer: "", gip: "",
  contractor: "", contractorAddr: "", techControl: "", permit: "", cadastral: "",
  contractNo: "", contractDate: "", form: "periodic", schedule: "", startDate: "", endDate: "",
  journalStart: today(), journalEnd: "", developerHead: "", supervisorHead: "",
  contacts: [], notes: "", subs: [], staff: [],
});

const STATUS = { active: ["В работе", "bg-emerald-100 text-emerald-800"], paused: ["Приостановлен", "bg-amber-100 text-amber-800"], done: ["Завершён", "bg-stone-200 text-stone-700"] } as const;

export default function ObjectsPage({ onOpen, onSample }: { onOpen: (id: string) => void; onSample: () => void }) {
  const db = useDB();
  const [imp, setImp] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | City | "none">("all");
  const [pick, setPick] = useState(false);
  const found = db.objects.filter((o) => !o.deleted && (o.name + o.address).toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.updatedAt - a.updatedAt);
  const cityOf = (o: SiteObject): City | "none" => (isCity(o.city) ? o.city : "none");
  const count = (c: City | "none") => db.objects.filter((o) => !o.deleted && cityOf(o) === c).length;
  const noCity = count("none");
  const list = filter === "all" ? found : found.filter((o) => cityOf(o) === filter);
  const groups = ([...CITIES, "none"] as const)
    .map((c) => ({ c, items: list.filter((o) => cityOf(o) === c) }))
    .filter((g) => g.items.length > 0);

  const create = (city: City) => {
    try {
      localStorage.setItem("an-last-city", city);
    } catch {}
    setPick(false);
    const o = save("objects", blankObject(city));
    onOpen(o.id);
  };
  const lastCity = (): City | "" => {
    try {
      const c = localStorage.getItem("an-last-city");
      return isCity(c) ? c : "";
    } catch {
      return "";
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Tip title="Начните с объекта">
        Объекты делятся по городам: Казань, Набережные Челны, Нижнекамск, Заинск — город выбирается при создании. Каждый объект — отдельная «папка» со своей карточкой, журналом, фото, ПД/РД, сметами, письмами, техрешениями, договором АН и эскизами. Нажмите «Пример заполненного объекта», чтобы увидеть, как всё выглядит в работе — потом его можно удалить.
      </Tip>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => (filter !== "all" && filter !== "none" ? create(filter) : setPick(true))}><Plus size={16} /> Новый объект</button>
        <button className="btn btn-soft" onClick={onSample}><Sparkles size={16} /> Пример заполненного объекта</button>
        <button className="btn" onClick={() => setImp(true)}><FolderInput size={16} /> Импорт</button>
        {found.length > 3 && <input className="input ml-auto max-w-56" placeholder="Поиск…" value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {([["all", "Все города", db.objects.filter((o) => !o.deleted).length], ...CITIES.map((c) => [c, c, count(c)] as const), ...(noCity ? [["none", "Без города", noCity] as const] : [])] as const).map(([k, l, n]) => (
          <button key={k} onClick={() => setFilter(k as typeof filter)} className={"flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm " + (filter === k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600 hover:bg-sand-50")}>
            {l} <span className="text-xs opacity-70">{n}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty icon={<Building2 size={40} />} title={filter === "all" ? "Объектов пока нет" : "В этом городе объектов пока нет"} text="Создайте объект или загрузите пример, чтобы познакомиться с программой." />
      ) : (
        <div className="space-y-5">
         {groups.map(({ c, items }) => (
          <section key={c}>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-sage-800"><MapPin size={14} /> {c === "none" ? "Без города" : c} <span className="text-xs font-normal text-stone-400">{items.length}</span></h3>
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
                    <div className="truncate font-semibold text-sage-900">{o.name || "Без названия"}</div>
                    <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-stone-500"><MapPin size={12} /> {o.address || "адрес не указан"}</div>
                  </div>
                  <span className={"chip " + sc}>{sl}</span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-stone-600">
                  <span className={"flex items-center gap-1 " + (late ? "text-rose-700" : open.length ? "text-amber-700" : "")}><AlertTriangle size={13} /> открыто: {open.length}{late ? ` (просрочено ${late})` : ""}</span>
                  <span className="flex items-center gap-1"><Camera size={13} /> {photos}</span>
                  <button
                    className="ml-auto rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Удалить объект"
                    onClick={(e) => { e.stopPropagation(); if (window.confirm(`Удалить объект «${o.name || "Без названия"}» со всеми данными? Удаление синхронизируется с Яндекс.Диском.`)) removeRec("objects", o.id); }}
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
        <Modal title="Новый объект — выберите город" onClose={() => setPick(false)}>
          <p className="mb-3 text-sm text-stone-600">Объекты разделены по городам. Город можно изменить позже во вкладке «Информация».</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {CITIES.map((c) => (
              <button key={c} className={"btn btn-lg justify-start " + (lastCity() === c ? "btn-soft" : "")} onClick={() => create(c)}>
                <MapPin size={18} /> {c}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {imp && (
        <Modal title="Импорт пакета объекта" onClose={() => setImp(false)}>
          <p className="mb-3 text-sm text-stone-600">Выберите ZIP-пакет, выгруженный из приложения (вкладка «Обмен» объекта), из файла или с Яндекс.Диска.</p>
          <ImportBox onDone={() => setImp(false)} />
        </Modal>
      )}
    </div>
  );
}
