import { useEffect, useRef, useState } from "react";
import { Circle, Download, Eraser, ImageIcon, Minus, Pencil, PenLine, Plus, Redo2, Save, Share2, Square, Trash2, Type, Undo2, X } from "lucide-react";
import { dropBlobPublic, getBlob, putBlob, removeRec, save, toast, uid, useDB } from "../store";
import type { SiteObject, SketchRec } from "../types";
import { BlobImg, Empty, Modal, Tip } from "./ui";
import { fmtD, safeName, saveFile, shareFile, today } from "../platform";
import { fetchBlobAny } from "../yandex";
import { t } from "../i18n";

type Bg = { type: "blank" | "grid" | "photo"; blobId?: string };

export default function SketchesTab({ obj }: { obj: SiteObject }) {
  const db = useDB();
  const [editor, setEditor] = useState<{ sketch?: SketchRec; bg: Bg } | null>(null);
  const [pick, setPick] = useState(false);
  const list = db.sketches.filter((s) => s.objectId === obj.id && !s.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
  const photos = db.photos.filter((p) => p.objectId === obj.id && !p.deleted);
  const exportSketch = async (sketch: SketchRec, share: boolean) => {
    try {
      const source = (await getBlob(sketch.blobId)) || (await fetchBlobAny(sketch.blobId).catch(() => undefined));
      if (!source) throw new Error(t("Эскиз ещё не загружен на устройство — выполните синхронизацию"));
      const jpeg = await imageToJpeg(source);
      const name = `${safeName(sketch.title || "Эскиз")}.jpg`;
      if (share) await shareFile(name, jpeg);
      else await saveFile(name, jpeg);
    } catch (e: any) {
      toast(t("Не удалось подготовить JPEG: {msg}", { msg: e?.message || e }));
    }
  };

  return (
    <div className="space-y-4">
      <Tip title={t("Эскизы и заметки технических решений")}>
        {t("Рисуйте пальцем или стилусом прямо на площадке: узел армирования, схему усиления, пометки на фото. Начните с «клетки» — так проще выдерживать пропорции. Сохранённый эскиз можно скачать или отправить через системное меню; файл выгружается в формате JPEG. Эскизы синхронизируются через Яндекс.Диск и видны на ПК.")}
      </Tip>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => setEditor({ bg: { type: "grid" } })}><Plus size={16} /> {t("Новый эскиз (клетка)")}</button>
        <button className="btn" onClick={() => setEditor({ bg: { type: "blank" } })}>{t("Чистый лист")}</button>
        <button className="btn" disabled={!photos.length} onClick={() => setPick(true)}><ImageIcon size={16} /> {t("Рисовать на фото")}</button>
      </div>

      {list.length === 0 ? (
        <Empty icon={<PenLine size={34} />} title={t("Эскизов пока нет")} text={t("Создайте первый эскиз — например, узел сопряжения колонны и плиты.")} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((s) => (
            <div key={s.id} className="overflow-hidden rounded-xl border border-sand-200 bg-white shadow-sm">
              <button className="block w-full" onClick={() => setEditor({ sketch: s, bg: { type: "blank" } })}>
                <BlobImg blobId={s.blobId} className="aspect-[1200/850] w-full bg-white object-contain" />
              </button>
              <div className="flex items-center gap-1 p-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-sage-900">{s.title}</div>
                  <div className="truncate text-[11px] text-stone-500">{s.note || fmtD(new Date(s.updatedAt).toISOString())}</div>
                </div>
                <button className="rounded p-1 text-sage-700 hover:bg-sage-50" title={t("Скачать JPEG")} onClick={() => exportSketch(s, false)}><Download size={15} /></button>
                <button className="rounded p-1 text-sage-700 hover:bg-sage-50" title={t("Поделиться JPEG")} onClick={() => exportSketch(s, true)}><Share2 size={15} /></button>
                <button className="rounded p-1 text-rose-500 hover:bg-rose-50" title={t("Удалить эскиз")} onClick={() => window.confirm(t("Удалить эскиз?")) && removeRec("sketches", s.id)}><Trash2 size={15} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pick && (
        <Modal title={t("Выберите фото для эскиза")} onClose={() => setPick(false)} wide>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p) => (
              <button key={p.id} onClick={() => { setPick(false); setEditor({ bg: { type: "photo", blobId: p.blobId } }); }}>
                <BlobImg blobId={p.blobId} className="aspect-square w-full rounded-lg object-cover" />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {editor && <Editor objectId={obj.id} sketch={editor.sketch} bg={editor.bg} onClose={() => setEditor(null)} />}
    </div>
  );
}

const W = 1200;
const H = 850;
const COLORS = ["#1f2933", "#b3392f", "#2f6fb0", "#2e7d4f", "#d08a1e", "#7a4fa3"];

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error(t("Не удалось создать JPEG"))), "image/jpeg", 0.92);
  });
}

