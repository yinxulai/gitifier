import { ipcMain, shell } from 'electron'
import type { ProviderId } from '../shared/providers/types'
import { IPC, type Settings } from '../shared/ipc'
import type { AppController } from './controller'
import { hidePanel } from './window'
import { updateTrayState } from './tray'

export interface IpcContext {
  controller: AppController
  applyLaunchAtLogin(enabled: boolean): void
}

/** 全部走 ipcMain.handle，preload 里不暴露 ipcRenderer 本体 */
export function registerIpcHandlers({ controller, applyLaunchAtLogin }: IpcContext): void {
  ipcMain.handle(IPC.invoke.getSnapshot, () => controller.snapshot())

  ipcMain.handle(IPC.invoke.refresh, async (_event, providerId?: ProviderId) => {
    const before = controller.unreadCount()
    const snapshot = await controller.refresh(providerId)
    return { snapshot, newCount: Math.max(controller.unreadCount() - before, 0) }
  })

  ipcMain.handle(IPC.invoke.markRead, async (_event, ids: string[]) => {
    if (!Array.isArray(ids)) throw new Error('ids 必须是数组')
    return controller.markRead(ids)
  })

  ipcMain.handle(IPC.invoke.markAllRead, async (_event, providerId: ProviderId) =>
    controller.markAllRead(providerId)
  )

  ipcMain.handle(IPC.invoke.openExternal, async (_event, url: string) => {
    // 只允许 http(s)，避免 file:// 之类的意外打开
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`不支持的链接协议：${parsed.protocol}`)
    }
    await shell.openExternal(url)
  })

  ipcMain.handle(IPC.invoke.saveCredential, async (_event, providerId: ProviderId, credential: string) =>
    controller.saveCredential(providerId, credential)
  )

  ipcMain.handle(IPC.invoke.clearCredential, async (_event, providerId: ProviderId) => {
    controller.clearCredential(providerId)
  })

  ipcMain.handle(IPC.invoke.testConnection, async (_event, providerId: ProviderId) =>
    controller.testConnection(providerId)
  )

  ipcMain.handle(IPC.invoke.getSettings, () => controller.snapshot().settings)

  ipcMain.handle(IPC.invoke.updateSettings, async (_event, patch: Partial<Settings>) => {
    const next = controller.applySettings(patch)
    if (patch.launchAtLogin !== undefined) applyLaunchAtLogin(next.launchAtLogin)
    updateTrayState({ launchAtLogin: next.launchAtLogin })
    return next
  })

  ipcMain.on(IPC.send.hidePanel, () => hidePanel())
}
