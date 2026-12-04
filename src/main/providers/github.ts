import {
  ProviderError,
  type ListUnreadInput,
  type ListUnreadResult,
  type ProviderAdapter,
  type UnifiedNotification,
  type WhoAmIResult
} from '../../shared/providers/types'
import { mapGithubReason, toHumanUrl } from '../../shared/providers/github-url'

const API_BASE = 'https://api.github.com'
const DEFAULT_POLL_INTERVAL_MS = 60_000
/** GitHub 建议的轮询间隔可能很短，这里兜一个下限，避免被响应头带偏 */
const MIN_POLL_INTERVAL_MS = 15_000

interface GithubApiNotification {
  id: string
  unread: boolean
  reason: string | null
  updated_at: string
  subject: {
    title: string
    url: string | null
    latest_comment_url: string | null
    type: string
  } | null
  repository: {
    full_name: string
    html_url: string
  } | null
}

function authHeaders(credential: string): Record<string, string> {
  return {
    Authorization: `Bearer ${credential}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  }
}

/** 从 x-poll-interval（秒）读出建议间隔 */
export function readPollIntervalMs(headers: Headers): number | undefined {
  const raw = headers.get('x-poll-interval')
  if (!raw) return undefined
  const seconds = Number.parseInt(raw, 10)
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined
  return Math.max(seconds * 1000, MIN_POLL_INTERVAL_MS)
}

async function describeFailure(action: string, response: Response): Promise<string> {
  let detail = ''
  try {
    const body = (await response.json()) as { message?: string }
    if (body?.message) detail = body.message
  } catch {
    // 响应体不是 JSON（比如网关错误页），忽略
  }

  if (response.status === 401) return `${action}：凭据无效或已过期（401）`
  if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    const resetAt = response.headers.get('x-ratelimit-reset')
    const reset = resetAt ? new Date(Number(resetAt) * 1000).toLocaleTimeString() : '稍后'
    return `${action}：触发 GitHub 速率限制，${reset} 重置`
  }
  return detail ? `${action}：${response.status} ${detail}` : `${action}：HTTP ${response.status}`
}

/** `github:123456` / `123456` → `123456` */
function stripPrefix(id: string): string {
  const index = id.indexOf(':')
  return index === -1 ? id : id.slice(index + 1)
}

export function normalizeGithubNotification(input: GithubApiNotification): UnifiedNotification {
  const reason = mapGithubReason(input.reason)
  const htmlUrl = toHumanUrl(input.subject, input.repository)

  return {
    id: `github:${input.id}`,
    providerId: 'github',
    title: input.subject?.title ?? '(无标题)',
    subtitle: input.repository?.full_name,
    reason,
    url: htmlUrl,
    unread: input.unread,
    updatedAt: input.updated_at,
    raw: input
  }
}

export const githubAdapter: ProviderAdapter = {
  id: 'github',
  displayName: 'GitHub',

  async whoami(credential: string): Promise<WhoAmIResult> {
    const response = await fetch(`${API_BASE}/user`, { headers: authHeaders(credential) })
    if (!response.ok) throw new ProviderError(await describeFailure('校验凭据失败', response), 'github')

    const body = (await response.json()) as { login?: string; avatar_url?: string }
    if (!body.login) throw new ProviderError('GitHub 返回的账号信息不完整', 'github')

    return { login: body.login, avatarUrl: body.avatar_url }
  },

  async listUnread({ credential, etag, signal }: ListUnreadInput): Promise<ListUnreadResult> {
    const headers = authHeaders(credential)
    if (etag) headers['If-None-Match'] = etag

    const response = await fetch(`${API_BASE}/notifications?all=false&per_page=50`, {
      headers,
      signal
    })

    if (response.status === 304) {
      return {
        notifications: [],
        etag,
        notModified: true,
        pollIntervalMs: readPollIntervalMs(response.headers) ?? DEFAULT_POLL_INTERVAL_MS
      }
    }

    if (!response.ok) {
      throw new ProviderError(await describeFailure('拉取通知失败', response), 'github', response.status)
    }

    const payload = (await response.json()) as GithubApiNotification[]
    const notifications = payload
      .filter((item) => item.id)
      .map((item) => normalizeGithubNotification(item))

    return {
      notifications,
      etag: response.headers.get('etag') ?? undefined,
      pollIntervalMs: readPollIntervalMs(response.headers) ?? DEFAULT_POLL_INTERVAL_MS
    }
  },

  async markRead(credential: string, ids: string[], signal?: AbortSignal): Promise<void> {
    const headers = authHeaders(credential)

    // ids 为空 = 全部已读。GitHub 的「mark all as read」是 PUT /notifications。
    if (ids.length === 0) {
      const response = await fetch(`${API_BASE}/notifications`, { method: 'PUT', headers, signal })
      if (!response.ok) throw new ProviderError(await describeFailure('全部已读失败', response), 'github')
      return
    }

    for (const rawId of ids) {
      const response = await fetch(`${API_BASE}/notifications/threads/${stripPrefix(rawId)}`, {
        method: 'PATCH',
        headers,
        signal
      })
      // 404 表示线程已被其他地方处理，不算失败
      if (!response.ok && response.status !== 404) {
        throw new ProviderError(await describeFailure('标记已读失败', response), 'github', response.status)
      }
    }
  }
}
