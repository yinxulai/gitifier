import type { JSX } from 'react'
import { useAppStore } from '../store/appStore'

function RefreshIcon({ spinning }: { spinning: boolean }): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={`size-4 ${spinning ? 'animate-spin' : ''}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
      <path d="M13.6 2.2v3.1h-3.1" />
    </svg>
  )
}

function GearIcon(): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="size-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="8" r="2.1" />
      <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1" />
    </svg>
  )
}

export function AppHeader(): JSX.Element {
  const view = useAppStore((state) => state.view)
  const setView = useAppStore((state) => state.setView)
  const refreshing = useAppStore((state) => state.refreshing)
  const refresh = useAppStore((state) => state.refresh)
  const unreadCount = useAppStore(
    (state) => state.snapshot?.notifications.filter((item) => item.unread).length ?? 0
  )

  return (
    <header className="drag-region flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 pl-20">
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <h1 className="truncate text-[13px] font-semibold tracking-tight">Gitifier</h1>
        {unreadCount > 0 ? (
          <span className="rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold text-white tabular-nums">
            {unreadCount}
          </span>
        ) : null}
      </div>

      <div className="no-drag flex items-center gap-1">
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          title="立即刷新"
          aria-label="立即刷新"
          className="grid size-7 place-items-center rounded-md text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg disabled:opacity-50"
        >
          <RefreshIcon spinning={refreshing} />
        </button>
        <button
          type="button"
          onClick={() => setView(view === 'list' ? 'settings' : 'list')}
          title={view === 'list' ? '设置' : '返回通知'}
          aria-label={view === 'list' ? '设置' : '返回通知'}
          className={`grid size-7 place-items-center rounded-md transition-colors hover:bg-surface-hover ${
            view === 'settings' ? 'bg-surface-hover text-fg' : 'text-fg-muted hover:text-fg'
          }`}
        >
          <GearIcon />
        </button>
      </div>
    </header>
  )
}
