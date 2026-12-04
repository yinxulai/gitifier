import { app, BrowserWindow } from 'electron'
import { AppController } from './controller'
import { registerIpcHandlers } from './ipc'
import { createTray, destroyTray, updateTrayState } from './tray'
import { createPanelWindow, hidePanel, showPanel, togglePanel } from './window'
import { setNotificationHandlers } from './notifications'
import { getSettings, updateSettings } from './store/settings'
import { IPC } from '../shared/ipc'

const APP_ID = 'com.gitifier.app'

let controller: AppController | null = null
let isQuitting = false

function applyLaunchAtLogin(enabled: boolean): void {
  // 未签名 / 未公证的 v1：只开 openAtLogin，不碰 macOS 13+ 的 SMAppService 细节
  app.setLoginItemSettings({
    openAtLogin: enabled
  })
}

function readLaunchAtLogin(): boolean {
  if (process.platform === 'linux') return getSettings().launchAtLogin
  return app.getLoginItemSettings().openAtLogin
}

function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

function bootstrap(): void {
  controller = new AppController()

  const panel = createPanelWindow({ hideOnBlur: () => getSettings().hideOnBlur })

  // 托盘
  createTray(
    {
      onTogglePanel: () => togglePanel(),
      onOpenPanel: () => showPanel(),
      onRefresh: () => {
        updateTrayState({ refreshing: true })
        void controller?.refresh().finally(() => updateTrayState({ refreshing: false }))
      },
      onToggleLaunchAtLogin: () => {
        const next = !readLaunchAtLogin()
        updateSettings({ launchAtLogin: next })
        applyLaunchAtLogin(next)
        updateTrayState({ launchAtLogin: next })
        broadcast(IPC.events.statusChanged, controller?.snapshot().statuses ?? [])
        broadcast(IPC.events.notificationsChanged, controller?.snapshot())
      },
      onQuit: () => {
        isQuitting = true
        app.quit()
      }
    },
    {
      unreadCount: 0,
      launchAtLogin: readLaunchAtLogin(),
      refreshing: false
    }
  )

  // 状态 → 托盘 + 渲染进程
  controller.onChange((snapshot) => {
    updateTrayState({ unreadCount: snapshot.notifications.filter((n) => n.unread).length })
    broadcast(IPC.events.notificationsChanged, snapshot)
  })

  controller.onStatusChange((statuses) => {
    broadcast(IPC.events.statusChanged, statuses)
  })

  // 原生通知点击后聚焦面板
  setNotificationHandlers({ onActivate: () => showPanel() })

  registerIpcHandlers({
    controller,
    applyLaunchAtLogin: (enabled) => {
      updateSettings({ launchAtLogin: enabled })
      applyLaunchAtLogin(enabled)
    }
  })

  // 设置里的开机自启以 OS 为准，启动时对齐一次
  const settings = getSettings()
  const osLaunchAtLogin = readLaunchAtLogin()
  if (settings.launchAtLogin !== osLaunchAtLogin) updateSettings({ launchAtLogin: osLaunchAtLogin })
  updateTrayState({ launchAtLogin: osLaunchAtLogin })

  controller.start()

  panel.on('closed', () => {
    // 面板被关掉不应该退出托盘应用
    if (!isQuitting) hidePanel()
  })
}

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showPanel()
  })

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId(APP_ID)
    bootstrap()

    app.on('activate', () => {
      showPanel()
    })
  })

  // 托盘常驻：关掉所有窗口也不退出
  app.on('window-all-closed', () => {
    if (isQuitting) app.quit()
  })

  app.on('before-quit', () => {
    isQuitting = true
    controller?.scheduler.stopAll()
    destroyTray()
  })
}
