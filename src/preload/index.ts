import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type GitifierApi, type Snapshot, type ProviderRuntimeStatus } from '../shared/ipc'
import type { ProviderId } from '../shared/providers/types'

/**
 * 只暴露白名单方法，绝不把 ipcRenderer 本体交出去。
 * 渲染进程拿不到任意 channel 的发送能力。
 */
const api: GitifierApi = {
  getSnapshot: () => ipcRenderer.invoke(IPC.invoke.getSnapshot),
  refresh: (providerId?: ProviderId) => ipcRenderer.invoke(IPC.invoke.refresh, providerId),
  markRead: (ids: string[]) => ipcRenderer.invoke(IPC.invoke.markRead, ids),
  markAllRead: (providerId: ProviderId) => ipcRenderer.invoke(IPC.invoke.markAllRead, providerId),
  openExternal: (url: string) => ipcRenderer.invoke(IPC.invoke.openExternal, url),
  saveCredential: (providerId: ProviderId, credential: string) =>
    ipcRenderer.invoke(IPC.invoke.saveCredential, providerId, credential),
  clearCredential: (providerId: ProviderId) =>
    ipcRenderer.invoke(IPC.invoke.clearCredential, providerId),
  testConnection: (providerId: ProviderId) =>
    ipcRenderer.invoke(IPC.invoke.testConnection, providerId),
  getSettings: () => ipcRenderer.invoke(IPC.invoke.getSettings),
  updateSettings: (patch) => ipcRenderer.invoke(IPC.invoke.updateSettings, patch),
  hidePanel: () => ipcRenderer.send(IPC.send.hidePanel),
  onNotificationsChanged: (callback) => {
    const listener = (_event: IpcRendererEvent, snapshot: Snapshot): void => callback(snapshot)
    ipcRenderer.on(IPC.events.notificationsChanged, listener)
    return () => ipcRenderer.removeListener(IPC.events.notificationsChanged, listener)
  },
  onStatusChanged: (callback) => {
    const listener = (_event: IpcRendererEvent, statuses: ProviderRuntimeStatus[]): void =>
      callback(statuses)
    ipcRenderer.on(IPC.events.statusChanged, listener)
    return () => ipcRenderer.removeListener(IPC.events.statusChanged, listener)
  }
}

contextBridge.exposeInMainWorld('gitifier', api)
