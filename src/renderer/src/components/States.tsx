import type { JSX } from 'react'

/** 加载骨架：固定 6 行，形状和真实条目一致，避免内容跳变 */
export function ListSkeleton(): JSX.Element {
  return (
    <div className="space-y-1 p-2" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-start gap-2.5 px-2.5 py-2">
          <div className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-surface-hover" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-hover" />
            <div className="h-2.5 w-2/5 animate-pulse rounded bg-surface-hover" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({
  title,
  description
}: {
  title: string
  description: string
}): JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 px-8 pb-12 text-center">
      <div className="mb-1 grid size-11 place-items-center rounded-full bg-surface-muted text-fg-subtle">
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 8a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 12 6 8" />
          <path d="M10 17.5a2 2 0 0 0 4 0" />
        </svg>
      </div>
      <p className="text-[13px] font-medium">{title}</p>
      <p className="max-w-[16rem] text-[11.5px] leading-relaxed text-fg-muted">{description}</p>
    </div>
  )
}
