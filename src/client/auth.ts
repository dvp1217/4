/*
 * Вход в приложение: авторизация в Яндексе (OAuth) + 4-значный PIN-код.
 * PIN хранится только на устройстве в виде соли и хеша PBKDF2-SHA256 (120 000 итераций).
 * Сброс PIN выполняется через повторную авторизацию в Яндексе — данные при этом не удаляются.
 */
import { getSettings, setSettings } from "./store";
import { isElectron, isNative } from "./platform";
import { t } from "./i18n";

const PIN_KEY = "an-pin";
const TRIES_KEY = "an-pin-tries";
const ITERATIONS = 120_000;

export interface PinRecord {
  salt: string;
  hash: string;
  iter: number;
  algo: "pbkdf2" | "sha256-js";
  setAt: number;
}

export function getPin(): PinRecord | null {
  try {
    const j = JSON.parse(localStorage.getItem(PIN_KEY) || "null");
    return j && j.hash && j.salt ? j : null;
  } catch {
    return null;
  }
}
export const hasPin = () => !!getPin();

/** Восстановить запись PIN из резервной копии (при восстановлении входа). */
export function restorePinRecord(rec: PinRecord | null | undefined) {
  try {
    if (rec && rec.hash && rec.salt) localStorage.setItem(PIN_KEY, JSON.stringify(rec));
  } catch {}
}

const toHex = (b: ArrayBuffer | Uint8Array) =>
  [...(b instanceof Uint8Array ? b : new Uint8Array(b))].map((x) => x.toString(16).padStart(2, "0")).join("");

/* Резервный SHA-256 на случай, если crypto.subtle недоступен (небезопасный контекст) */
function sha256js(bytes: Uint8Array): Uint8Array {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const l = bytes.length;
  const withPad = new Uint8Array(((l + 8) >> 6 << 6) + 64);
  withPad.set(bytes);
  withPad[l] = 0x80;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 4, l * 8);
  const w = new Uint32Array(64);
  const rr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < withPad.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((x, i) => (H[i] = (H[i] + x) >>> 0));
  }
  const out = new Uint8Array(32);
  H.forEach((x, i) => new DataView(out.buffer).setUint32(i * 4, x));
  return out;
}

async function derive(pin: string, salt: string, iter: number): Promise<{ hash: string; algo: PinRecord["algo"] }> {
  const enc = new TextEncoder();
  if (globalThis.crypto?.subtle) {
    try {
      const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
      const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: iter, hash: "SHA-256" }, key, 256);
      return { hash: toHex(bits), algo: "pbkdf2" };
    } catch {}
  }
  // резерв: многократный SHA-256 (salt + pin)
  let b: Uint8Array = enc.encode(salt + ":" + pin);
  for (let i = 0; i < 20_000; i++) b = sha256js(b);
  return { hash: toHex(b), algo: "sha256-js" };
}

export const validPin = (pin: string) => /^\d{4}$/.test(pin);

export async function setPin(pin: string): Promise<void> {
  if (!validPin(pin)) throw new Error(t("PIN должен состоять из 4 цифр"));
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const { hash, algo } = await derive(pin, salt, ITERATIONS);
  localStorage.setItem(PIN_KEY, JSON.stringify({ salt, hash, iter: ITERATIONS, algo, setAt: Date.now() } satisfies PinRecord));
  resetTries();
}

export async function verifyPin(pin: string): Promise<boolean> {
  const rec = getPin();
  if (!rec) return true;
  const { hash } = await derive(pin, rec.salt, rec.algo === "pbkdf2" ? rec.iter : ITERATIONS);
  const ok = hash === rec.hash;
  if (ok) resetTries();
  else bumpTries();
  return ok;
}

export function clearPin() {
  localStorage.removeItem(PIN_KEY);
  resetTries();
}

/* ---- Ограничение попыток: после 5 ошибок — пауза 30 секунд ---- */
interface Tries { n: number; until: number }
const readTries = (): Tries => {
  try {
    return { n: 0, until: 0, ...JSON.parse(localStorage.getItem(TRIES_KEY) || "{}") };
  } catch {
    return { n: 0, until: 0 };
  }
};
const resetTries = () => localStorage.removeItem(TRIES_KEY);
const bumpTries = () => {
  const t = readTries();
  t.n++;
  if (t.n >= 5) {
    t.until = Date.now() + 30_000;
    t.n = 0;
  }
  localStorage.setItem(TRIES_KEY, JSON.stringify(t));
};
export const lockUntil = () => {
  const t = readTries();
  return t.until > Date.now() ? t.until : 0;
};

