import type { JSX } from 'react'

export function ErrorBar({
  message,
  onRetry,
  onDismiss
}: {
  message: string
  onRetry?: () => void
  onDismiss?: () => void
}): JSX.Element {
  return (
    <div className="flex items-start gap-2 border-b border-border bg-danger/10 px-3 py-2 text-[11px] leading-snug text-danger">
      <span className="min-w-0 flex-1 break-words">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 font-medium underline underline-offset-2 hover:opacity-80"
        >
          重试
        </button>
      ) : null}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭提示"
          className="shrink-0 text-danger/70 hover:text-danger"
        >
          ✕
        </button>
      ) : null}
    </div>
  )
}
