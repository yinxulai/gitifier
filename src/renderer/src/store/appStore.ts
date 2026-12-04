import { create } from 'zustand'
import type {
  CredentialMeta,
  ProviderRuntimeStatus,
  Settings,
  Snapshot,
  TestConnectionResult
} from '@shared/ipc'
import type { ProviderId, UnifiedNotification } from '@shared/providers/types'

export type View = 'list' | 'settings'

interface AppState {
  view: View
  /** 首次快照还没回来 */
  loading: boolean
  refreshing: boolean
  snapshot: Snapshot | null
  statuses: ProviderRuntimeStatus[]
  loadError: string | null
  /** 最近一次操作失败的提示，展示在列表顶部 */
  actionError: string | null

  init: () => Promise<void>
  setView: (view: View) => void
  refresh: () => Promise<void>
  openNotification: (item: UnifiedNotification) => Promise<void>
  markAllRead: (providerId: ProviderId) => Promise<void>
  saveCredential: (providerId: ProviderId, credential: string) => Promise<CredentialMeta>
  clearCredential: (providerId: ProviderId) => Promise<void>
  testConnection: (providerId: ProviderId) => Promise<TestConnectionResult>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  dismissActionError: () => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const useAppStore = create<AppState>((set, get) => ({
  view: 'list',
  loading: true,
  refreshing: false,
  snapshot: null,
  statuses: [],
  loadError: null,
  actionError: null,

  init: async () => {
    try {
      const snapshot = await window.gitifier.getSnapshot()
      set({ snapshot, statuses: snapshot.statuses, loading: false, loadError: null })

      // 主进程推送：状态变化 / 通知变化
      window.gitifier.onNotificationsChanged((next) => {
        set({ snapshot: next, statuses: next.statuses })
      })
      window.gitifier.onStatusChanged((statuses) => set({ statuses }))
    } catch (error) {
      set({ loading: false, loadError: errorMessage(error) })
    }
  },

  setView: (view) => set({ view }),

  refresh: async () => {
    if (get().refreshing) return
    set({ refreshing: true, actionError: null })
    try {
      const result = await window.gitifier.refresh()
      set({ snapshot: result.snapshot, statuses: result.snapshot.statuses, loadError: null })
    } catch (error) {
      set({ actionError: errorMessage(error) })
    } finally {
      set({ refreshing: false })
    }
  },

  openNotification: async (item) => {
    try {
      if (item.url) await window.gitifier.openExternal(item.url)
      if (item.unread) {
        const snapshot = await window.gitifier.markRead([item.id])
        set({ snapshot, statuses: snapshot.statuses })
      }
    } catch (error) {
      set({ actionError: errorMessage(error) })
    }
  },

  markAllRead: async (providerId) => {
    try {
      const snapshot = await window.gitifier.markAllRead(providerId)
      set({ snapshot, statuses: snapshot.statuses })
    } catch (error) {
      set({ actionError: errorMessage(error) })
    }
  },

  saveCredential: async (providerId, credential) => {
    set({ actionError: null })
    try {
      const meta = await window.gitifier.saveCredential(providerId, credential)
      const snapshot = await window.gitifier.getSnapshot()
      set({ snapshot, statuses: snapshot.statuses })
      return meta
    } catch (error) {
      set({ actionError: errorMessage(error) })
      throw error
    }
  },

  clearCredential: async (providerId) => {
    try {
      await window.gitifier.clearCredential(providerId)
      const snapshot = await window.gitifier.getSnapshot()
      set({ snapshot, statuses: snapshot.statuses })
    } catch (error) {
      set({ actionError: errorMessage(error) })
    }
  },

  testConnection: (providerId) => window.gitifier.testConnection(providerId),

  updateSettings: async (patch) => {
    try {
      const settings = await window.gitifier.updateSettings(patch)
      const snapshot = get().snapshot
      set({ snapshot: snapshot ? { ...snapshot, settings } : snapshot })
    } catch (error) {
      set({ actionError: errorMessage(error) })
    }
  },

  dismissActionError: () => set({ actionError: null })
}))
