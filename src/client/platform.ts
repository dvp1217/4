import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { t } from "./i18n";

export const isNative = () => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};
export const isElectron = () => /Electron/i.test(navigator.userAgent);
export const isAndroid = () => /Android/i.test(navigator.userAgent);
export const isWindows = () => /Windows/i.test(navigator.userAgent);

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "file";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] || "");
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Сохранить файл: на ПК — обычное скачивание, на Android (APK) — системное меню «Сохранить / Отправить». */
export async function saveFile(name: string, blob: Blob) {
  name = safeName(name);
  if (isNative()) {
    const data = await blobToBase64(blob);
    const r = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    await Share.share({ title: name, url: r.uri, dialogTitle: t("Сохранить или отправить файл") });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Поделиться файлом через меню Android (если доступно в браузере), иначе скачать. */
export async function shareFile(name: string, blob: Blob) {
  name = safeName(name);
  if (isNative()) return saveFile(name, blob);
  try {
    const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
    const nav: any = navigator;
    if (nav.canShare && nav.canShare({ files: [file] })) {
      await nav.share({ files: [file], title: name });
      return;
    }
  } catch (e: any) {
    if (e?.name === "AbortError") return;
  }
  return saveFile(name, blob);
}

/** Открыть файл: PDF/изображение — во вкладке (ПК), остальное — скачать/поделиться */
export async function openFile(name: string, blob: Blob) {
  if (!isNative() && /pdf|image|text/.test(blob.type)) {
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return;
  }
  return saveFile(name, blob);
}

export async function compressImage(file: File, max = 1800, q = 0.82): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as any);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    return b && b.size < file.size * 1.2 ? b : file;
  } catch {
    return file;
  }
}

export const fmtSize = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + " МБ" : Math.max(1, Math.round(n / 1024)) + " КБ");
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const nowLocal = () => {
  const d = new Date();
  return `${today()}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
export const fmtD = (s?: string) => {
  if (!s) return "";
  const m = s.match(/^(\d{4})-(\d\d)-(\d\d)/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : s;
};
export const fmtDT = (s?: string) => {
  if (!s) return "";
  const [d, t] = s.split("T");
  return fmtD(d) + (t ? " " + t.slice(0, 5) : "");
};
