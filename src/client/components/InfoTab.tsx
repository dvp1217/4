import { AlertTriangle, Camera, ClipboardList, FileText, CalendarClock } from "lucide-react";
import { save, useDB } from "../store";
import { normCity, type Contact, type SiteObject } from "../types";
import { Field, RowsEditor, Section, Tip, TextField } from "./ui";
import { fmtD, today } from "../platform";
import { t } from "../i18n";
import { recentCities, rememberCity } from "./ObjectsPage";

export default function InfoTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const set = (p: Partial<SiteObject>) => save("objects", { ...obj, ...p });
  const T = (label: string, k: keyof SiteObject, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <TextField label={t(label)} value={obj[k] as string} onChange={(v) => set({ [k]: v } as any)} {...extra} />
  );
  const jr = db.journal.filter((j) => j.objectId === obj.id && !j.deleted);
  const viol = jr.filter((j) => j.kind === "violation");
  const open = viol.filter((v) => !v.fixedBy);
  const overdue = open.filter((v) => v.deadline && v.deadline < today());
  const visits = jr.filter((j) => j.kind === "visit");
  const lastVisit = [...visits].sort((a, b) => b.date.localeCompare(a.date))[0];
  const quickPhotos = db.photos.filter((p) => p.objectId === obj.id && !p.deleted).length;
  const photoFiles = db.docs.filter((d) => d.objectId === obj.id && d.kind === "PHOTO" && !d.deleted).length;
  const photos = quickPhotos + photoFiles;
  const docs = db.docs.filter((p) => p.objectId === obj.id && !p.deleted);
  const pd = docs.filter((d) => d.kind === "PD").length;
  const rd = docs.filter((d) => d.kind === "RD").length;
  const est = docs.filter((d) => d.kind === "EST").length;
  const other = docs.length - pd - rd - est;
  const cities = [...new Set([...db.objects.filter((o) => !o.deleted).map((o) => normCity(o.city)).filter(Boolean), ...recentCities()])].sort((a, b) => a.localeCompare(b, "ru"));

  const Stat = ({ icon, v, l, warn }: { icon: React.ReactNode; v: React.ReactNode; l: string; warn?: boolean }) => (
    <div className={"rounded-xl border p-3 " + (warn ? "border-amber-200 bg-amber-50" : "border-sand-200 bg-white")}>
      <div className={"mb-1 " + (warn ? "text-amber-600" : "text-sage-500")}>{icon}</div>
      <div className="text-xl font-semibold text-sage-900">{v}</div>
      <div className="text-xs text-stone-500">{l}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Tip title={t("Карточка объекта — «шпаргалка» на площадке")}>
        {t("Заполните один раз: эти данные автоматически попадают на титульный лист и в листы 2–3 журнала. Серый текст в полях — пример заполнения. Изменения сохраняются сразу.")}
      </Tip>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat icon={<AlertTriangle size={18} />} v={open.length} l={t("открытых замечаний")} warn={open.length > 0} />
        <Stat icon={<CalendarClock size={18} />} v={overdue.length} l={t("просрочено")} warn={overdue.length > 0} />
        <Stat icon={<ClipboardList size={18} />} v={visits.length} l={lastVisit ? t("визитов, последний {d}", { d: fmtD(lastVisit.date) }) : t("визитов")} />
        <Stat icon={<Camera size={18} />} v={photos} l={t("фотографий")} />
        <Stat icon={<FileText size={18} />} v={`${pd} / ${rd} / ${est}`} l={t("файлов ПД / РД / смет · прочих: {n}", { n: other })} />
      </div>

      <Section title={t("Основное")} hint={t("Название и адрес — как в разрешении на строительство и в договоре. Статус влияет только на отображение в списке объектов.")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {T("Наименование объекта капитального строительства", "name", { placeholder: t("Жилой комплекс «Северный берег», корпус 2"), className: "sm:col-span-2" })}
          <Field label={t("Город")} hint={t("Укажите свой город — объекты в списке группируются по указанным городам.")}>
            <input
              className="input"
              list={`cities-${obj.id}`}
              value={obj.city || ""}
              placeholder={t("Например: Казань")}
              onChange={(e) => set({ city: e.target.value })}
              onBlur={() => { const c = normCity(obj.city); set({ city: c }); rememberCity(c); }}
            />
            <datalist id={`cities-${obj.id}`}>{cities.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          {T("Адрес строительства", "address", { placeholder: t("г. Казань, ул. Речная, 14") })}
          <Field label={t("Статус")}>
            <select className="input" value={obj.status} onChange={(e) => set({ status: e.target.value as any })}>
              <option value="active">{t("В работе")}</option>
              <option value="paused">{t("Приостановлен")}</option>
              <option value="done">{t("Завершён")}</option>
            </select>
          </Field>
          {T("Кадастровый номер участка", "cadastral", { placeholder: "16:50:010203:45" })}
          {T("Разрешение на строительство (№, дата)", "permit", { placeholder: t("RU16301000-123 от 12.03.2025") })}
        </div>
      </Section>

      <Section title={t("Стороны")} hint={t("По СП 246.1325800.2026: застройщик (технический заказчик), лицо, осуществляющее авторский надзор, лицо, осуществляющее строительство. Адреса нужны для титульного листа журнала.")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {T("Застройщик (технический заказчик)", "developer", { placeholder: t("ООО «СтройИнвест»") })}
          {T("Адрес застройщика", "developerAddr", { placeholder: t("г. Казань, ул. Ленина, 1, оф. 5") })}
          {T("Лицо, осуществляющее авторский надзор", "supervisorOrg", { placeholder: t("ООО «АрхПроект»"), hint: t("Организация-проектировщик или ИП, который ведёт авторский надзор. Попадает на титульный лист.") })}
          {T("Адрес организации АН", "supervisorOrgAddr", { placeholder: t("г. Казань, ул. Баумана, 20") })}
          {T("Лицо, осуществляющее строительство (генподрядчик)", "contractor", { placeholder: t("АО «ГрадСтрой»") })}
          {T("Адрес генподрядчика", "contractorAddr", { placeholder: t("г. Казань, пр. Победы, 100") })}
          {T("Разработчик проектной документации", "designer", { placeholder: t("ООО «АрхПроект»") })}
          {T("ГИП / ГАП", "gip", { placeholder: t("Иванов И. И., тел. +7 900 000-00-00") })}
          {T("Строительный контроль / технадзор заказчика", "techControl", { placeholder: t("ООО «КонтрольСтрой», Сидоров П. А.") })}
        </div>
      </Section>

      <Section title={t("Договор об авторском надзоре")} hint={t("Форма надзора (постоянный или периодический) и график выездов определяются договором или организационно-распорядительным документом (п. 6.4 СП).")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {T("№ договора", "contractNo", { placeholder: "АН-17/2025" })}
          <TextField label={t("Дата договора")} type="date" value={obj.contractDate} onChange={(v) => set({ contractDate: v })} />
          <Field label={t("Форма надзора")}>
            <select className="input" value={obj.form} onChange={(e) => set({ form: e.target.value as any })}>
              <option value="periodic">{t("Периодический")}</option>
              <option value="constant">{t("Постоянный")}</option>
            </select>
          </Field>
          {T("График выездов", "schedule", { placeholder: t("Каждый вторник и по вызову за 2 дня") })}
          <TextField label={t("Начало работ по договору")} type="date" value={obj.startDate} onChange={(v) => set({ startDate: v })} />
          <TextField label={t("Окончание по договору")} type="date" value={obj.endDate} onChange={(v) => set({ endDate: v })} />
        </div>
      </Section>

      <Section title={t("Контакты на объекте")} hint={t("Прораб, начальник участка, представитель заказчика — чтобы быстро позвонить с площадки.")}>
        <RowsEditor<Contact>
          rows={obj.contacts}
          onChange={(contacts) => set({ contacts })}
          blank={() => ({ name: "", role: "", phone: "" })}
          addLabel={t("Добавить контакт")}
          cols={[
            { key: "name", label: t("ФИО"), placeholder: t("Петров Сергей Иванович") },
            { key: "role", label: t("Должность"), placeholder: t("Начальник участка") },
            { key: "phone", label: t("Телефон"), placeholder: "+7 900 123-45-67" },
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

      <Section title={t("Заметки")} hint={t("Любая рабочая информация: отметки, координационные вопросы, ссылки на переписку.")}>
        <textarea
          className="input"
          rows={5}
          placeholder={t("Например: бетонирование плиты перекрытия 5 этажа назначено на 18.09, нужна приёмка арматуры за день до этого.")}
          value={obj.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </Section>
    </div>
  );
}
