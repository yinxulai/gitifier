import type { ProviderId, UnifiedNotification } from '../shared/providers/types'
import type {
  CredentialMeta,
  ProviderRuntimeStatus,
  Settings,
  Snapshot,
  TestConnectionResult
} from '../shared/ipc'
import { getAdapter, enabledProviderIds } from './providers'
import {
  clearCredential,
  getCredential,
  isEncryptionAvailable,
  maskCredential,
  setCredential
} from './store/credentials'
import { getSettings, updateSettings } from './store/settings'
import { PollScheduler, type PollOutcome } from './scheduler'
import { showNativeNotification } from './notifications'

type ChangeListener = (snapshot: Snapshot) => void
type StatusListener = (statuses: ProviderRuntimeStatus[]) => void

interface ProviderRuntime {
  notifications: UnifiedNotification[]
  etag?: string
  status: ProviderRuntimeStatus
  /** 第一次成功拉取只做基线，不弹通知，避免一启动就刷屏 */
  primed: boolean
}

function emptyStatus(providerId: ProviderId): ProviderRuntimeStatus {
  return {
    providerId,
    polling: false,
    lastError: null,
    lastSuccessAt: null,
    nextPollAt: null,
    consecutiveFailures: 0
  }
}

/**
 * 应用状态中枢：谁在轮询、当前有哪些通知、凭据长什么样。
 * 主进程里唯一持有可变状态的地方；IPC / 托盘 / 通知都从它读。
 */
export class AppController {
  private readonly runtime = new Map<ProviderId, ProviderRuntime>()
  private readonly changeListeners = new Set<ChangeListener>()
  private readonly statusListeners = new Set<StatusListener>()

  readonly scheduler = new PollScheduler({
    run: (providerId) => this.poll(providerId),
    onOutcome: (outcome) => this.handleOutcome(outcome),
    onSchedule: (providerId, nextRunAt) => {
      const entry = this.runtime.get(providerId)
      if (!entry) return
      entry.status.nextPollAt = nextRunAt ? nextRunAt.toISOString() : null
      this.emitStatus()
    }
  })

  constructor() {
    for (const providerId of enabledProviderIds) {
      this.runtime.set(providerId, {
        notifications: [],
        status: emptyStatus(providerId),
        primed: false
      })
    }
  }

  start(): void {
    const settings = getSettings()
    for (const providerId of enabledProviderIds) {
      if (!getCredential(providerId)) continue
      this.scheduler.configure(providerId, settings.pollIntervalMs)
      void this.scheduler.trigger(providerId)
    }
  }

  onChange(listener: ChangeListener): () => void {
    this.changeListeners.add(listener)
    return () => this.changeListeners.delete(listener)
  }

  onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  snapshot(): Snapshot {
    const notifications = [...this.runtime.values()].flatMap((entry) => entry.notifications)
    const statuses = [...this.runtime.values()].map((entry) => entry.status)

    return {
      notifications,
      statuses,
      settings: getSettings(),
      credentials: enabledProviderIds.map((providerId) => this.credentialMeta(providerId)),
      encryptionAvailable: isEncryptionAvailable()
    }
  }

  unreadCount(): number {
    return [...this.runtime.values()]
      .flatMap((entry) => entry.notifications)
      .filter((item) => item.unread).length
  }

  async refresh(providerId?: ProviderId): Promise<Snapshot> {
    const targets = providerId ? [providerId] : enabledProviderIds

    await Promise.all(
      targets
        .filter((id) => getCredential(id))
        .map(async (id) => {
          // 已在跑就不重复触发（scheduler 内部也去重，这里省一次 await）
          await this.scheduler.trigger(id)
        })
    )

    return this.snapshot()
  }

  async markRead(ids: string[]): Promise<Snapshot> {
    const grouped = new Map<ProviderId, string[]>()

    for (const id of ids) {
      const providerId = id.split(':')[0] as ProviderId
      if (!this.runtime.has(providerId)) continue
      const list = grouped.get(providerId) ?? []
      list.push(id)
      grouped.set(providerId, list)
    }

    for (const [providerId, providerIds] of grouped) {
      const adapter = getAdapter(providerId)
      const credential = getCredential(providerId)
      if (!adapter || !credential) continue

      try {
        await adapter.markRead(credential.secret, providerIds)
        const entry = this.runtime.get(providerId)
        if (entry) {
          entry.notifications = entry.notifications.map((item) =>
            providerIds.includes(item.id) ? { ...item, unread: false } : item
          )
        }
      } catch (error) {
        this.setError(providerId, error)
      }
    }

    return this.emitChange()
  }

  async markAllRead(providerId: ProviderId): Promise<Snapshot> {
    const adapter = getAdapter(providerId)
    const credential = getCredential(providerId)
    if (!adapter || !credential) return this.snapshot()

    try {
      await adapter.markRead(credential.secret, [])
      const entry = this.runtime.get(providerId)
      if (entry) {
        entry.notifications = entry.notifications.map((item) => ({ ...item, unread: false }))
      }
    } catch (error) {
      this.setError(providerId, error)
    }

    return this.emitChange()
  }

