import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'node:path'

const PANEL_WIDTH = 400
const PANEL_HEIGHT = 560
/** 窗口与屏幕边缘 / 托盘之间的缝隙 */
const EDGE_GAP = 8

let panel: BrowserWindow | null = null

export function getPanelWindow(): BrowserWindow | null {
  return panel
}

export function isPanelVisible(): boolean {
  return panel?.isVisible() ?? false
}

/** 贴右下角（Windows 任务栏 / macOS 菜单栏图标附近），够用且稳定 */
function positionPanel(window: BrowserWindow): void {
  const cursor = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursor)
  const { workArea } = display

  const x = Math.round(workArea.x + workArea.width - PANEL_WIDTH - EDGE_GAP)
  const y = Math.round(workArea.y + workArea.height - PANEL_HEIGHT - EDGE_GAP)

  window.setPosition(Math.max(workArea.x, x), Math.max(workArea.y, y), false)
}

export function createPanelWindow(options: { hideOnBlur: () => boolean }): BrowserWindow {
  const isMac = process.platform === 'darwin'

  panel = new BrowserWindow({
    width: PANEL_WIDTH,
    height: PANEL_HEIGHT,
    show: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // macOS 用 hiddenInset 保留红绿灯但不画标题栏；Windows 直接无边框
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 12, y: 14 } }
      : { frame: false }),
    backgroundColor: isMac ? '#00000000' : '#1c1c1e',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  panel.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  panel.on('blur', () => {
    if (options.hideOnBlur()) panel?.hide()
  })

  // 外部链接一律走系统浏览器，绝不在应用内开新窗口
  panel.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (devServerUrl) {
    void panel.loadURL(devServerUrl)
  } else {
    void panel.loadFile(join(__dirname, '../renderer/index.html'))
  }

  panel.once('ready-to-show', () => {
    positionPanel(panel!)
  })

  panel.on('closed', () => {
    panel = null
  })

  return panel
}

export function showPanel(): void {
  if (!panel) return
  if (panel.isMinimized()) panel.restore()
  positionPanel(panel)
  panel.show()
  panel.focus()
}

export function hidePanel(): void {
  panel?.hide()
}

export function togglePanel(): void {
  if (isPanelVisible()) hidePanel()
  else showPanel()
}
