// Оболочка Windows-приложения (Electron). Загружает собранный index.html (одним файлом) из папки app/.
const { app, BrowserWindow, Menu, shell, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const https = require("https");
const { spawn } = require("child_process");

let mainWin = null;
app.setAppUserModelId("ru.avtornadzor.desktop");

/** Скачать файл по https с редиректами (GitHub releases → CDN). */
function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error("Слишком много перенаправлений"));
    https
      .get(url, { headers: { "User-Agent": "AvtorNadzor-Updater" } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(download(new URL(res.headers.location, url).toString(), dest, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error("HTTP " + res.statusCode));
        }
        const file = fs.createWriteStream(dest);
        res.pipe(file);
        file.on("finish", () => file.close(() => resolve(dest)));
        file.on("error", reject);
      })
      .on("error", reject);
  });
}

/**
 * Проверка обновлений в главном процессе (Node https).
 * Проверка из рендерера (file://) ненадёжна: запрос к api.github.com может блокироваться,
 * поэтому делаем её здесь, с явным User-Agent (GitHub API требует его) и редиректами.
 * Возвращает JSON релиза либо null (релизов нет / 404).
 */
function fetchJson(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error("Слишком много перенаправлений"));
    https
      .get(url, { headers: { "User-Agent": "AvtorNadzor-Updater", Accept: "application/vnd.github+json" } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve(fetchJson(new URL(res.headers.location, url).toString(), redirects + 1));
        }
        if (res.statusCode === 404) {
          res.resume();
          return resolve(null);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error("HTTP " + res.statusCode));
        }
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error("Не удалось разобрать ответ GitHub"));
          }
        });
      })
      .on("error", reject);
  });
}

function normalizeGitHubRepo(value) {
  let path = String(value || "").trim();
  if (!path) return "";
  if (/^git@github\.com:/i.test(path)) {
    path = path.replace(/^git@github\.com:/i, "");
  } else if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (!/^(www\.)?github\.com$/i.test(url.hostname)) return "";
      path = url.pathname;
    } catch {
      return "";
    }
  } else {
    path = path.replace(/^github\.com[/:]/i, "").replace(/^\/+/, "");
  }
  path = path.split(/[?#]/, 1)[0] || "";
  try { path = decodeURIComponent(path); } catch {}
  const parts = path.replace(/\.git$/i, "").split("/").filter(Boolean);
  const repo = `${parts[0] || ""}/${parts[1] || ""}`;
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : "";
}

ipcMain.handle("check-update", async (_e, repo) => {
  const r = normalizeGitHubRepo(repo);
  if (!r) throw new Error("Введите репозиторий GitHub как владелец/название или ссылку на его страницу");
  return fetchJson(`https://api.github.com/repos/${r}/releases/latest`);
});

/**
 * Автообновление Windows: скачиваем новый установщик и запускаем его.
 * Данные пользователя в %APPDATA% не удаляются — NSIS обновляет только файлы программы.
 */
ipcMain.handle("install-update", async (_e, url) => {
  const u = String(url || "");
  if (!/^https:\/\//i.test(u)) throw new Error("Некорректная ссылка обновления");
  const dest = path.join(os.tmpdir(), `AvtorNadzor-Setup-${Date.now()}.exe`);
  await download(u, dest);
  const child = spawn(dest, [], { detached: true, stdio: "ignore" });
  child.unref();
  setTimeout(() => app.quit(), 1200);
  return { ok: true };
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#f6f5f1",
    autoHideMenuBar: true,
    title: "Авторский надзор",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
      // нужно, чтобы приложение могло напрямую обращаться к API Яндекс.Диска (CORS) без прокси-серверов
      webSecurity: false,
    },
  });
  mainWin = win;
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "app", "index.html"));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });
}

/**
 * Авторизация в Яндексе: отдельное окно с страницей oauth.yandex.ru.
 * После подтверждения Яндекс перенаправляет на redirect_uri с #access_token=… —
 * окно перехватывает адрес, забирает токен и закрывается.
 */
ipcMain.handle("ya-auth", async (_e, clientId) => {
  const redirect = "https://oauth.yandex.ru/verification_code";
  const url =
    "https://oauth.yandex.ru/authorize?response_type=token&force_confirm=yes&client_id=" +
    encodeURIComponent(String(clientId || "").trim()) +
    "&redirect_uri=" + encodeURIComponent(redirect);
  return new Promise((resolve) => {
    const auth = new BrowserWindow({
      width: 560,
      height: 760,
      parent: mainWin || undefined,
      modal: false,
      title: "Вход через Яндекс",
      autoHideMenuBar: true,
      icon: path.join(__dirname, "icon.png"),
      webPreferences: { contextIsolation: true },
    });
    Menu.setApplicationMenu(null);
    let done = false;
    const finish = (r) => {
      if (done) return;
      done = true;
      if (!auth.isDestroyed()) auth.close();
      resolve(r);
    };
    const check = (navUrl) => {
      if (!navUrl) return;
      const m = navUrl.match(/[#&?]access_token=([^&]+)/);
      if (m) return finish({ token: decodeURIComponent(m[1]) });
      const e = navUrl.match(/[#&?]error=([^&]+)/);
      if (e) return finish({ error: decodeURIComponent(e[1]).replace(/_/g, " ") });
    };
    auth.webContents.on("will-redirect", (_ev, u) => check(u));
    auth.webContents.on("did-navigate", (_ev, u) => check(u));
    auth.webContents.on("did-navigate-in-page", (_ev, u) => check(u));
    auth.on("closed", () => finish({ error: "" }));
    const timer = setTimeout(() => finish({ error: "Время ожидания истекло (5 минут)" }), 5 * 60 * 1000);
    auth.on("closed", () => clearTimeout(timer));
    auth.loadURL(url);
  });
});

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
