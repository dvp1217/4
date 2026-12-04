import { useState } from "react";
import { CheckCircle2, DoorOpen, FileDown, LogIn, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { removeRec, save, toast, uid, useDB } from "../store";
import type { JournalKind, JournalRec, SiteObject, Staff, Sub } from "../types";
import { NORM_NAME } from "../types";
import { Empty, Field, Modal, RowsEditor, Section, Tip, TextField } from "./ui";
import { journalDocBlob } from "../docExport";
import { fmtD, saveFile, shareFile, today } from "../platform";
import { t } from "../i18n";

type Sheet = "title" | "subs" | "staff" | "visit" | "violation" | "inspection";
const SHEETS: { k: Sheet; l: string; t: string }[] = [
  { k: "title", l: "Лист 1", t: "Титул" },
  { k: "subs", l: "Лист 2", t: "Подрядчики" },
  { k: "staff", l: "Лист 3", t: "Работники" },
  { k: "visit", l: "Лист 4", t: "Посещения" },
  { k: "violation", l: "Лист 5", t: "Нарушения" },
  { k: "inspection", l: "Лист 6", t: "Освидетельствование" },
];

export default function JournalTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const [sheet, setSheet] = useState<Sheet>("visit");
  const [edit, setEdit] = useState<JournalRec | null>(null);
  const set = (p: Partial<SiteObject>) => save("objects", { ...obj, ...p });
  const all = db.journal.filter((j) => j.objectId === obj.id && !j.deleted);
  const list = (k: JournalKind) => all.filter((j) => j.kind === k).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  const fname = `Журнал_авторского_надзора_${obj.name.slice(0, 40) || "объект"}.doc`;

  const newRec = (kind: JournalKind): JournalRec => ({
    id: uid(),
    updatedAt: 0,
    objectId: obj.id,
    kind,
    date: today(),
    org: kind === "visit" ? obj.supervisorOrg : undefined,
    fio: kind === "visit" ? obj.staff[0]?.fio : undefined,
    author: kind === "violation" ? [obj.staff[0]?.fio, obj.staff[0]?.position].filter(Boolean).join(", ") : undefined,
  });
  const quickArrive = () => {
    const r = newRec("visit");
    if (all.some((j) => j.kind === "visit" && j.date === r.date) && !window.confirm(t("Посещение за сегодня уже отмечено. Добавить ещё одну запись?"))) return;
    save("journal", r);
    toast(t("Посещение отмечено: {d}", { d: fmtD(r.date) }));
  };
  const del = (r: JournalRec) => window.confirm(t("Удалить запись из журнала?")) && removeRec("journal", r.id);

  return (
    <div className="space-y-4">
      <Tip title={`Электронный журнал по форме ${NORM_NAME}, Приложение Б`}>
        {t("Шесть листов соответствуют форме журнала: титул, подрядчики, работники, регистрация посещений, учётные листы нарушений и освидетельствования работ. Записи вносите по ходу работы, затем нажмите «Скачать .doc» — получите готовый документ для печати. Если журнал ведётся только в электронном виде, по п. 6.12 записи удостоверяются УКЭП — подписать файл можно в КриптоПро/Контур.")}
      </Tip>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" onClick={() => saveFile(fname, journalDocBlob(obj, db.journal)).then(() => toast(t("Журнал сформирован (.doc)")))}>
          <FileDown size={16} /> {t("Скачать журнал .doc")}
        </button>
        <button className="btn" onClick={() => shareFile(fname, journalDocBlob(obj, db.journal))}>
          <Share2 size={16} /> {t("Поделиться")}
        </button>
        <span className="text-xs text-stone-500">{t("Запись в журнале: {n}", { n: all.length })}</span>
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {SHEETS.map((s) => (
          <button key={s.k} onClick={() => setSheet(s.k)} className={"shrink-0 rounded-lg border px-3 py-1.5 text-left text-xs " + (sheet === s.k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600 hover:bg-sand-50")}>
            <div className="opacity-70">{t(s.l)}</div>
            <div className="font-semibold">{t(s.t)}</div>
          </button>
        ))}
      </div>

      {sheet === "title" && (
        <Section title={t("Лист 1 — титульный лист")} hint={t("Наименование объекта, адрес, застройщик и лицо, осуществляющее АН, берутся из вкладки «Информация». Здесь — даты и подписанты.")}>
          <div className="mb-4 rounded-lg border border-sand-200 bg-sand-50 p-4 text-center text-sm">
            <div className="mb-3 font-bold tracking-wide">{t("ЖУРНАЛ АВТОРСКОГО НАДЗОРА")}</div>
            <Row k="Объект" v={obj.name} />
            <Row k="Адрес строительства" v={obj.address} />
            <Row k="Застройщик (технический заказчик)" v={[obj.developer, obj.developerAddr].filter(Boolean).join(", ")} />
            <Row k="Лицо, осуществляющее авторский надзор" v={[obj.supervisorOrg, obj.supervisorOrgAddr].filter(Boolean).join(", ")} />
            <p className="mt-2 text-xs text-stone-400">{t("Эти поля редактируются во вкладке «Информация»")}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t("Журнал начат")} type="date" value={obj.journalStart} onChange={(v) => set({ journalStart: v })} hint={t("Дата открытия журнала — до начала работ, подлежащих надзору.")} />
            <TextField label={t("Журнал окончен")} type="date" value={obj.journalEnd} onChange={(v) => set({ journalEnd: v })} hint={t("Заполняется по окончании строительства.")} />
            <TextField label={t("Лицо, осуществляющее АН — подписант")} value={obj.supervisorHead} onChange={(v) => set({ supervisorHead: v })} placeholder={t("Руководитель ООО «АрхПроект» Иванов И. И.")} />
            <TextField label={t("Руководитель застройщика (тех. заказчика)")} value={obj.developerHead} onChange={(v) => set({ developerHead: v })} placeholder={t("Директор ООО «СтройИнвест» Петров П. П.")} />
          </div>
        </Section>
      )}

      {sheet === "subs" && (
        <Section title={t("Лист 2 — перечень подрядных организаций")} hint={t("Исполнитель работ — генподрядчик (лицо, осуществляющее строительство). Ниже — субподрядчики по видам работ.")}>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <TextField label={t("Исполнитель работ (лицо, осуществляющее строительство)")} value={obj.contractor} onChange={(v) => set({ contractor: v })} placeholder={t("АО «ГрадСтрой»")} />
            <TextField label={t("Адрес")} value={obj.contractorAddr} onChange={(v) => set({ contractorAddr: v })} placeholder={t("г. Казань, пр. Победы, 100")} />
          </div>
          <div className="label">{t("Исполнители отдельных видов работ (подрядчики)")}</div>
          <RowsEditor<Sub>
            rows={obj.subs}
            onChange={(subs) => set({ subs })}
            blank={() => ({ work: "", org: "" })}
            addLabel={t("Добавить подрядчика")}
            cols={[
              { key: "work", label: t("Вид работ"), placeholder: t("Монолитные железобетонные работы") },
              { key: "org", label: t("Организация"), placeholder: t("ООО «МонолитСтрой»") },
            ]}
          />
        </Section>
      )}

      {sheet === "staff" && (
        <Section title={t("Лист 3 — список работников лица, осуществляющего АН")} hint={t("Все, кто выезжает на объект. Эти люди подставляются в записи посещений и нарушений.")}>
          <RowsEditor<Staff>
            rows={obj.staff}
            onChange={(staff) => set({ staff })}
            blank={() => ({ fio: "", position: "", workType: "", authDoc: "" })}
            addLabel={t("Добавить работника")}
            cols={[
              { key: "fio", label: t("Фамилия, имя, отчество"), placeholder: t("Иванов Иван Иванович") },
              { key: "position", label: t("Должность, номер телефона"), placeholder: t("ГИП, +7 900 000-00-00") },
              { key: "workType", label: t("Вид работ при осуществлении АН"), placeholder: t("Конструктивные решения (КР)") },
              { key: "authDoc", label: t("Дата и номер документа о полномочиях"), placeholder: t("Приказ № 12 от 03.04.2025") },
            ]}
          />
        </Section>
      )}

      {sheet === "visit" && (
        <Section
          title={t("Лист 4 — регистрационный лист посещения")}
          hint={t("Каждое посещение площадки регистрируется (п. 6.17 СП). Нажмите «Я на объекте» — в журнал запишется текущая календарная дата (без времени).")}
          right={
            <div className="flex gap-2">
              <button className="btn btn-primary btn-sm" onClick={quickArrive}>
                <LogIn size={14} /> {t("Я на объекте")}
              </button>
              <button className="btn btn-sm" onClick={() => setEdit(newRec("visit"))}>
                <Plus size={14} /> {t("Запись")}
              </button>
            </div>
          }
        >
          {list("visit").length === 0 && <Empty icon={<DoorOpen size={32} />} title={t("Посещений пока нет")} text={t("Нажмите «Я на объекте» — посещение зафиксируется сегодняшней датой.")} />}
          <div className="space-y-2">
            {list("visit").map((v) => (
              <div key={v.id} className="rounded-lg border border-sand-200 p-3 text-sm">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="font-medium text-sage-900">{fmtD(v.date)}</div>
                    <div className="text-stone-600">{v.fio || "—"} · {v.org || "—"}</div>
                    {v.devSign && <div className="text-xs text-stone-500">Подпись заказчика: {v.devSign}</div>}
                  </div>
                  <button className="btn btn-sm" onClick={() => setEdit(v)}><Pencil size={14} /></button>
                  <button className="btn btn-danger btn-sm" onClick={() => del(v)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {sheet === "violation" && (
        <Section
          title={t("Лист 5 — учётный лист: нарушения ПД")}
          hint={t("Фиксируйте нарушения со ссылкой на раздел/лист проектной документации (п. 6.20 СП). Укажите согласованную со застройщиком дату устранения; позже отметьте устранение.")}
          right={
            <button className="btn btn-primary btn-sm" onClick={() => setEdit(newRec("violation"))}>
              <Plus size={14} /> {t("Нарушение")}
            </button>
          }
        >
          {list("violation").length === 0 && <Empty title={t("Нарушений не зафиксировано")} text={t("Если нарушений нет — зафиксируйте это в листе 6 или в записи посещения.")} />}
          <div className="space-y-2">
            {list("violation").map((v) => {
              const fixed = !!v.fixedBy;
              const late = !fixed && v.deadline && v.deadline < today();
              return (
                <div key={v.id} className="rounded-lg border border-sand-200 p-3 text-sm">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sage-900">{fmtD(v.date)}</span>
                    <span className={"chip " + (fixed ? "bg-emerald-100 text-emerald-800" : late ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800")}>
                      {fixed ? t("Устранено") + " " + fmtD(v.fixedDate) : late ? t("Просрочено") : t("Открыто")}
                    </span>
                    {v.deadline && <span className="text-xs text-stone-500">срок: {fmtD(v.deadline)}</span>}
                    <div className="ml-auto flex gap-2">
                      {!fixed && (
                        <button className="btn btn-soft btn-sm" onClick={() => setEdit({ ...v, fixedBy: v.author || "", fixedDate: today() })}>
                          <CheckCircle2 size={14} /> {t("Устранено")}
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => setEdit(v)}><Pencil size={14} /></button>
                      <button className="btn btn-danger btn-sm" onClick={() => del(v)}><Trash2 size={14} /></button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-stone-700">{v.text}</p>
                  <p className="mt-1 text-xs text-stone-500">{v.author}</p>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {sheet === "inspection" && (
        <Section
          title={t("Лист 6 — учётный лист: освидетельствование работ")}
          hint={t("Участие в приёмке скрытых работ и ответственных конструкций: результат (нарушения есть/нет) и выявленные несоответствия РД проектной документации (п. 6.10 СП).")}
          right={
            <button className="btn btn-primary btn-sm" onClick={() => setEdit(newRec("inspection"))}>
              <Plus size={14} /> {t("Освидетельствование")}
            </button>
          }
        >
          {list("inspection").length === 0 && <Empty title={t("Записей нет")} text={t("Добавьте запись, когда участвуете в освидетельствовании скрытых работ.")} />}
          <div className="space-y-2">
            {list("inspection").map((v) => (
              <div key={v.id} className="rounded-lg border border-sand-200 p-3 text-sm">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <div className="font-medium text-sage-900">{fmtD(v.date)}</div>
                    <p className="whitespace-pre-wrap text-stone-700">{v.result}</p>
                    {v.mismatch && <p className="mt-1 text-xs text-stone-500">Несоответствие РД: {v.mismatch}</p>}
                    {v.deadline && <p className="text-xs text-stone-500">Срок устранения: {fmtD(v.deadline)}</p>}
                  </div>
                  <button className="btn btn-sm" onClick={() => setEdit(v)}><Pencil size={14} /></button>
                  <button className="btn btn-danger btn-sm" onClick={() => del(v)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {edit && <EntryModal rec={edit} obj={obj} onClose={() => setEdit(null)} />}
    </div>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="mb-2">
    <div className="text-[11px] text-stone-400">{t(k)}</div>
    <div className="border-b border-stone-300 pb-0.5 font-medium">{v || <span className="text-stone-300">{t("не заполнено")}</span>}</div>
  </div>
);

function EntryModal({ rec, obj, onClose }: { rec: JournalRec; obj: SiteObject; onClose: () => void }) {
  const [d, setD] = useState<JournalRec>(rec);
  const p = (x: Partial<JournalRec>) => setD((o) => ({ ...o, ...x }));
  const titles = { visit: t("Посещение объекта (лист 4)"), violation: t("Нарушение (лист 5)"), inspection: t("Освидетельствование работ (лист 6)") };
  const people = obj.staff.map((s) => s.fio).filter(Boolean);
  const submit = () => {
    const out = { ...d };
    if (d.kind === "visit") {
      if (!out.date) return toast(t("Укажите дату посещения"));
      // устаревшие поля времени приезда/отъезда больше не используются
      delete out.arrive;
      delete out.depart;
    }
    if (d.kind === "violation" && !d.text?.trim()) return toast(t("Опишите нарушение"));
    save("journal", out);
    onClose();
  };
  return (
    <Modal
      title={titles[d.kind]}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>{t("Отмена")}</button>
          <button className="btn btn-primary" onClick={submit}>{t("Сохранить")}</button>
        </>
      }
    >
      <datalist id="staff-list">{people.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="grid gap-3 sm:grid-cols-2">
        {d.kind === "visit" && (
          <>
            <TextField label={t("Наименование лица, осуществляющего АН")} value={d.org} onChange={(v) => p({ org: v })} placeholder={t("ООО «АрхПроект»")} className="sm:col-span-2" />
            <Field label={t("Фамилия, имя, отчество")} className="sm:col-span-2" hint={t("Выберите из списка работников (лист 3) или впишите вручную.")}>
              <input className="input" list="staff-list" value={d.fio || ""} onChange={(e) => p({ fio: e.target.value })} placeholder={t("Иванов Иван Иванович")} />
            </Field>
            <TextField label={t("Дата посещения")} type="date" value={d.date} onChange={(v) => p({ date: v })} className="sm:col-span-2" hint={t("Фиксируется только календарная дата — без часов и минут.")} />
            <TextField label={t("Подпись представителя застройщика (Ф.И.О.)")} value={d.devSign} onChange={(v) => p({ devSign: v })} placeholder={t("Петров С. И. (подпись на бумажном экз.)")} className="sm:col-span-2" hint={t("В электронной версии укажите представителя; подпись ставится в распечатанном журнале или УКЭП.")} />
          </>
        )}
        {d.kind === "violation" && (
          <>
            <TextField label={t("Дата записи")} type="date" value={d.date} onChange={(v) => p({ date: v })} />
            <TextField label={t("Согласованная с застройщиком дата устранения")} type="date" value={d.deadline} onChange={(v) => p({ deadline: v })} hint={t("Срок устранения нарушений, согласованный со застройщиком (техническим заказчиком).")} />
            <TextField
              label={t("Выявленные нарушения требований проектной документации")}
              area
              rows={5}
              className="sm:col-span-2"
              value={d.text}
              onChange={(v) => p({ text: v })}
              placeholder={t("Шаг арматуры плиты перекрытия на отм. +14.400 в осях 3–7/А–Г составляет 250 мм вместо 200 мм по листу 12 раздела КР (шифр 17/2025-КР). Требуется установка дополнительных стержней.")}
              hint={t("Излагайте со ссылками на разделы ПД и/или требования нормативных документов, предусмотренных ПД (п. 6.20).")}
            />
            <Field label={t("Подпись лица, осуществляющего АН (инициалы, фамилия, должность)")} className="sm:col-span-2">
              <input className="input" list="staff-list" value={d.author || ""} onChange={(e) => p({ author: e.target.value })} placeholder={t("И. И. Иванов, ГИП")} />
            </Field>
            <TextField label={t("С записью ознакомлен: а) лицо, осуществляющее строительство")} value={d.acqContractor} onChange={(v) => p({ acqContractor: v })} placeholder={t("С. И. Петров, нач. участка, 12.09.2025")} />
            <TextField label={t("б) застройщик (технический заказчик)")} value={d.acqDeveloper} onChange={(v) => p({ acqDeveloper: v })} placeholder={t("А. А. Сидоров, предст. заказчика, 12.09.2025")} />
            <TextField label={t("Отметка об устранении (инициалы, фамилия, должность)")} value={d.fixedBy} onChange={(v) => p({ fixedBy: v })} placeholder={t("Заполните после проверки устранения")} hint={t("Заполняется лицом, осуществляющим АН, после проверки исправления.")} />
            <TextField label={t("Дата устранения")} type="date" value={d.fixedDate} onChange={(v) => p({ fixedDate: v })} />
          </>
        )}
        {d.kind === "inspection" && (
          <>
            <TextField label={t("Дата")} type="date" value={d.date} onChange={(v) => p({ date: v })} />
            <TextField label={t("Согласованная дата устранения нарушений")} type="date" value={d.deadline} onChange={(v) => p({ deadline: v })} />
            <div className="sm:col-span-2">
              <TextField
                label={t("Результат участия в освидетельствовании работ")}
                area
                rows={4}
                value={d.result}
                onChange={(v) => p({ result: v })}
                placeholder={t("Освидетельствование армирования фундаментной плиты, оси 1–8/А–Д. Нарушений требований проектной документации не выявлено.")}
                hint={t("Укажите, какие работы/конструкции освидетельствованы и есть ли нарушения требований ПД.")}
              />
              <button className="btn btn-soft btn-sm mt-1" onClick={() => p({ result: (d.result ? d.result + "\n" : "") + "Нарушений требований проектной документации не выявлено." })}>
                {t("+ «Нарушений не выявлено»")}
              </button>
            </div>
            <TextField label={t("Выявление несоответствия рабочей документации проектной документации")} area rows={3} className="sm:col-span-2" value={d.mismatch} onChange={(v) => p({ mismatch: v })} placeholder={t("Не выявлено / Лист 8 РД КЖ: диаметр арматуры 12 мм, по ПД — 14 мм")} hint={t("Если РД противоречит ПД — опишите (п. 6.10 СП).")} />
          </>
        )}
      </div>
    </Modal>
  );
}
