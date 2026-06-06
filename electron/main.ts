import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import fs from 'fs'

const isDev = !app.isPackaged

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1200,
    minHeight: 800,
    title: '城市智慧交通信号灯与公交调度系统',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(join(__dirname, '../dist/index.html'))
  }
}

const dataDir = join(app.getPath('userData'), 'data')

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true })
  }
}

function getDataPath(filename: string) {
  return join(dataDir, `${filename}.json`)
}

ipcMain.handle('data:read', (_event, filename: string) => {
  ensureDataDir()
  const path = getDataPath(filename)
  if (!fs.existsSync(path)) {
    return null
  }
  const content = fs.readFileSync(path, 'utf-8')
  return JSON.parse(content)
})

ipcMain.handle('data:write', (_event, filename: string, data: any) => {
  ensureDataDir()
  const path = getDataPath(filename)
  fs.writeFileSync(path, JSON.stringify(data, null, 2), 'utf-8')
  return true
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
