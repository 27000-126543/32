import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('dataAPI', {
  read: (filename: string) => ipcRenderer.invoke('data:read', filename),
  write: (filename: string, data: any) => ipcRenderer.invoke('data:write', filename, data)
})

declare global {
  interface Window {
    dataAPI: {
      read: (filename: string) => Promise<any>
      write: (filename: string, data: any) => Promise<boolean>
    }
  }
}
