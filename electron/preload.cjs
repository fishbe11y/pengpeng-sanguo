// 渲染层唯一的桥:window.sanguoSteam(见 src/platform/bridge.ts)。
// sandbox 默认开启,preload 里只允许 contextBridge/ipcRenderer。
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sanguoSteam", {
  readSave: (kind) => ipcRenderer.invoke("sanguo:save-read", kind),
  writeSave: (kind, json) => ipcRenderer.invoke("sanguo:save-write", kind, json),
  clearSave: (kind) => ipcRenderer.invoke("sanguo:save-clear", kind),
  unlockAchievement: (id) => ipcRenderer.invoke("sanguo:ach-unlock", id),
  setRichPresence: (status) => ipcRenderer.invoke("sanguo:rich-presence", status),
});
