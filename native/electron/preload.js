// Мост между интерфейсом и оболочкой Electron: авторизация в Яндексе в отдельном окне.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("anDesktop", {
  yaAuth: (clientId) => ipcRenderer.invoke("ya-auth", clientId),
});
