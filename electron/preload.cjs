const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tftDesktop", {
  isDesktop: true,
  openExternalBrowser: () => ipcRenderer.invoke("desktop:open-browser"),
  toggleFullscreen: () => ipcRenderer.invoke("desktop:toggle-fullscreen"),
  getServerUrl: () => ipcRenderer.invoke("desktop:get-url"),
  getAppVersion: () => ipcRenderer.invoke("desktop:get-version"),
});
