import { AlertTriangle, Camera, ClipboardList, FileText, CalendarClock } from "lucide-react";
import { save, useDB } from "../store";
import { CITIES, isCity, type Contact, type SiteObject } from "../types";
import { Field, RowsEditor, Section, Tip, TextField } from "./ui";
import { fmtD, today } from "../platform";

export default function InfoTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const set = (p: Partial<SiteObject>) => save("objects", { ...obj, ...p });
  const T = (label: string, k: keyof SiteObject, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField label={label} value={obj[k] as string} onChange={(v) => set({ [k]: v } as any)} {...extra} />
  );
  const jr = db.journal.filter((j) => j.objectId === obj.id && !j.deleted);
  const viol = jr.filter((j) => j.kind === "violation");
  const open = viol.filter((v) => !v.fixedBy);
  const overdue = open.filter((v) => v.deadline && v.deadline < today());
  const visits = jr.filter((j) => j.kind === "visit");
  const lastVisit = [...visits].sort((a, b) => b.date.localeCompare(a.date))[0];
  const photos = db.photos.filter((p) => p.objectId === obj.id && !p.deleted).length;
  const docs = db.docs.filter((p) => p.objectId === obj.id && !p.deleted);
  const pd = docs.filter((d) => d.kind === "PD").length;
  const rd = docs.filter((d) => d.kind === "RD").length;
  const other = docs.length - pd - rd;

  const Stat = ({ icon, v, l, warn }: { icon: React.ReactNode; v: React.ReactNode; l: string; warn?: boolean }) => (
    <div className={"rounded-xl border p-3 " + (warn ? "border-amber-200 bg-amber-50" : "border-sand-200 bg-white")}>
      <div className={"mb-1 " + (warn ? "text-amber-600" : "text-sage-500")}>{icon}</div>
      <div className="text-xl font-semibold text-sage-900">{v}</div>
      <div className="text-xs text-stone-500">{l}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Tip title="Карточка объекта — «шпаргалка» на площадке">
        Заполните один раз: эти данные автоматически попадают на титульный лист и в листы 2–3 журнала. Серый текст в полях — пример заполнения. Изменения сохраняются сразу.
      </Tip>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat icon={<AlertTriangle size={18} />} v={open.length} l="открытых замечаний" warn={open.length > 0} />
        <Stat icon={<CalendarClock size={18} />} v={overdue.length} l="просрочено" warn={overdue.length > 0} />
        <Stat icon={<ClipboardList size={18} />} v={visits.length} l={lastVisit ? `визитов, последний ${fmtD(lastVisit.date)}` : "визитов"} />
        <Stat icon={<Camera size={18} />} v={photos} l="фотографий" />
        <Stat icon={<FileText size={18} />} v={`${pd} / ${rd}`} l={`файлов ПД / РД · прочих: ${other}`} />
      </div>

      <Section title="Основное" hint="Название и адрес — как в разрешении на строительство и в договоре. Статус влияет только на отображение в списке объектов.">
        <div className="grid gap-3 sm:grid-cols-2">
          {T("Наименование объекта капитального строительства", "name", { placeholder: "Жилой комплекс «Северный берег», корпус 2", className: "sm:col-span-2" })}
          <Field label="Город" hint="Объекты в списке делятся по городам.">
            <select className="input" value={isCity(obj.city) ? obj.city : ""} onChange={(e) => set({ city: e.target.value as SiteObject["city"] })}>
              {!isCity(obj.city) && <option value="">— выберите город —</option>}
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          {T("Адрес строительства", "address", { placeholder: "г. Казань, ул. Речная, 14" })}
          <Field label="Статус">
            <select className="input" value={obj.status} onChange={(e) => set({ status: e.target.value as any })}>
              <option value="active">В работе</option>
              <option value="paused">Приостановлен</option>
              <option value="done">Завершён</option>
            </select>
          </Field>
          {T("Кадастровый номер участка", "cadastral", { placeholder: "16:50:010203:45" })}
          {T("Разрешение на строительство (№, дата)", "permit", { placeholder: "RU16301000-123 от 12.03.2025" })}
        </div>
      </Section>

      <Section title="Стороны" hint="По СП 246.1325800.2026: застройщик (технический заказчик), лицо, осуществляющее авторский надзор, лицо, осуществляющее строительство. Адреса нужны для титульного листа журнала.">
        <div className="grid gap-3 sm:grid-cols-2">
          {T("Застройщик (технический заказчик)", "developer", { placeholder: "ООО «СтройИнвест»" })}
          {T("Адрес застройщика", "developerAddr", { placeholder: "г. Казань, ул. Ленина, 1, оф. 5" })}
          {T("Лицо, осуществляющее авторский надзор", "supervisorOrg", { placeholder: "ООО «АрхПроект»", hint: "Организация-проектировщик или ИП, который ведёт авторский надзор. Попадает на титульный лист." })}
          {T("Адрес организации АН", "supervisorOrgAddr", { placeholder: "г. Казань, ул. Баумана, 20" })}
          {T("Лицо, осуществляющее строительство (генподрядчик)", "contractor", { placeholder: "АО «ГрадСтрой»" })}
          {T("Адрес генподрядчика", "contractorAddr", { placeholder: "г. Казань, пр. Победы, 100" })}
          {T("Разработчик проектной документации", "designer", { placeholder: "ООО «АрхПроект»" })}
          {T("ГИП / ГАП", "gip", { placeholder: "Иванов И. И., тел. +7 900 000-00-00" })}
          {T("Строительный контроль / технадзор заказчика", "techControl", { placeholder: "ООО «КонтрольСтрой», Сидоров П. А." })}
        </div>
      </Section>

      <Section title="Договор об авторском надзоре" hint="Форма надзора (постоянный или периодический) и график выездов определяются договором или организационно-распорядительным документом (п. 6.4 СП).">
        <div className="grid gap-3 sm:grid-cols-2">
          {T("№ договора", "contractNo", { placeholder: "АН-17/2025" })}
          <TextField label="Дата договора" type="date" value={obj.contractDate} onChange={(v) => set({ contractDate: v })} />
          <Field label="Форма надзора">
            <select className="input" value={obj.form} onChange={(e) => set({ form: e.target.value as any })}>
              <option value="periodic">Периодический</option>
              <option value="constant">Постоянный</option>
            </select>
          </Field>
          {T("График выездов", "schedule", { placeholder: "Каждый вторник и по вызову за 2 дня" })}
          <TextField label="Начало работ по договору" type="date" value={obj.startDate} onChange={(v) => set({ startDate: v })} />
          <TextField label="Окончание по договору" type="date" value={obj.endDate} onChange={(v) => set({ endDate: v })} />
        </div>
      </Section>

      <Section title="Контакты на объекте" hint="Прораб, начальник участка, представитель заказчика — чтобы быстро позвонить с площадки.">
        <RowsEditor<Contact>
          rows={obj.contacts}
          onChange={(contacts) => set({ contacts })}
          blank={() => ({ name: "", role: "", phone: "" })}
          addLabel="Добавить контакт"
          cols={[
            { key: "name", label: "ФИО", placeholder: "Петров Сергей Иванович" },
            { key: "role", label: "Должность", placeholder: "Начальник участка" },
            { key: "phone", label: "Телефон", placeholder: "+7 900 123-45-67" },
          ]}
        />
        {obj.contacts.some((c) => c.phone) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {obj.contacts.filter((c) => c.phone).map((c) => (
              <a key={c.id} href={`tel:${c.phone.replace(/[^+\d]/g, "")}`} className="btn btn-soft btn-sm">
                📞 {c.name || c.phone}
              </a>
            ))}
          </div>
        )}
      </Section>

      <Section title="Заметки" hint="Любая рабочая информация: отметки, координационные вопросы, ссылки на переписку.">
        <textarea
          className="input"
          rows={5}
          placeholder="Например: бетонирование плиты перекрытия 5 этажа назначено на 18.09, нужна приёмка арматуры за день до этого."
          value={obj.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </Section>
    </div>
  );
}
