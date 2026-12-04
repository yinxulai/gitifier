import type { ProviderAdapter, ProviderId } from '../../shared/providers/types'
import { PROVIDER_DISPLAY_NAMES } from '../../shared/providers/types'
import { githubAdapter } from './github'
import { createStubAdapter } from './placeholders'

/** 真正可用的 registry —— 只有实现完成的 provider 进来 */
export const registry: Partial<Record<ProviderId, ProviderAdapter>> = {
  github: githubAdapter
}

/** 所有 provider 的占位（含未实现），供 UI 渲染灰显卡片 / 穷举检查 */
export const allAdapters: Record<ProviderId, ProviderAdapter> = {
  github: githubAdapter,
  gitlab: createStubAdapter('gitlab', PROVIDER_DISPLAY_NAMES.gitlab),
  gitee: createStubAdapter('gitee', PROVIDER_DISPLAY_NAMES.gitee),
  gitea: createStubAdapter('gitea', PROVIDER_DISPLAY_NAMES.gitea)
}

export const enabledProviderIds: ProviderId[] = (Object.keys(registry) as ProviderId[]).sort()

export function getAdapter(providerId: ProviderId): ProviderAdapter | undefined {
  return registry[providerId]
}

export function isProviderEnabled(providerId: ProviderId): boolean {
  return enabledProviderIds.includes(providerId)
}
