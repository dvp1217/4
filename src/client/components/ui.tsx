import { ReactNode, useEffect, useState } from "react";
import { Info, Lightbulb, Plus, Trash2, X } from "lucide-react";
import { onToast, uid, useBlobUrl, useSettings } from "../store";
import { t } from "../i18n";

/* ---- Подсказка (i) — открывается по нажатию, работает на телефоне ---- */
export function Hint({ text, title }: { text: ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  const s = useSettings();
  if (!s.tips) return null;
  return (
    <>
      <button
        type="button"
        title={typeof text === "string" ? text : title}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-sage-500 hover:bg-sage-100"
        aria-label={t("Подсказка")}
      >
        <Info size={14} />
      </button>
      {open && (
        <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-3 bottom-4 mx-auto max-w-md rounded-xl border border-sage-200 bg-white p-4 text-sm leading-relaxed text-stone-700 shadow-xl"
          >
            <div className="mb-1 flex items-center gap-2 font-semibold text-sage-700">
              <Lightbulb size={16} /> {title || t("Подсказка")}
              <button className="ml-auto text-stone-400 hover:text-stone-600" onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>
            {text}
          </div>
        </div>
      )}
    </>
  );
}

/* ---- Блок-подсказка вверху вкладки (скрывается общим переключателем 💡) ---- */
export function Tip({ title, children }: { title: string; children: ReactNode }) {
  const s = useSettings();
  if (!s.tips) return null;
  return (
    <div className="mb-4 flex gap-3 rounded-xl border border-sage-200 bg-sage-50 p-3 text-sm text-sage-800">
      <Lightbulb size={18} className="mt-0.5 shrink-0 text-sage-500" />
      <div>
        <div className="font-semibold">{title}</div>
        <div className="mt-0.5 leading-relaxed text-sage-700">{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={"block " + className}>
      <span className="label">
        {label}
        {hint && <Hint text={hint} title={label} />}
      </span>
      {children}
    </label>
  );
}

interface TProps {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  placeholder?: string;
  type?: string;
  area?: boolean;
  rows?: number;
  className?: string;
}
export function TextField({ label, value, onChange, hint, placeholder, type = "text", area, rows = 3, className }: TProps) {
  return (
    <Field label={label} hint={hint} className={className}>
      {area ? (
        <textarea className="input" rows={rows} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className="input" type={type} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex max-h-[94vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-xl"}`}>
        <div className="flex items-center gap-2 border-b border-sand-200 px-4 py-3">
          <h3 className="flex-1 text-base font-semibold text-sage-900">{title}</h3>
          <button className="rounded-lg p-1 text-stone-500 hover:bg-sand-100" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-sand-200 bg-sand-50 px-4 py-3 sm:rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  );
}

export function Toaster() {
  const [msgs, setMsgs] = useState<{ id: string; m: string }[]>([]);
  useEffect(() => {
    const off = onToast((m) => {
      const id = uid();
      setMsgs((x) => [...x, { id, m }]);
      setTimeout(() => setMsgs((x) => x.filter((i) => i.id !== id)), 4500);
    });
    return () => {
      off();
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex flex-col items-center gap-2 px-3">
      {msgs.map((x) => (
        <div key={x.id} className="pointer-events-auto max-w-md rounded-lg bg-sage-800 px-4 py-2 text-sm text-white shadow-lg">
          {x.m}
        </div>
      ))}
    </div>
  );
}

export function BlobImg({ blobId, className, alt }: { blobId: string; className?: string; alt?: string }) {
  const url = useBlobUrl(blobId);
  if (!url) return <div className={"flex items-center justify-center bg-sand-100 text-xs text-stone-400 " + className}>{t("загрузка…")}</div>;
  return <img src={url} alt={alt || ""} className={className} loading="lazy" />;
}

export function Empty({ icon, title, text, children }: { icon?: ReactNode; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-sand-300 bg-white/60 px-4 py-10 text-center">
      <div className="mb-2 text-sage-400">{icon}</div>
      <div className="font-semibold text-sage-800">{title}</div>
      {text && <div className="mt-1 max-w-md text-sm text-stone-500">{text}</div>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/* ---- Редактор таблиц-списков (контакты, подрядчики, работники) ---- */
export interface Col<T> {
  key: keyof T & string;
  label: string;
  placeholder?: string;
  w?: string;
}
export function RowsEditor<T extends { id: string }>({
  rows,
  cols,
  onChange,
  blank,
  addLabel,
}: {
  rows: T[];
  cols: Col<T>[];
  onChange: (r: T[]) => void;
  blank: () => Omit<T, "id">;
  addLabel: string;
}) {
  const set = (id: string, k: string, v: string) => onChange(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={r.id} className="rounded-lg border border-sand-200 bg-sand-50 p-2">
          <div className="mb-1 flex items-center justify-between text-xs text-stone-500">
            <span>№ {i + 1}</span>
            <button type="button" className="text-rose-500 hover:text-rose-700" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
              <Trash2 size={15} />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {cols.map((c) => (
              <label key={c.key} className="block">
                <span className="mb-0.5 block text-[11px] text-stone-500">{c.label}</span>
                <input className="input" value={String((r as any)[c.key] ?? "")} placeholder={c.placeholder} onChange={(e) => set(r.id, c.key, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-soft btn-sm" onClick={() => onChange([...rows, { id: uid(), ...blank() } as T])}>
        <Plus size={14} /> {addLabel}
      </button>
    </div>
  );
}

export function Section({ title, hint, children, right }: { title: string; hint?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-sage-700">{title}</h3>
        {hint && <Hint text={hint} title={title} />}
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );
}
