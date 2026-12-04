import { Menu, Tray, app, nativeImage, type NativeImage } from 'electron'
import { join } from 'node:path'

export interface TrayCallbacks {
  onTogglePanel(): void
  onOpenPanel(): void
  onRefresh(): void
  onToggleLaunchAtLogin(): void
  onQuit(): void
}

export interface TrayState {
  unreadCount: number
  launchAtLogin: boolean
  refreshing: boolean
}

/**
 * 图标是 `scripts/make-icons.sh` 生成的静态文件，运行时按名字取。
 *
 * 刻意不在构建期 `?asset` 引入：图标缺失不应该让 `pnpm build` 失败 ——
 * 一个占位资源的问题是「难看」，不是「编译不过」。缺失时退化成空图标并打日志。
 */
function resourcesDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'resources')
    : join(__dirname, '../../resources')
}

function icon(name: string): NativeImage {
  const image = nativeImage.createFromPath(join(resourcesDir(), name))
  if (image.isEmpty()) {
    console.warn(`[tray] 图标缺失：${name}，先跑 bash scripts/make-icons.sh`)
  }
  return image
}

/**
 * macOS 用模板图（纯黑 + alpha），系统按菜单栏明暗自动反色。
 * 代价是只能单色，所以「未读」用「G + 实心圆点」的第二张模板图表达，
 * 而不是彩色红点 —— 彩色图在明暗两种菜单栏里必有一种不可读。
 * Windows 用彩色图，未读版本是真的红点。同名 `@2x` 由 nativeImage 自动按 DPI 选中。
 */
function buildIcon(unread: boolean): NativeImage {
  const isMac = process.platform === 'darwin'
  const name = isMac
    ? unread
      ? 'trayUnreadTemplate.png'
      : 'trayTemplate.png'
    : unread
      ? 'trayIconUnread.png'
      : 'trayIcon.png'

  const image = icon(name)
  if (isMac) image.setTemplateImage(true)
  return image
}

function buildMenu(): Menu {
  return Menu.buildFromTemplate([
    { label: '打开面板', click: () => callbacks?.onOpenPanel() },
    {
      label: state.refreshing ? '正在刷新…' : '立即刷新',
      enabled: !state.refreshing,
      click: () => callbacks?.onRefresh()
    },
    { type: 'separator' },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: state.launchAtLogin,
      click: () => callbacks?.onToggleLaunchAtLogin()
    },
    { type: 'separator' },
    { label: `Gitifier ${app.getVersion()}`, enabled: false },
    { label: '退出', click: () => callbacks?.onQuit() }
  ])
}

let tray: Tray | null = null
let state: TrayState = { unreadCount: 0, launchAtLogin: false, refreshing: false }
let callbacks: TrayCallbacks | null = null

export function createTray(nextCallbacks: TrayCallbacks, initial: TrayState): Tray {
  callbacks = nextCallbacks
  state = initial

  tray = new Tray(buildIcon(state.unreadCount > 0))
  tray.setToolTip('Gitifier')

  // 左键切换面板
  tray.on('click', () => callbacks?.onTogglePanel())
  // 右键弹菜单。macOS 上用 setContextMenu 会让左键也弹菜单，所以手动处理。
  tray.on('right-click', () => tray?.popUpContextMenu(buildMenu()))

  return tray
}

export function updateTrayState(patch: Partial<TrayState>): void {
  state = { ...state, ...patch }
  if (!tray) return

  tray.setImage(buildIcon(state.unreadCount > 0))
  tray.setToolTip(state.unreadCount > 0 ? `Gitifier · ${state.unreadCount} 条未读` : 'Gitifier')
  // 菜单是快照，状态变化后必须重建，否则 checkbox / 文案停在旧值
  tray.setContextMenu(buildMenu())
}

export function destroyTray(): void {
  tray?.destroy()
  tray = null
}
