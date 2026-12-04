import type { ProviderId, UnifiedNotification } from './providers/types'

/** IPC channel 常量，主进程 / preload 共用，避免字符串手写漂移。 */
export const IPC = {
  invoke: {
    getSnapshot: 'gitifier:snapshot:get',
    refresh: 'gitifier:notifications:refresh',
    markRead: 'gitifier:notifications:mark-read',
    markAllRead: 'gitifier:notifications:mark-all-read',
    openExternal: 'gitifier:link:open',
    saveCredential: 'gitifier:credential:save',
    clearCredential: 'gitifier:credential:clear',
    testConnection: 'gitifier:credential:test',
    getSettings: 'gitifier:settings:get',
    updateSettings: 'gitifier:settings:update'
  },
  send: {
    hidePanel: 'gitifier:panel:hide'
  },
  events: {
    notificationsChanged: 'gitifier:event:notifications-changed',
    statusChanged: 'gitifier:event:status-changed'
  }
} as const

export interface Settings {
  /** 用户选择的基础轮询间隔 */
  pollIntervalMs: number
  /** 面板失焦自动隐藏 */
  hideOnBlur: boolean
  /** 开机自启，与托盘菜单 checkbox 同步 */
  launchAtLogin: boolean
}

export const POLL_INTERVAL_OPTIONS = [
  { label: '30 秒', value: 30_000 },
  { label: '1 分钟', value: 60_000 },
  { label: '5 分钟', value: 300_000 },
  { label: '15 分钟', value: 900_000 }
] as const

export const DEFAULT_SETTINGS: Settings = {
  pollIntervalMs: 60_000,
  hideOnBlur: true,
  launchAtLogin: false
}

export interface CredentialMeta {
  providerId: ProviderId
  configured: boolean
  /** 掩码后的凭据，如 ghp_••••1234；未配置为 null */
  mask: string | null
  /** 是否走 safeStorage 加密 */
  encrypted: boolean
  /** 当前机器 safeStorage 是否可用 */
  encryptionAvailable: boolean
  login: string | null
  avatarUrl: string | null
}

export interface ProviderRuntimeStatus {
  providerId: ProviderId
  /** 是否正在请求 */
  polling: boolean
  lastError: string | null
  lastSuccessAt: string | null
  nextPollAt: string | null
  /** 连续失败次数，用于展示退避状态 */
  consecutiveFailures: number
}

export interface Snapshot {
  notifications: UnifiedNotification[]
  credentials: CredentialMeta[]
  settings: Settings
  statuses: ProviderRuntimeStatus[]
  encryptionAvailable: boolean
}

export interface RefreshResult {
  snapshot: Snapshot
  /** 本次新增的未读条数，用于 UI 轻提示 */
  newCount: number
}

export interface TestConnectionResult {
  ok: boolean
  login?: string
  avatarUrl?: string
  error?: string
}

/** preload 通过 contextBridge 暴露的完整 API；渲染进程只认这个接口。 */
export interface GitifierApi {
  getSnapshot(): Promise<Snapshot>
  refresh(providerId?: ProviderId): Promise<RefreshResult>
  markRead(ids: string[]): Promise<Snapshot>
  markAllRead(providerId: ProviderId): Promise<Snapshot>
  openExternal(url: string): Promise<void>
  saveCredential(providerId: ProviderId, credential: string): Promise<CredentialMeta>
  clearCredential(providerId: ProviderId): Promise<void>
  testConnection(providerId: ProviderId): Promise<TestConnectionResult>
  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Settings>
  hidePanel(): void
  onNotificationsChanged(callback: (snapshot: Snapshot) => void): () => void
  onStatusChanged(callback: (statuses: ProviderRuntimeStatus[]) => void): () => void
}
