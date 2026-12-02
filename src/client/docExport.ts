import type { JournalRec, SiteObject } from "./types";
import { NORM_FULL } from "./types";
import { fmtD } from "./platform";

const esc = (s?: string) =>
  (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");

const line = (v?: string, w = "100%") =>
  `<p class=l style="width:${w}">${v ? esc(v) : "&nbsp;"}</p>`;
const cap = (t: string) => `<p class=c>(${t})</p>`;

function table(head: string, ncols: number, rows: string[][], per: number, minRows: number) {
  const nums = Array.from({ length: ncols }, (_, i) => `<td class=n>${i + 1}</td>`).join("");
  const body = (r: string[]) => `<tr>${r.map((c) => `<td class=t>${c || "&nbsp;"}</td>`).join("")}</tr>`;
  const pages: string[][][] = [];
  for (let i = 0; i < rows.length; i += per) pages.push(rows.slice(i, i + per));
  if (!pages.length) pages.push([]);
  const last = pages[pages.length - 1];
  while (last.length < Math.min(minRows, per)) last.push(Array(ncols).fill(""));
  return pages.map((p) => `<table class=g>${head}<tr>${nums}</tr>${p.map(body).join("")}</table>`);
}

export function buildJournalHtml(o: SiteObject, entries: JournalRec[]) {
  const asc = (a: JournalRec, b: JournalRec) => a.date.localeCompare(b.date);
  const live = entries.filter((e) => !e.deleted && e.objectId === o.id).sort(asc);
  const visits = live.filter((e) => e.kind === "visit");
  const viol = live.filter((e) => e.kind === "violation");
  const insp = live.filter((e) => e.kind === "inspection");

  const pb = `<br clear=all style="page-break-before:always">`;

  // Лист 1
  const s1 = `
<p class=h1>ЖУРНАЛ АВТОРСКОГО НАДЗОРА</p>
<p class=lab>Наименование объекта капитального строительства</p>${line(o.name)}
<p class=lab>Адрес строительства</p>${line(o.address)}
<p class=lab>Застройщик (технический заказчик)</p>${line([o.developer, o.developerAddr].filter(Boolean).join(", "))}${cap("наименование, адрес")}
<p class=lab>Лицо, осуществляющее авторский надзор</p>${line([o.supervisorOrg, o.supervisorOrgAddr].filter(Boolean).join(", "))}${cap("наименование организации, Ф.И.О. индивидуального предпринимателя, адрес")}
<br>
<table class=p><tr>
<td width=45%><p>Журнал начат ${esc(fmtD(o.journalStart)) || "«___» ____________ 20__ г."}</p>${cap("дата")}</td><td width=10%></td>
<td width=45%><p>Журнал окончен ${esc(fmtD(o.journalEnd)) || "«___» ____________ 20__ г."}</p>${cap("дата")}</td></tr></table>
<br><br>
<table class=p>
<tr><td width=55%><p>Лицо, осуществляющее авторский надзор</p><p>${esc(o.supervisorHead) || "&nbsp;"}</p></td><td width=45%><p>М.П. ______________________</p>${cap("подпись")}</td></tr>
<tr><td><p>Руководитель застройщика (технического заказчика)</p><p>${esc(o.developerHead) || "&nbsp;"}</p></td><td><p>М.П. ______________________</p>${cap("подпись")}</td></tr></table>
<p class=note>Формат журнала, в том числе и титульного листа, принимается А4.</p>`;

  // Лист 2
  const subs = o.subs.length ? o.subs : [];
  const s2 = `${pb}
<p class=h2>ПЕРЕЧЕНЬ ПОДРЯДНЫХ ОРГАНИЗАЦИЙ, ОСУЩЕСТВЛЯЮЩИХ СТРОИТЕЛЬНЫЕ И МОНТАЖНЫЕ РАБОТЫ</p>
<p class=lab>Исполнитель работ (лицо, осуществляющее строительство)</p>${line([o.contractor, o.contractorAddr].filter(Boolean).join(", "))}
<p class=lab>Исполнители отдельных видов работ (подрядчики):</p>
${Array.from({ length: Math.max(5, subs.length) }, (_, i) => `<p>${i + 1}. <u>${subs[i] ? esc(`${subs[i].work} — ${subs[i].org}`) : "&nbsp;".repeat(60)}</u></p>${cap("наименования работ и организации")}`).join("")}`;

  // Листы 3–6 (альбомная ориентация)
  const staffRows = o.staff.map((s) => [esc(s.fio), esc(s.position), esc(s.workType), esc(s.authDoc)]);
  const s3 = table(
    `<tr><td class=t>Фамилия, имя, отчество</td><td class=t>Работник лица, осуществляющего авторский надзор, должность, номер телефона</td><td class=t>Вид работ при осуществлении авторского надзора</td><td class=t>Дата и номер документа о полномочиях по проведению авторского надзора</td></tr>`,
    4, staffRows, 12, 8
  );
  const visitRows = visits.map((v) => [esc(v.org), esc(v.fio), esc(fmtD(v.date)), esc(v.devSign)]);
  const s4 = table(
    `<tr><td class=t>Наименование лица, осуществляющего авторский надзор</td><td class=t>Фамилия, имя, отчество</td><td class=t>Дата посещения</td><td class=t>Подпись представителя застройщика (технического заказчика)</td></tr>`,
    4, visitRows, 10, 8
  );
  const violRows = viol.map((v) => [
    esc(fmtD(v.date)),
    esc(v.text),
    esc(fmtD(v.deadline)),
    esc([v.author, fmtD(v.date)].filter(Boolean).join(", ")),
    `а) ${esc(v.acqContractor)}<br>б) ${esc(v.acqDeveloper)}`,
    esc(v.fixedBy ? [v.fixedBy, fmtD(v.fixedDate)].filter(Boolean).join(", ") : ""),
  ]);
  const s5 = table(
    `<tr><td class=t>Дата</td><td class=t>Выявленные нарушения требований проектной документации</td><td class=t>Согласованная с застройщиком (техническим заказчиком) дата устранения нарушений требований проектной документации</td><td class=t>Подпись лица, осуществляющего авторский надзор (инициалы, фамилия, должность, дата)</td><td class=t>С записью ознакомлен представитель: а) лица, осуществляющего строительство, б) застройщика (технического заказчика) (инициалы, фамилия, должность, дата)</td><td class=t>Отметка об устранении нарушений требований проектной документации лица, осуществляющего авторский надзор (инициалы, фамилия, должность, дата)</td></tr>`,
    6, violRows, 5, 5
  );
  const inspRows = insp.map((v) => [esc(fmtD(v.date)), esc(v.result), esc(v.mismatch), esc(fmtD(v.deadline))]);
  const s6 = table(
    `<tr><td class=t>Дата</td><td class=t>Результат участия в освидетельствовании работ (наличие/отсутствие нарушений требований проектной документации)</td><td class=t>Выявление несоответствия рабочей документации проектной документации</td><td class=t>Согласованная с застройщиком (техническим заказчиком) дата устранения нарушений проектной документации</td></tr>`,
    4, inspRows, 6, 5
  );

  const sheetPages = (title: string, pages: string[], numbered: boolean) =>
    pages.map((t, i) => `${pb}<p class=h2>${title}${numbered ? ` № ${i + 1}` : ""}</p>${t}`).join("");

  const land =
    `<p class=h2>СПИСОК РАБОТНИКОВ ЛИЦА, ОСУЩЕСТВЛЯЮЩЕГО АВТОРСКИЙ НАДЗОР</p>${s3.join(pb)}` +
    sheetPages("РЕГИСТРАЦИОННЫЙ ЛИСТ ПОСЕЩЕНИЯ ОБЪЕКТА КАПИТАЛЬНОГО СТРОИТЕЛЬСТВА ЛИЦОМ (ЛИЦАМИ), ОСУЩЕСТВЛЯЮЩИМ АВТОРСКИЙ НАДЗОР", s4, false) +
    sheetPages("УЧЕТНЫЙ ЛИСТ", s5, true) +
    sheetPages("УЧЕТНЫЙ ЛИСТ", s6, true) +
    `<p class=note>Сформировано в приложении «Авторский надзор» по форме: ${esc(NORM_FULL)}. При ведении журнала только в электронной форме записи удостоверяются усиленной квалифицированной электронной подписью (п. 6.12).</p>`;

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Журнал авторского надзора</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
@page S1{size:21cm 29.7cm;margin:2cm 1.5cm 2cm 2.5cm;mso-page-orientation:portrait}
@page S2{size:29.7cm 21cm;margin:1.5cm 1.5cm 1.5cm 2cm;mso-page-orientation:landscape}
div.S1{page:S1} div.S2{page:S2}
body{font-family:"Times New Roman",serif;font-size:12pt}
p{margin:2pt 0} .h1{text-align:center;font-weight:bold;font-size:16pt;margin:30pt 0 24pt}
.h2{text-align:center;font-weight:bold;font-size:12pt;margin:6pt 0 12pt}
.lab{margin-top:12pt} .l{border-bottom:1px solid #000;min-height:14pt} .c{text-align:center;font-size:9pt;margin-bottom:6pt}
.note{font-size:9pt;margin-top:14pt;color:#333}
table.g{border-collapse:collapse;width:100%;margin-bottom:6pt} table.p{width:100%;border-collapse:collapse}
td.t{border:1px solid #000;padding:3pt 4pt;vertical-align:top;font-size:10.5pt}
td.n{border:1px solid #000;text-align:center;font-size:9pt}
</style></head>
<body><div class=S1>${s1}${s2}</div>
<br clear=all style="page-break-before:always;mso-break-type:section-break">
<div class=S2>${land}</div></body></html>`;
}

export const journalDocBlob = (o: SiteObject, entries: JournalRec[]) =>
  new Blob(["\ufeff" + buildJournalHtml(o, entries)], { type: "application/msword" });
