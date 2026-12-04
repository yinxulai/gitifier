/**
 * GitHub notifications API 的 URL 归一化。
 *
 * `GET /notifications` 返回的 `subject.url` 是 API 地址（api.github.com），
 * 不能直接给用户点。这里把它翻译成 github.com 上人类可读的网页地址。
 *
 * 全部是纯函数，方便单测；解析不了的一律退回 repository.html_url。
 */

import type { NotificationReason } from './types'

export const GITHUB_API_HOST = 'api.github.com'
export const GITHUB_WEB_BASE = 'https://github.com'

export interface SubjectLike {
  url?: string | null
  latest_comment_url?: string | null
  type?: string | null
}

export interface RepositoryLike {
  html_url?: string | null
  full_name?: string | null
}

export interface ParsedRepoApiUrl {
  owner: string
  repo: string
  /** `repos/{owner}/{repo}/` 之后的路径段 */
  rest: string[]
}

/** 解析 `https://api.github.com/repos/{owner}/{repo}/...`，不是这种形状就返回 null */
export function parseRepoApiUrl(url: string | null | undefined): ParsedRepoApiUrl | null {
  if (!url) return null

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }

  if (parsed.hostname !== GITHUB_API_HOST) return null

  const parts = parsed.pathname.split('/').filter((part) => part.length > 0)
  if (parts.length < 3 || parts[0] !== 'repos') return null

  const owner = parts[1]
  const repo = parts[2]
  if (!owner || !repo) return null

  return { owner, repo, rest: parts.slice(3) }
}

function repositoryWebUrl(repository: RepositoryLike | null | undefined): string | null {
  if (repository?.html_url) return repository.html_url
  if (repository?.full_name) return `${GITHUB_WEB_BASE}/${repository.full_name}`
  return null
}

/**
 * 把 API 资源路径翻译成网页路径；翻不了就返回 null（交给上层 fallback）。
 * 覆盖 notifications 里实际会出现的类型：PullRequest / Issue / Discussion /
 * Commit / Release / CheckSuite / ActionsRun。
 */
export function mapApiResourceToWebPath(webBase: string, rest: string[]): string | null {
  const [resource, id] = rest
  if (!resource || !id) return null

  switch (resource) {
    case 'pulls':
      return `${webBase}/pull/${id}`
    case 'issues':
      return `${webBase}/issues/${id}`
    case 'discussions':
      return `${webBase}/discussions/${id}`
    case 'commits':
      return `${webBase}/commit/${id}`
    case 'actions':
      // repos/{owner}/{repo}/actions/runs/{run_id}
      if (rest[1] === 'runs' && rest[2]) return `${webBase}/actions/runs/${rest[2]}`
      return null
    case 'releases':
      // releases/{id} 拿不到 tag，无法拼 /releases/tag/{tag}
      return null
    default:
      return null
  }
}

/**
 * 评论链接的锚点：GitHub 用 `#issuecomment-<id>`（issue/PR 会话评论）
 * 和 `#discussion_r<id>`（PR review 行内评论）。
 */
export function commentAnchor(latestCommentUrl: string | null | undefined): string | null {
  const parsed = parseRepoApiUrl(latestCommentUrl)
  if (!parsed) return null

  const [resource, kind, commentId] = parsed.rest
  if (!commentId) return null

  if (resource === 'issues' && kind === 'comments') return `#issuecomment-${commentId}`
  if (resource === 'pulls' && kind === 'comments') return `#discussion_r${commentId}`
  if (resource === 'comments') return `#commitcomment-${commentId}`
  if (resource === 'discussions' && kind === 'comments') return `#discussioncomment-${commentId}`

  return null
}

/**
 * 主入口：给一条 notification 算出点击后应该打开的网页地址。
 * 顺序：精确映射 → 仓库首页 → subject.url 原样 → 空串。
 */
export function toHumanUrl(
  subject: SubjectLike | null | undefined,
  repository: RepositoryLike | null | undefined
): string {
  const repoWeb = repositoryWebUrl(repository)
  const parsed = parseRepoApiUrl(subject?.url)

  if (parsed) {
    const webBase = `${GITHUB_WEB_BASE}/${parsed.owner}/${parsed.repo}`
    const mapped = mapApiResourceToWebPath(webBase, parsed.rest)
    if (mapped) {
      // 行内评论 / 会话评论带锚点，点击能直接落到那条评论
      const anchor = commentAnchor(subject?.latest_comment_url)
      return anchor ? `${mapped}${anchor}` : mapped
    }
    // 解析到了 repo 但资源类型不认识：退回仓库首页，比给 API 地址强
    return repoWeb ?? webBase
  }

  if (repoWeb) return repoWeb
  if (subject?.url) return subject.url
  return ''
}

/** GitHub 的 reason 直映射，未知值统一 other */
const GITHUB_REASONS: readonly string[] = [
  'review_requested',
  'assign',
  'mention',
  'team_mention',
  'ci_activity',
  'comment',
  'state_change',
  'subscribed'
]

export function mapGithubReason(reason: string | null | undefined): NotificationReason {
  if (reason && GITHUB_REASONS.includes(reason)) return reason as NotificationReason
  return 'other'
}
