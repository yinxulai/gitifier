/**
 * Provider 适配层的公共契约。
 *
 * 这一层刻意不依赖 electron / DOM，主进程和渲染进程都能引用，
 * 所以它只能包含类型和纯函数。
 */

export type ProviderId = 'github' | 'gitlab' | 'gitee' | 'gitea'

export type NotificationReason =
  | 'review_requested'
  | 'assign'
  | 'mention'
  | 'team_mention'
  | 'ci_activity'
  | 'comment'
  | 'state_change'
  | 'subscribed'
  | 'other'

export interface UnifiedNotification {
  /** provider 内唯一，形如 `github:123456` */
  id: string
  providerId: ProviderId
  title: string
  /** 仓库全名 / 项目路径 */
  subtitle?: string
  reason: NotificationReason
  /** 点击打开的网页地址 */
  url: string
  unread: boolean
  /** ISO 时间字符串 */
  updatedAt: string
  /** 原始响应用于调试 */
  raw?: unknown
}

export interface WhoAmIResult {
  login: string
  avatarUrl?: string
}

export interface ListUnreadInput {
  credential: string
  /** 条件请求用，上一次成功响应的 etag */
  etag?: string
  signal?: AbortSignal
}

export interface ListUnreadResult {
  notifications: UnifiedNotification[]
  etag?: string
  /** 304：内容未变化 */
  notModified?: boolean
  /** provider 建议的轮询间隔（来自响应头等），调用方应尊重 */
  pollIntervalMs?: number
}

export interface ProviderAdapter {
  readonly id: ProviderId
  readonly displayName: string
  /** 校验凭据并返回账号信息（用户名/头像 URL） */
  whoami(credential: string): Promise<WhoAmIResult>
  /** 拉未读。etag 用于条件请求，返回 notModified 时不重置计时 */
  listUnread(input: ListUnreadInput): Promise<ListUnreadResult>
  /** 标记已读；ids 为空时表示「全部已读」 */
  markRead(credential: string, ids: string[], signal?: AbortSignal): Promise<void>
}

/** 未实现 provider 的统一错误，UI 依赖 code 做提示 */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly providerId: ProviderId,
    readonly status?: number
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}

export const PROVIDER_IDS: readonly ProviderId[] = ['github', 'gitlab', 'gitee', 'gitea']

export const PROVIDER_DISPLAY_NAMES: Record<ProviderId, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  gitee: 'Gitee',
  gitea: 'Gitea'
}
