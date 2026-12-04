import type { NotificationReason, ProviderId, UnifiedNotification } from '../providers/types'

/**
 * 通知列表的排序 / 分组 / 过滤 —— 纯函数，单测覆盖。
 * 规则：未读优先，然后 updatedAt 倒序（新的在上）。
 */

function timestamp(value: string): number {
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

export function compareNotifications(a: UnifiedNotification, b: UnifiedNotification): number {
  if (a.unread !== b.unread) return a.unread ? -1 : 1
  return timestamp(b.updatedAt) - timestamp(a.updatedAt)
}

export function sortNotifications(list: readonly UnifiedNotification[]): UnifiedNotification[] {
  return [...list].sort(compareNotifications)
}

export function countUnread(list: readonly UnifiedNotification[]): number {
  return list.filter((item) => item.unread).length
}

export function filterByProviders(
  list: readonly UnifiedNotification[],
  providerIds: readonly ProviderId[]
): UnifiedNotification[] {
  if (providerIds.length === 0) return [...list]
  const allowed = new Set(providerIds)
  return list.filter((item) => allowed.has(item.providerId))
}

export interface NotificationGroup {
  key: 'unread' | 'read'
  items: UnifiedNotification[]
}

/** 按未读/已读分组，组内保持 sortNotifications 的顺序；空组不返回 */
export function groupByReadState(list: readonly UnifiedNotification[]): NotificationGroup[] {
  const sorted = sortNotifications(list)
  const unread = sorted.filter((item) => item.unread)
  const read = sorted.filter((item) => !item.unread)

  const groups: NotificationGroup[] = []
  if (unread.length > 0) groups.push({ key: 'unread', items: unread })
  if (read.length > 0) groups.push({ key: 'read', items: read })
  return groups
}

export const REASON_LABELS: Record<NotificationReason, string> = {
  review_requested: '待你评审',
  assign: '指派给你',
  mention: '有人@你',
  team_mention: '团队@提及',
  ci_activity: 'CI 失败',
  comment: '新评论',
  state_change: '状态变更',
  subscribed: '你关注的',
  other: '其他'
}

export function reasonLabel(reason: NotificationReason): string {
  return REASON_LABELS[reason] ?? REASON_LABELS.other
}
