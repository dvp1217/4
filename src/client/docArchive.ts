/*
 * Локальный ИИ-помощник архива документации (без внешних сервисов и ключей).
 * Анализирует шифр, имя файла, реквизит «Изменение/ревизия», дату и доступный текст
 * листа изменений (.txt/.md/.docx, частично PDF) и предлагает перенести старые
 * ревизии ПД/РД/смет в подпапку «Архив». Перенос — только после подтверждения.
 */
import JSZip from "jszip";
import type { DocRec } from "./types";

export const ARCHIVE_KINDS = ["PD", "RD", "EST"] as const;
export type ArchiveKind = (typeof ARCHIVE_KINDS)[number];
export const isArchiveKind = (k: string): k is ArchiveKind => (ARCHIVE_KINDS as readonly string[]).includes(k);

export interface ArchiveCandidate {
  doc: DocRec;
  reason: string;
  newerLabel: string;
  confidence: number; // 0..1
}

const REV_PATTERNS: RegExp[] = [
  /изм(?:енение)?\.?\s*№?\s*(\d+)/i,
  /изм\.?\s*(\d+)/i,
  /ревизия\.?\s*(\d+)/i,
  /рев\.?\s*(\d+)/i,
  /ред(?:акция)?\.?\s*(\d+)/i,
  /rev(?:ision)?\.?\s*(\d+)/i,
  /версия\.?\s*(\d+)/i,
  /\bv\.?\s*(\d+)\b/i,
  /изм(\d+)/i,
];

export function parseRevNumber(s: string): number | undefined {
  if (!s) return undefined;
  for (const re of REV_PATTERNS) {
    const m = s.match(re);
    if (m) return parseInt(m[1], 10);
  }
  return undefined;
}

const DATE_RE = /(\d{4})-(\d{2})-(\d{2})|(\d{2})\.(\d{2})\.(\d{4})/;
export function parseDate(s: string): string | undefined {
  const m = String(s || "").match(DATE_RE);
  if (!m) return undefined;
  if (m[1]) return `${m[1]}-${m[2]}-${m[3]}`;
  return `${m[6]}-${m[5]}-${m[4]}`;
}

export function docRevision(d: DocRec): { num?: number; date?: string; label: string } {
  const num = parseRevNumber(d.rev) ?? parseRevNumber(d.name) ?? parseRevNumber(d.fileName) ?? parseRevNumber(d.note);
  const date = parseDate(d.date) || parseDate(d.fileName) || parseDate(d.name) || parseDate(d.rev);
  const label = (d.rev && d.rev.trim()) || (num != null ? `Изм. ${num}` : "") || (date ? fmtDateRu(date) : "") || d.fileName;
  return { num, date, label };
}

function fmtDateRu(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/** Имя без ревизий/дат — для группировки, если шифр не заполнен. */
export function baseName(d: DocRec): string {
  let s = (d.name || d.fileName || "").replace(/\.[a-z][a-z0-9]{0,4}$/i, "");
  s = s.replace(/изм(?:енение)?\.?\s*№?\s*\d+/gi, "").replace(/рев\.?\s*\d+/gi, "").replace(/ред\.?\s*\d+/gi, "").replace(/\bv\.?\s*\d+\b/gi, "");
  s = s.replace(new RegExp(DATE_RE.source, "g"), "").replace(/(?:^|\s)от\s*$/i, "").replace(/[\s_\-–—]+/g, " ").trim().toLowerCase();
  return s;
}

export function groupKey(d: DocRec): string {
  const code = (d.code || "").trim().toLowerCase().replace(/\s+/g, " ");
  const base = code || baseName(d);
  return `${d.kind}|${base}|${(d.section || "").trim().toLowerCase()}`;
}

/** Доступный текст листа изменений: txt/md, docx (word/document.xml), частично PDF. */
export async function extractChangeText(blob: Blob, fileName: string, mime: string): Promise<string> {
  const lower = fileName.toLowerCase();
  try {
    if (mime.startsWith("text/") || /\.(txt|md|csv)$/.test(lower)) return (await blob.text()).slice(0, 200000);
    if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) {
      const zip = await JSZip.loadAsync(blob);
      const xml = await zip.file("word/document.xml")?.async("string");
      if (!xml) return "";
      return xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 200000);
    }
    if (lower.endsWith(".pdf") || mime === "application/pdf") {
      // в части PDF текст не сжат — пробуем найти явные отметки ревизий
      const raw = await blob.text();
      const hits = raw.match(/(изм(?:енение)?\.?\s*№?\s*\d+|рев\.?\s*\d+|ред\.?\s*\d+|лист изменений|взамен[^\n]{0,80})/gi);
      return hits ? hits.join("\n") : "";
    }
  } catch {}
  return "";
}

