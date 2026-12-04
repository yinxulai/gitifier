import { useMemo, type JSX } from 'react'
import { useAppStore } from '../store/appStore'
import { countUnread, groupByReadState, REASON_LABELS } from '@shared/notifications/selectors'
import { EmptyState, ListSkeleton } from '../components/States'
import { ErrorBar } from '../components/ErrorBar'
import { relativeTime } from '../lib/format'
import { PROVIDER_DISPLAY_NAMES, type ProviderId } from '@shared/providers/types'

/** 红色点：provider 品牌色的近似值，纯装饰，不引入图标库 */
const PROVIDER_DOT: Record<ProviderId, string> = {
  github: 'bg-[#1f2328] dark:bg-[#f0f0f0]',
  gitlab: 'bg-[#fc6d26]',
  gitee: 'bg-[#c71d23]',
  gitea: 'bg-[#609926]'
}

const REASON_TONE: Record<string, string> = {
  review_requested: 'bg-accent-soft text-accent',
  assign: 'bg-accent-soft text-accent',
  mention: 'bg-accent-soft text-accent',
  team_mention: 'bg-accent-soft text-accent',
  ci_activity: 'bg-danger/10 text-danger',
  comment: 'bg-surface-muted text-fg-muted',
  subscribed: 'bg-surface-muted text-fg-muted',
  state_change: 'bg-surface-muted text-fg-muted',
  other: 'bg-surface-muted text-fg-muted'
}

export function NotificationsView({
  loading,
  loadError
}: {
  loading: boolean
  loadError: string | null
}): JSX.Element {
  const snapshot = useAppStore((state) => state.snapshot)
  const statuses = useAppStore((state) => state.statuses)
  const openNotification = useAppStore((state) => state.openNotification)
  const markAllRead = useAppStore((state) => state.markAllRead)
  const refresh = useAppStore((state) => state.refresh)
  const setView = useAppStore((state) => state.setView)

  const groups = useMemo(
    () => groupByReadState(snapshot?.notifications ?? []),
    [snapshot?.notifications]
  )

  const unread = countUnread(snapshot?.notifications ?? [])
  const configured = snapshot?.credentials.some((item) => item.configured) ?? false
  const failedStatus = statuses.find((status) => status.lastError)

  if (loading) return <ListSkeleton />

  if (!configured) {
    return (
      <EmptyState
        title="还没有连接账号"
        description="在设置里填入 GitHub Personal Access Token，就能开始接收未读通知。"
      />
    )
  }

  return (
    <div className="pb-2">
      {loadError ? (
        <ErrorBar message={loadError} onRetry={() => void refresh()} />
      ) : failedStatus ? (
        <ErrorBar
          message={`${PROVIDER_DISPLAY_NAMES[failedStatus.providerId]}：${failedStatus.lastError}${
            failedStatus.consecutiveFailures > 1 ? `（已连续失败 ${failedStatus.consecutiveFailures} 次）` : ''
          }`}
          onRetry={() => void refresh()}
        />
      ) : null}

      {unread > 0 ? (
        <div className="flex items-center justify-between px-3.5 pb-1 pt-2.5">
          <span className="text-[11px] font-medium text-fg-muted">{unread} 条未读</span>
          <button
            type="button"
            onClick={() => void markAllRead('github')}
            className="text-[11px] text-accent hover:underline"
          >
            全部已读
          </button>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <EmptyState
          title="没有未读通知"
          description="一切安静。新通知到达时会弹出系统提示。"
        />
      ) : (
        groups.map((group) => (
          <section key={group.key} className="px-2">
            <h2 className="px-1.5 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wide text-fg-subtle">
              {group.key === 'unread' ? '未读' : '已读'}
            </h2>
            <ul>
              {group.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void openNotification(item)}
                    className="group flex w-full items-start gap-2.5 rounded-item px-1.5 py-1.5 text-left transition-colors hover:bg-surface-hover"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${PROVIDER_DOT[item.providerId]} ${
                        item.unread ? '' : 'opacity-30'
                      }`}
                    />

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded px-1 py-px text-[10px] font-medium ${
                            REASON_TONE[item.reason] ?? REASON_TONE.other
                          }`}
                        >
                          {REASON_LABELS[item.reason] ?? '其他'}
                        </span>
                        <span
                          className={`truncate text-[12.5px] leading-5 ${
                            item.unread ? 'font-medium text-fg' : 'text-fg-muted'
                          }`}
                        >
                          {item.title}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-fg-subtle">
                        {item.subtitle ? <span className="truncate">{item.subtitle}</span> : null}
                        <span className="shrink-0">· {relativeTime(item.updatedAt)}</span>
                      </span>
                    </span>

                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className="mt-1 size-3 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 3.5 10.5 8 6 12.5" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {!configured ? null : (
        <div className="px-3.5 pt-3">
          <button
            type="button"
            onClick={() => setView('settings')}
            className="text-[11px] text-fg-subtle hover:text-accent"
          >
            当前只轮询 GitHub · 管理账号
          </button>
        </div>
      )}
    </div>
  )
}
