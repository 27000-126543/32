"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("dataAPI", {
  read: (filename) => electron.ipcRenderer.invoke("data:read", filename),
  write: (filename, data) => electron.ipcRenderer.invoke("data:write", filename, data)
});
