// Оболочка Windows-приложения (Electron). Загружает собранный index.html (одним файлом) из папки app/.
const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("path");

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
      // нужно, чтобы приложение могло напрямую обращаться к API Яндекс.Диска (CORS) без прокси-серверов
      webSecurity: false,
    },
  });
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

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
