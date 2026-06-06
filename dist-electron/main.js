"use strict";
const electron = require("electron");
const path = require("path");
const fs = require("fs");
const isDev = !electron.app.isPackaged;
function createWindow() {
  const win = new electron.BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1200,
    minHeight: 800,
    title: "城市智慧交通信号灯与公交调度系统",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true
    }
  });
  if (isDev) {
    win.loadURL("http://localhost:5173");
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}
const dataDir = path.join(electron.app.getPath("userData"), "data");
function ensureDataDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}
function getDataPath(filename) {
  return path.join(dataDir, `${filename}.json`);
}
electron.ipcMain.handle("data:read", (_event, filename) => {
  ensureDataDir();
  const path2 = getDataPath(filename);
  if (!fs.existsSync(path2)) {
    return null;
  }
  const content = fs.readFileSync(path2, "utf-8");
  return JSON.parse(content);
});
electron.ipcMain.handle("data:write", (_event, filename, data) => {
  ensureDataDir();
  const path2 = getDataPath(filename);
  fs.writeFileSync(path2, JSON.stringify(data, null, 2), "utf-8");
  return true;
});
electron.app.whenReady().then(() => {
  createWindow();
  electron.app.on("activate", () => {
    if (electron.BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
