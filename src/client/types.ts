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
/** Города, по которым делятся объекты */
export const CITIES = ["Казань", "Набережные Челны", "Нижнекамск", "Заинск"] as const;
export type City = (typeof CITIES)[number];
export const isCity = (v: unknown): v is City => (CITIES as readonly string[]).includes(v as string);

export interface SiteObject extends Base {
  /** город объекта; у старых объектов (созданных до появления списка) может быть пустым */
  city?: City | "";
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
export interface PhotoRec extends Base {
  objectId: string;
  title: string;
  comment: string;
  takenAt: string;
  tag: string;
  mime: string;
  size: number;
  blobId: string;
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
}