/** Полный выход: токен и PIN удаляются, данные остаются. Вход — заново через Яндекс. */
export function signOut() {
  clearPin();
  setSettings({ token: "", yaLogin: "", yaName: "" });
}

/* ================= OAuth Яндекса ================= */

export const ANDROID_REDIRECT = "avtornadzor://oauth";
export const DESKTOP_REDIRECT = "https://oauth.yandex.ru/verification_code";

/** Адрес страницы авторизации Яндекса для текущей платформы */
export function oauthUrl(clientId: string): string {
  const redirect = isElectron() ? DESKTOP_REDIRECT : isNative() ? ANDROID_REDIRECT : location.origin + location.pathname;
  return (
    "https://oauth.yandex.ru/authorize?response_type=token&client_id=" +
    encodeURIComponent(clientId.trim()) +
    "&redirect_uri=" +
    encodeURIComponent(redirect) +
    "&force_confirm=yes"
  );
}

/** Redirect URI, который нужно зарегистрировать в настройках OAuth-приложения Яндекса */
export function redirectUriForPlatform(): string {
  return isElectron() ? DESKTOP_REDIRECT : isNative() ? ANDROID_REDIRECT : location.origin + location.pathname;
}

interface DesktopBridge {
  yaAuth: (clientId: string) => Promise<{ token?: string; error?: string }>;
}
export const desktopBridge = (): DesktopBridge | undefined => (window as unknown as { anDesktop?: DesktopBridge }).anDesktop;

/**
 * Запуск авторизации. Возвращает токен, если платформа позволяет получить его сразу
 * (Electron — окно Яндекса, Android — возврат по ссылке avtornadzor://oauth).
 * В браузере выполняется переход на страницу Яндекса (токен придёт при возврате).
 */
export async function startOAuth(clientId: string): Promise<string | null> {
  if (!clientId.trim()) throw new Error(t("Укажите ID приложения (client_id)"));
  if (isElectron()) {
    const b = desktopBridge();
    if (b) {
      const r = await b.yaAuth(clientId.trim());
      if (r.error) throw new Error(r.error);
      return r.token || null;
    }
  }
  if (isNative()) {
    try {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: oauthUrl(clientId), windowName: "_blank" });
    } catch {
      window.open(oauthUrl(clientId), "_blank");
    }
    return null; // токен придёт через событие appUrlOpen
  }
  location.assign(oauthUrl(clientId));
  return null;
}

/** Разбор ссылки возврата OAuth (#access_token=… или ?error=…) */
export function parseOAuthCallback(url: string): { token?: string; error?: string } | null {
  const m = url.match(/[#&?]access_token=([^&]+)/);
  if (m) return { token: decodeURIComponent(m[1]) };
  const e = url.match(/[#&?]error=([^&]+)/);
  if (e) return { error: decodeURIComponent(e[1]).replace(/_/g, " ") };
  return null;
}

/** Подписка на возврат из браузера на Android (Capacitor App plugin) */
export function onAndroidOAuth(cb: (r: { token?: string; error?: string }) => void): () => void {
  if (!isNative()) return () => {};
  let remove: (() => void) | undefined;
  let alive = true;
  import("@capacitor/app")
    .then(({ App }) => {
      if (!alive) return;
      App.addListener("appUrlOpen", (ev) => {
        const r = parseOAuthCallback(ev.url || "");
        if (r) {
          import("@capacitor/browser").then(({ Browser }) => Browser.close().catch(() => {})).catch(() => {});
          cb(r);
        }
      }).then((h) => {
        remove = () => h.remove();
      });
    })
    .catch(() => {});
  return () => {
    alive = false;
    remove?.();
  };
}

/** Сохранить токен и данные аккаунта после успешной авторизации */
export function acceptToken(token: string, user?: { login?: string; display_name?: string }) {
  setSettings({
    token,
    yaLogin: user?.login || getSettings().yaLogin,
    yaName: user?.display_name || getSettings().yaName,
  });
}
