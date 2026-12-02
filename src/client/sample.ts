import { putBlob, save, uid } from "./store";
import type { DocKind, SiteObject } from "./types";

function canvasBlob(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, w = 1200, h = 850, type = "image/jpeg") {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!, w, h);
  return new Promise<Blob>((r) => cv.toBlob((b) => r(b!), type, 0.85));
}

const photo1 = (c: CanvasRenderingContext2D, w: number, h: number) => {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#cfe0e6");
  g.addColorStop(1, "#eef0e6");
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = "#b8b29c"; c.fillRect(0, h * 0.78, w, h * 0.22);
  // каркас здания
  c.strokeStyle = "#7d8a86"; c.lineWidth = 10;
  for (let f = 0; f < 4; f++) {
    const y = h * 0.74 - f * 130;
    c.fillStyle = "#a9aea8"; c.fillRect(200, y, 800, 24);
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(220 + i * 190, y); c.lineTo(220 + i * 190, y + 130); c.stroke(); }
  }
  // кран
  c.strokeStyle = "#d08a1e"; c.lineWidth = 12;
  c.beginPath(); c.moveTo(1060, h * 0.8); c.lineTo(1060, 90); c.moveTo(780, 100); c.lineTo(1160, 100); c.stroke();
};
const photo2 = (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = "#c9c4b3"; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#555e5a"; c.lineWidth = 9;
  for (let x = 60; x < w; x += 100) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  c.strokeStyle = "#6b746f"; c.lineWidth = 9;
  for (let y = 60; y < h; y += 100) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.fillStyle = "rgba(30,40,36,.65)"; c.font = "bold 44px sans-serif"; c.fillText("Армирование плиты, шаг 250 (пример)", 70, h - 50);
};
const sketch1 = (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = "#fff"; c.fillRect(0, 0, w, h);
  c.strokeStyle = "#dfe6e2"; c.lineWidth = 1;
  for (let x = 0; x <= w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  for (let y = 0; y <= h; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.lineCap = "round"; c.lineWidth = 6; c.strokeStyle = "#1f2933";
  c.strokeRect(440, 120, 90, 560); // колонна
  c.strokeRect(200, 330, 760, 60); // плита
  c.strokeStyle = "#b3392f"; c.lineWidth = 5;
  for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(220, 345 + i * 12); c.lineTo(940, 345 + i * 12); c.stroke(); }
  c.beginPath(); c.moveTo(470, 140); c.lineTo(470, 660); c.stroke();
  c.fillStyle = "#2f6fb0"; c.font = "600 34px sans-serif";
  c.fillText("Доп. стержни Ø14 А500С, L=1500", 560, 250);
  c.fillText("шаг 200, нижний ряд", 560, 295);
  c.strokeStyle = "#2f6fb0"; c.lineWidth = 3;
  c.beginPath(); c.moveTo(555, 270); c.lineTo(500, 350); c.stroke();
  c.fillStyle = "#1f2933"; c.fillText("Узел Д-3 (пример эскиза)", 80, 70);
};

/** Создаёт полностью заполненный демо-объект */
export async function createSample(): Promise<string> {
  const oid = uid();
  const o: SiteObject = {
    id: oid, updatedAt: 0, status: "active",
    name: "Жилой комплекс «Северный берег», корпус 2 (ПРИМЕР)",
    city: "Казань",
    address: "г. Казань, ул. Речная, 14",
    developer: "ООО «СтройИнвест»", developerAddr: "г. Казань, ул. Ленина, 1, оф. 5",
    supervisorOrg: "ООО «АрхПроект»", supervisorOrgAddr: "г. Казань, ул. Баумана, 20",
    designer: "ООО «АрхПроект»", gip: "Иванов Иван Иванович, +7 900 000-00-00",
    contractor: "АО «ГрадСтрой»", contractorAddr: "г. Казань, пр. Победы, 100",
    techControl: "ООО «КонтрольСтрой», Сидоров П. А.",
    permit: "RU16301000-123 от 12.03.2025", cadastral: "16:50:010203:45",
    contractNo: "АН-17/2025", contractDate: "2025-03-20", form: "periodic",
    schedule: "Каждый вторник и по вызову за 2 рабочих дня",
    startDate: "2025-04-01", endDate: "2026-12-31",
    journalStart: "2025-04-01", journalEnd: "",
    developerHead: "Директор ООО «СтройИнвест» П. П. Петров",
    supervisorHead: "Директор ООО «АрхПроект» А. В. Смирнов",
    contacts: [
      { id: uid(), name: "Петров Сергей Иванович", role: "Начальник участка", phone: "+7 900 123-45-67" },
      { id: uid(), name: "Сидоров Андрей Александрович", role: "Представитель заказчика", phone: "+7 900 765-43-21" },
    ],
    notes: "Бетонирование плиты перекрытия 5 этажа назначено на 18.09. Нужна приёмка арматуры накануне.",
    subs: [
      { id: uid(), work: "Монолитные железобетонные работы", org: "ООО «МонолитСтрой»" },
      { id: uid(), work: "Монтаж инженерных систем ОВ и ВК", org: "ООО «ИнжСервис»" },
    ],
    staff: [
      { id: uid(), fio: "Иванов Иван Иванович", position: "ГИП, +7 900 000-00-00", workType: "Общее руководство, конструктивные решения (КР)", authDoc: "Приказ № 12 от 03.04.2025" },
      { id: uid(), fio: "Кузнецова Ольга Петровна", position: "Архитектор, +7 900 111-22-33", workType: "Архитектурные решения (АР)", authDoc: "Приказ № 12 от 03.04.2025" },
    ],
  };
  save("objects", o);

  const j = (x: Record<string, any>) => save("journal", { id: uid(), updatedAt: 0, objectId: oid, date: "", ...x } as any);
  j({ kind: "visit", date: "2025-09-02", org: "ООО «АрхПроект»", fio: "Иванов Иван Иванович", devSign: "Сидоров А. А." });
  j({ kind: "visit", date: "2025-09-09", org: "ООО «АрхПроект»", fio: "Иванов Иван Иванович", devSign: "Сидоров А. А." });
  j({ kind: "visit", date: "2025-09-16", org: "ООО «АрхПроект»", fio: "Кузнецова Ольга Петровна", devSign: "" });
  j({
    kind: "violation", date: "2025-09-09",
    text: "Шаг арматуры плиты перекрытия на отм. +14.400 в осях 3–7/А–Г составляет 250 мм вместо 200 мм по листу 12 раздела КР (шифр 17/2025-КР). Требуется установка дополнительных стержней Ø14 А500С.",
    deadline: "2025-09-12", author: "И. И. Иванов, ГИП",
    acqContractor: "С. И. Петров, нач. участка, 09.09.2025", acqDeveloper: "А. А. Сидоров, предст. заказчика, 09.09.2025",
    fixedBy: "И. И. Иванов, ГИП", fixedDate: "2025-09-11",
  });
  j({
    kind: "violation", date: "2025-09-16",
    text: "Защитный слой бетона в колоннах оси В/5–В/7 менее 30 мм (по п. 4.3 пояснительной записки раздела КР требуется не менее 30 мм). Выполнить установку фиксаторов.",
    deadline: "2025-09-19", author: "О. П. Кузнецова, архитектор",
    acqContractor: "С. И. Петров, нач. участка, 16.09.2025", acqDeveloper: "",
  });
  j({
    kind: "inspection", date: "2025-09-02",
    result: "Освидетельствование армирования фундаментной плиты, оси 1–8/А–Д. Нарушений требований проектной документации не выявлено.",
    mismatch: "Не выявлено", deadline: "",
  });

  const addPhoto = async (draw: any, title: string, tag: string, comment: string, date: string) => {
    const b = await canvasBlob(draw);
    const id = uid();
    await putBlob(id, b);
    save("photos", { id, updatedAt: 0, objectId: oid, title, comment, takenAt: date, tag, mime: "image/jpeg", size: b.size, blobId: id });
  };
  await addPhoto(photo1, "Общий вид каркаса, 4 этаж", "Общий вид", "Фото с юго-западного угла", "2025-09-02");
  await addPhoto(photo2, "Армирование плиты, оси 3–7/А–Г", "Нарушение", "См. запись в листе 5 от 09.09.2025", "2025-09-09");

  const sb = await canvasBlob(sketch1, 1200, 850, "image/png");
  const sid = uid();
  await putBlob(sid, sb);
  save("sketches", { id: uid(), updatedAt: 0, objectId: oid, title: "Узел Д-3: усиление плиты у колонны", note: "Согласовано с ГИП, учесть в изм. 2 листа 12 КР", blobId: sid });

  const addDoc = async (kind: DocKind, section: string, code: string, name: string, rev: string, date: string) => {
    const text = `Демонстрационный файл (пример).\n${code} — ${name}\nЗамените его реальным PDF/DWG.`;
    const b = new Blob([text], { type: "text/plain" });
    const id = uid();
    await putBlob(id, b);
    save("docs", { id, updatedAt: 0, objectId: oid, kind, section, name, code, rev, date, note: "", fileName: `${code}.txt`, mime: "text/plain", size: b.size, blobId: id });
  };
  await addDoc("PD", "Раздел 4 КР — конструктивные решения", "17/2025-КР", "Конструктивные и объёмно-планировочные решения", "", "2025-02-10");
  await addDoc("PD", "Раздел 3 АР — архитектурные решения", "17/2025-АР", "Архитектурные решения", "", "2025-02-10");
  await addDoc("RD", "КР / КЖ — железобетонные конструкции", "17/2025-КЖ1", "Плиты перекрытия на отм. +14.400", "Изм. 1", "2025-06-18");
  await addDoc("RD", "КР / КЖ — железобетонные конструкции", "17/2025-КЖ2", "Колонны и пилоны 1–5 этажи", "", "2025-06-18");
  await addDoc("EST", "Локальные сметы", "ЛС-02-01-03", "Устройство плит перекрытия 4 этажа", "Ред. 1", "2025-03-01");
  await addDoc("LET", "Исходящие", "исх. № 45", "О нарушении шага армирования плит перекрытия", "ООО «ГрадСтрой»", "2025-09-09");
  await addDoc("TECH", "Технические решения", "ТР-12", "Усиление плиты у колонны Д-3", "Ред. 1", "2025-09-16");
  await addDoc("CONTRACT", "Договор", "АН-17/2025", "Договор об осуществлении авторского надзора", "ООО «АрхПроект» — ООО «СтройИнвест»", "2025-03-10");
  return oid;
}
