"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("forgeElectron", {
  getVersion:   () => ipcRenderer.invoke("get-version"),
  getPlatform:  () => ipcRenderer.invoke("get-platform"),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  isElectron: true,
});
