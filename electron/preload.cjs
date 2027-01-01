const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tftDesktop", {
  isDesktop: true,
  openExternalBrowser: () => ipcRenderer.invoke("desktop:open-browser"),
  toggleFullscreen: () => ipcRenderer.invoke("desktop:toggle-fullscreen"),
  getServerUrl: () => ipcRenderer.invoke("desktop:get-url"),
  getAppVersion: () => ipcRenderer.invoke("desktop:get-version"),
  getLanStatus: () => ipcRenderer.invoke("desktop:get-lan-status"),
  toggleLanServer: (enable) => ipcRenderer.invoke("desktop:toggle-lan-server", enable),
});