const OBSOLETE_RE = /(неактуальн|отменен|отменён|заменен|заменён|устарел|старая редакция|в архив|аннулирован)/i;

/**
 * Найти кандидатов в архив. Если передан getBlob, для спорных групп дополнительно
 * читается доступный текст листа изменений (.docx/.txt/.pdf).
 */
export async function analyzeArchive(
  docs: DocRec[],
  getBlob?: (blobId: string) => Promise<Blob | undefined>
): Promise<ArchiveCandidate[]> {
  const active = docs.filter((d) => !d.deleted && !d.archived && isArchiveKind(d.kind));
  const groups = new Map<string, DocRec[]>();
  for (const d of active) {
    const k = groupKey(d);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(d);
  }

  const revMap = new Map<string, { num?: number; date?: string; label: string }>();
  for (const d of active) revMap.set(d.id, docRevision(d));

  // уточняем ревизии по тексту листа изменений, если номер не найден в реквизитах
  if (getBlob) {
    for (const [, g] of groups) {
      if (g.length < 2) continue;
      const ambiguous = g.some((d) => revMap.get(d.id)!.num == null);
      if (!ambiguous) continue;
      for (const d of g.slice(0, 12)) {
        if (revMap.get(d.id)!.num != null) continue;
        const blob = await getBlob(d.blobId).catch(() => undefined);
        if (!blob) continue;
        const text = await extractChangeText(blob, d.fileName, d.mime);
        if (!text) continue;
        const num = parseRevNumber(text);
        const date = parseDate(text);
        if (num != null || date) {
          const cur = revMap.get(d.id)!;
          revMap.set(d.id, { num: num ?? cur.num, date: date || cur.date, label: num != null ? `Изм. ${num} (лист изменений)` : cur.label });
        }
      }
    }
  }

  const out: ArchiveCandidate[] = [];
  for (const [, g] of groups) {
    if (g.length < 2) {
      const d = g[0];
      if (OBSOLETE_RE.test(d.name + " " + d.fileName + " " + d.note + " " + d.rev)) {
        out.push({ doc: d, reason: "В названии/примечании есть пометка о неактуальности", newerLabel: "", confidence: 0.6 });
      }
      continue;
    }
    const sorted = [...g].sort((a, b) => {
      const ra = revMap.get(a.id)!, rb = revMap.get(b.id)!;
      const na = ra.num ?? -1, nb = rb.num ?? -1;
      if (na !== nb) return nb - na;
      const da = ra.date || a.date || "", db = rb.date || b.date || "";
      if (da !== db) return db.localeCompare(da);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    const newest = sorted[0];
    const rn = revMap.get(newest.id)!;
    for (const d of sorted.slice(1)) {
      const rd = revMap.get(d.id)!;
      let reason = "";
      let confidence = 0.7;
      if (rn.num != null && rd.num != null && rn.num > rd.num) {
        reason = `Есть более новая ревизия: ${rn.label}`;
        confidence = 0.95;
      } else if (rn.date && rd.date && rn.date > rd.date) {
        reason = `Есть более новая версия от ${fmtDateRu(rn.date)}`;
        confidence = 0.85;
      } else if (rn.num != null && rd.num == null) {
        reason = `Есть версия с ревизией ${rn.label}; у этой ревизия не указана`;
        confidence = 0.65;
      } else if ((newest.updatedAt || 0) > (d.updatedAt || 0) && rn.date === rd.date && rn.num === rd.num) {
        reason = "Похоже на дубликат: совпадают шифр/ревизия, но есть более свежая запись";
        confidence = 0.55;
      } else continue;
      out.push({ doc: d, reason, newerLabel: `${newest.code ? newest.code + " · " : ""}${newest.name} (${rn.label})`, confidence });
    }
  }
  return out.sort((a, b) => b.confidence - a.confidence || a.doc.name.localeCompare(b.doc.name));
}
