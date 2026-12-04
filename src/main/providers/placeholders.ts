import type { ProviderAdapter, ProviderId } from '../../shared/providers/types'

/**
 * 尚未实现的 provider 占位。
 *
 * 刻意不放进 registry：UI 用 `ENABLED_PROVIDER_IDS` 判断谁可用，
 * 占位实现只保证类型上「每个 ProviderId 都有适配器」这件事可被穷举检查。
 */
export function createStubAdapter(id: ProviderId, displayName: string): ProviderAdapter {
  const notImplemented = (): never => {
    throw new Error(`${displayName}: not implemented`)
  }

  return {
    id,
    displayName,
    whoami: notImplemented,
    listUnread: notImplemented,
    markRead: notImplemented
  }
}