  async saveCredential(providerId: ProviderId, credential: string): Promise<CredentialMeta> {
    const adapter = getAdapter(providerId)
    if (!adapter) throw new Error(`${providerId} 尚未支持`)

    const secret = credential.trim()
    if (!secret) throw new Error('凭据不能为空')

    // 先验证再落盘，避免存进一个错的 token
    const whoami = await adapter.whoami(secret)
    setCredential(providerId, secret, { login: whoami.login, avatarUrl: whoami.avatarUrl })

    const entry = this.runtime.get(providerId)
    if (entry) {
      entry.status.lastError = null
      entry.primed = false
    }

    this.scheduler.configure(providerId, getSettings().pollIntervalMs)
    await this.scheduler.trigger(providerId)

    return this.credentialMeta(providerId)
  }

  clearCredential(providerId: ProviderId): void {
    clearCredential(providerId)
    this.scheduler.stop(providerId)

    const entry = this.runtime.get(providerId)
    if (entry) {
      entry.notifications = []
      entry.etag = undefined
      entry.status = emptyStatus(providerId)
      entry.primed = false
    }

    this.emitChange()
  }

  async testConnection(providerId: ProviderId): Promise<TestConnectionResult> {
    const adapter = getAdapter(providerId)
    if (!adapter) return { ok: false, error: `${providerId} 尚未支持` }

    const stored = getCredential(providerId)
    if (!stored) return { ok: false, error: '还没有配置凭据' }

    try {
      const whoami = await adapter.whoami(stored.secret)
      return { ok: true, login: whoami.login, avatarUrl: whoami.avatarUrl }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  applySettings(patch: Partial<Settings>): Settings {
    const next = updateSettings(patch)

    if (patch.pollIntervalMs !== undefined) {
      for (const providerId of enabledProviderIds) {
        if (getCredential(providerId)) this.scheduler.configure(providerId, next.pollIntervalMs)
      }
    }

    this.emitChange()
    return next
  }

  private credentialMeta(providerId: ProviderId): CredentialMeta {
    const stored = getCredential(providerId)
    return {
      providerId,
      configured: stored !== null,
      mask: stored ? maskCredential(stored.secret) : null,
      encrypted: stored?.encrypted ?? false,
      encryptionAvailable: isEncryptionAvailable(),
      login: stored?.login ?? null,
      avatarUrl: stored?.avatarUrl ?? null
    }
  }

  private async poll(providerId: ProviderId): Promise<{ notModified?: boolean }> {
    const adapter = getAdapter(providerId)
    const credential = getCredential(providerId)

    if (!adapter || !credential) return { notModified: true }

    const entry = this.runtime.get(providerId)
    if (!entry) return { notModified: true }

    entry.status.polling = true
    this.emitStatus()

    try {
      const result = await adapter.listUnread({
        credential: credential.secret,
        etag: entry.etag
      })

      if (!result.notModified) {
        entry.notifications = result.notifications
        entry.etag = result.etag
        this.dispatchNotifications(providerId, result.notifications)
      }

      return { notModified: result.notModified }
    } finally {
      entry.status.polling = false
    }
  }

  /** 首次成功只建基线；之后把「新出现的未读 id」弹成系统通知 */
  private dispatchNotifications(
    providerId: ProviderId,
    notifications: UnifiedNotification[]
  ): void {
    const entry = this.runtime.get(providerId)
    if (!entry) return

    const unread = notifications.filter((item) => item.unread)

    if (!entry.primed) {
      entry.primed = true
      this.emitChange()
      return
    }

    const known = new Set(entry.notifications.map((item) => item.id))
    entry.notifications = notifications

    for (const item of unread) {
      if (known.has(item.id)) continue
      showNativeNotification(item)
    }

    this.emitChange()
  }

  private handleOutcome(outcome: PollOutcome): void {
    const entry = this.runtime.get(outcome.providerId)
    if (!entry) return

    if (outcome.ok) {
      entry.status.lastError = null
      entry.status.lastSuccessAt = new Date().toISOString()
      entry.status.consecutiveFailures = 0
    } else {
      entry.status.lastError = outcome.error ?? '未知错误'
      entry.status.consecutiveFailures += 1
    }

    this.emitStatus()
    this.emitChange()
  }

  private setError(providerId: ProviderId, error: unknown): void {
    const entry = this.runtime.get(providerId)
    if (!entry) return
    entry.status.lastError = error instanceof Error ? error.message : String(error)
    this.emitStatus()
  }

  private emitChange(): Snapshot {
    const snapshot = this.snapshot()
    for (const listener of this.changeListeners) listener(snapshot)
    return snapshot
  }

  private emitStatus(): void {
    const statuses = [...this.runtime.values()].map((entry) => entry.status)
    for (const listener of this.statusListeners) listener(statuses)
  }
}