async function imageToJpeg(source: Blob): Promise<Blob> {
  if (source.type === "image/jpeg") return source;
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("Не удалось подготовить изображение"));
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvasToJpeg(canvas);
}

function Editor({ objectId, sketch, bg, onClose }: { objectId: string; sketch?: SketchRec; bg: Bg; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const hist = useRef<ImageData[]>([]);
  const redo = useRef<ImageData[]>([]);
  const st = useRef<{ on: boolean; sx: number; sy: number; lx: number; ly: number; snap?: ImageData }>({ on: false, sx: 0, sy: 0, lx: 0, ly: 0 });
  const [tool, setTool] = useState<"pen" | "line" | "rect" | "ellipse" | "text" | "eraser">("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(4);
  const [title, setTitle] = useState(sketch?.title || t("Эскиз {d}", { d: fmtD(today()) }));
  const [note, setNote] = useState(sketch?.note || "");
  const [text, setText] = useState<{ x: number; y: number; v: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [, force] = useState(0);

  const ctx = () => cv.current!.getContext("2d", { willReadFrequently: true })!;
  const snap = () => {
    hist.current.push(ctx().getImageData(0, 0, W, H));
    if (hist.current.length > 12) hist.current.shift();
    redo.current = [];
    force((n) => n + 1);
  };

  useEffect(() => {
    const c = ctx();
    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, H);
    (async () => {
      const drawImg = async (blobId: string, fit: boolean) => {
        const b = await getBlob(blobId);
        if (!b) return;
        const bmp = await createImageBitmap(b);
        if (!fit) c.drawImage(bmp, 0, 0, W, H);
        else {
          const k = Math.min(W / bmp.width, H / bmp.height);
          c.drawImage(bmp, (W - bmp.width * k) / 2, (H - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
        }
      };
      if (sketch) await drawImg(sketch.blobId, false);
      else if (bg.type === "grid") {
        c.strokeStyle = "#dfe6e2";
        c.lineWidth = 1;
        for (let x = 0; x <= W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
        for (let y = 0; y <= H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      } else if (bg.type === "photo" && bg.blobId) await drawImg(bg.blobId, true);
      hist.current = [c.getImageData(0, 0, W, H)];
      force((n) => n + 1);
    })();
    // eslint-disable-next-line
  }, []);

  const pos = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  const style = (c: CanvasRenderingContext2D, pressure = 1) => {
    c.strokeStyle = tool === "eraser" ? "#fff" : color;
    c.fillStyle = color;
    c.lineWidth = (tool === "eraser" ? size * 4 : size) * pressure;
    c.lineCap = "round";
    c.lineJoin = "round";
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const { x, y } = pos(e);
    if (tool === "text") return setText({ x, y, v: "" });
    cv.current!.setPointerCapture(e.pointerId);
    const c = ctx();
    const s = st.current;
    s.on = true; s.sx = s.lx = x; s.sy = s.ly = y;
    if (tool === "pen" || tool === "eraser") {
      style(c, e.pointerType === "pen" ? 0.5 + e.pressure : 1);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.01, y + 0.01); c.stroke();
    } else s.snap = c.getImageData(0, 0, W, H);
  };
  const move = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s.on) return;
    e.preventDefault();
    const c = ctx();
    const { x, y } = pos(e);
    style(c, e.pointerType === "pen" ? 0.5 + e.pressure : 1);
    if (tool === "pen" || tool === "eraser") {
      c.beginPath(); c.moveTo(s.lx, s.ly); c.lineTo(x, y); c.stroke();
    } else {
      c.putImageData(s.snap!, 0, 0);
      c.beginPath();
      if (tool === "line") { c.moveTo(s.sx, s.sy); c.lineTo(x, y); }
      if (tool === "rect") c.rect(s.sx, s.sy, x - s.sx, y - s.sy);
      if (tool === "ellipse") c.ellipse((s.sx + x) / 2, (s.sy + y) / 2, Math.abs(x - s.sx) / 2, Math.abs(y - s.sy) / 2, 0, 0, Math.PI * 2);
      c.stroke();
    }
    s.lx = x; s.ly = y;
  };
  const up = () => {
    if (!st.current.on) return;
    st.current.on = false;
    st.current.snap = undefined;
    setDirty(true);
    snap();
  };
  const undo = () => {
    if (hist.current.length < 2) return;
    redo.current.push(hist.current.pop()!);
    ctx().putImageData(hist.current[hist.current.length - 1], 0, 0);
    setDirty(true);
    force((n) => n + 1);
  };
  const redoFn = () => {
    const r = redo.current.pop();
    if (!r) return;
    hist.current.push(r);
    ctx().putImageData(r, 0, 0);
    force((n) => n + 1);
  };
  const clear = () => {
    if (!window.confirm(t("Очистить весь лист?"))) return;
    const c = ctx();
    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, H);
    setDirty(true);
    snap();
  };
  const addText = () => {
    if (!text || !text.v.trim()) return setText(null);
    const c = ctx();
    c.fillStyle = color;
    c.font = `600 ${size * 5 + 14}px system-ui, Arial`;
    c.textBaseline = "middle";
    text.v.split("\n").forEach((ln, i) => c.fillText(ln, text.x, text.y + i * (size * 5 + 20)));
    setText(null);
    setDirty(true);
    snap();
  };
  const toJpeg = () => canvasToJpeg(cv.current!);
  const doSave = async () => {
    const blob = await toJpeg();
    const blobId = uid();
    await putBlob(blobId, blob);
    if (sketch) await dropBlobPublic(sketch.blobId);
    save("sketches", { id: sketch?.id || uid(), updatedAt: 0, objectId, title: title || t("Эскиз"), note, blobId });
    toast(t("Эскиз сохранён"));
    setDirty(false);
    onClose();
  };
  const close = () => (!dirty || window.confirm(t("Закрыть без сохранения изменений?"))) && onClose();
  const exportCurrent = async (share: boolean) => {
    try {
      const jpeg = await toJpeg();
      const name = `${safeName(title || "Эскиз")}.jpg`;
      if (share) await shareFile(name, jpeg);
      else await saveFile(name, jpeg);
    } catch (e: any) {
      toast(t("Не удалось подготовить JPEG: {msg}", { msg: e?.message || e }));
    }
  };

  const Tool = ({ k, icon, label }: { k: typeof tool; icon: React.ReactNode; label: string }) => (
    <button title={label} onClick={() => setTool(k)} className={"flex h-9 w-9 items-center justify-center rounded-lg border " + (tool === k ? "border-sage-600 bg-sage-600 text-white" : "border-sand-300 bg-white text-stone-600")}>
      {icon}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-sand-100">
      <div className="flex items-center gap-2 border-b border-sand-200 bg-white p-2">
        <input className="input flex-1" value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} placeholder={t("Название эскиза")} />
        <button className="btn btn-primary" onClick={doSave}><Save size={16} /> <span className="hidden sm:inline">{t("Сохранить")}</span></button>
        <button className="btn" onClick={close}><X size={16} /></button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-sand-200 bg-white px-2 py-1.5">
        <Tool k="pen" icon={<Pencil size={17} />} label={t("Карандаш")} />
        <Tool k="line" icon={<Minus size={17} />} label={t("Линия")} />
        <Tool k="rect" icon={<Square size={17} />} label={t("Прямоугольник")} />
        <Tool k="ellipse" icon={<Circle size={17} />} label={t("Овал")} />
        <Tool k="text" icon={<Type size={17} />} label={t("Текст")} />
        <Tool k="eraser" icon={<Eraser size={17} />} label={t("Ластик")} />
        <span className="mx-1 h-6 w-px bg-sand-300" />
        {COLORS.map((c) => (
          <button key={c} onClick={() => { setColor(c); if (tool === "eraser") setTool("pen"); }} style={{ background: c }} className={"h-7 w-7 rounded-full border-2 " + (color === c ? "border-sage-700 ring-2 ring-sage-300" : "border-white")} />
        ))}
        <input type="range" min={1} max={16} value={size} onChange={(e) => setSize(+e.target.value)} className="mx-1 w-24 accent-[var(--accent)]" title={t("Толщина")} />
        <span className="mx-1 h-6 w-px bg-sand-300" />
        <button className="btn btn-sm" onClick={undo} disabled={hist.current.length < 2} title={t("Отменить")}><Undo2 size={15} /></button>
        <button className="btn btn-sm" onClick={redoFn} disabled={!redo.current.length} title={t("Вернуть")}><Redo2 size={15} /></button>
        <button className="btn btn-sm" onClick={clear} title={t("Очистить")}><Trash2 size={15} /></button>
        <button className="btn btn-sm" onClick={() => exportCurrent(false)} title={t("Скачать JPEG")}><Download size={15} /></button>
        <button className="btn btn-sm" onClick={() => exportCurrent(true)} title={t("Поделиться JPEG")}><Share2 size={15} /></button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2">
        <canvas
          ref={cv}
          width={W}
          height={H}
          className="max-h-full max-w-full cursor-crosshair rounded bg-white shadow-md"
          style={{ touchAction: "none" }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>
      {text && (
        <div className="flex items-center gap-2 border-t border-sand-200 bg-white p-2">
          <input autoFocus className="input flex-1" placeholder={t("Текст пометки, например: Ø14 А500С, шаг 200")} value={text.v} onChange={(e) => setText({ ...text, v: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addText()} />
          <button className="btn btn-primary" onClick={addText}>{t("Добавить")}</button>
          <button className="btn" onClick={() => setText(null)}>{t("Отмена")}</button>
        </div>
      )}
      <div className="border-t border-sand-200 bg-white p-2">
        <input className="input" placeholder={t("Заметка к эскизу: техническое решение, кто согласовал, на какой лист РД ссылается")} value={note} onChange={(e) => { setNote(e.target.value); setDirty(true); }} />
      </div>
    </div>
  );
}
