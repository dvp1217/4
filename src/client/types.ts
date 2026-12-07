export const NORM_NAME = "СП 246.1325800.2026";
export const NORM_FULL =
  "СП 246.1325800.2026 «Положение об авторском надзоре при строительстве, реконструкции и капитальном ремонте объектов капитального строительства», Приложение Б «Форма журнала авторского надзора»";

export interface Base {
  id: string;
  updatedAt: number;
  deleted?: boolean;
}
export interface Staff {
  id: string;
  fio: string;
  position: string; // должность, телефон
  workType: string;
  authDoc: string;
}
export interface Sub {
  id: string;
  work: string;
  org: string;
}
export interface Contact {
  id: string;
  name: string;
  role: string;
  phone: string;
}
/** Город объекта задаётся пользователем свободно (шаблонного списка нет) */
export const normCity = (v: unknown): string => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");

export interface SiteObject extends Base {
  /** город объекта — свободный текст; может быть пустым («Без города») */
  city?: string;
  name: string;
  address: string;
  status: "active" | "paused" | "done";
  developer: string;
  developerAddr: string;
  supervisorOrg: string;
  supervisorOrgAddr: string;
  designer: string;
  gip: string;
  contractor: string;
  contractorAddr: string;
  techControl: string;
  permit: string;
  cadastral: string;
  contractNo: string;
  contractDate: string;
  form: "periodic" | "constant";
  schedule: string;
  startDate: string;
  endDate: string;
  journalStart: string;
  journalEnd: string;
  developerHead: string;
  supervisorHead: string;
  contacts: Contact[];
  notes: string;
  subs: Sub[];
  staff: Staff[];
}
export type PhotoFolder = "violations" | "object";
export interface PhotoRec extends Base {
  objectId: string;
  title: string;
  comment: string;
  takenAt: string;
  tag: string;
  /** Подпапка; старые записи без поля распределяются по tag при отображении. */
  folder?: PhotoFolder;
  mime: string;
  size: number;
  blobId: string;
}

export function photoFolderOf(photo: Pick<PhotoRec, "folder" | "tag">): PhotoFolder {
  if (photo.folder) return photo.folder;
  return photo.tag === "Нарушение" || photo.tag === "Устранение" ? "violations" : "object";
}
/** Виды документов объекта: ПД, РД, сметы, письма, техрешения, фото объекта, договор АН */
export type DocKind = "PD" | "RD" | "EST" | "LET" | "TECH" | "PHOTO" | "CONTRACT";
export interface DocRec extends Base {
  objectId: string;
  kind: DocKind;
  section: string;
  name: string;
  code: string;
  rev: string;
  date: string;
  note: string;
  fileName: string;
  mime: string;
  size: number;
  blobId: string;
  /** документ перенесён в подпапку «Архив» (старая ревизия) */
  archived?: boolean;
  /** причина помещения в архив (подсказка локального ИИ-помощника) */
  archiveReason?: string;
  /** дата переноса в архив */
  archivedAt?: string;
}
export type JournalKind = "visit" | "violation" | "inspection";
export interface JournalRec extends Base {
  objectId: string;
  kind: JournalKind;
  date: string;
  // Лист 4
  org?: string;
  fio?: string;
  /** устарело: раньше хранились время приезда/отъезда; теперь посещение фиксируется только календарной датой (date) */
  arrive?: string;
  depart?: string;
  devSign?: string;
  // Лист 5
  text?: string;
  deadline?: string;
  author?: string;
  acqContractor?: string;
  acqDeveloper?: string;
  fixedBy?: string;
  fixedDate?: string;
  // Лист 6
  result?: string;
  mismatch?: string;
}
export interface SketchRec extends Base {
  objectId: string;
  title: string;
  note: string;
  blobId: string;
}
export interface DB {
  objects: SiteObject[];
  photos: PhotoRec[];
  docs: DocRec[];
  journal: JournalRec[];
  sketches: SketchRec[];
}
export type CollName = keyof DB;
export const COLLS: CollName[] = ["objects", "photos", "docs", "journal", "sketches"];

export interface Settings {
  token: string;
  clientId: string;
  root: string;
  device: string;
  auto: boolean;
  pullDocs: boolean;
  tips: boolean;
  ghRepo: string;
  exeUrl: string;
  apkUrl: string;
  lastSync: number;
  /** язык интерфейса (код пакета; ru — по умолчанию) */
  lang: string;
  /** тема оформления */
  theme: "light" | "dark" | "auto";
  /** акцентная палитра */
  accent: "sage" | "blue" | "graphite" | "terra" | "violet";
  /** масштаб шрифта интерфейса */
  fontScale: number;
  /** автоблокировка PIN через N минут в фоне (0 — выключена) */
  autoLockMin: number;
  /** интервал автообмена с Диском, минут */
  syncEveryMin: number;
  /** отправлять изменения на Диск через минуту после правок */
  syncOnEdit: boolean;
  /** автоматически проверять обновления приложения при запуске */
  autoCheckUpdates: boolean;
  /** данные аккаунта Яндекса (для отображения) */
  yaLogin: string;
  yaName: string;
}
