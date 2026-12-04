import type { ProviderId } from '../shared/providers/types'

export interface PollOutcome {
  providerId: ProviderId
  ok: boolean
  error?: string
  notModified?: boolean
}

export interface SchedulerHooks {
  /** 真正干活：拉一次未读 */
  run(providerId: ProviderId): Promise<{ notModified?: boolean }>
  /** 每次调度结束后回调（成功或失败） */
  onOutcome(outcome: PollOutcome): void
  /** 下一次计划时间变化时回调，用于 UI 展示 */
  onSchedule?(providerId: ProviderId, nextRunAt: Date | null): void
}

export const MAX_BACKOFF_MS = 30 * 60_000

interface Entry {
  intervalMs: number
  /** 连续失败次数，成功一次清零 */
  failures: number
  running: boolean
  timer: NodeJS.Timeout | null
  nextRunAt: Date | null
  stopped: boolean
}

/**
 * 轮询调度器。
 *
 * - 每个 provider 一个独立 timer，间隔可单独设置
 * - 同一 provider 并发去重：正在跑时再触发直接复用（不排队、不叠请求）
 * - 失败指数退避：interval * 2^n，上限 30 分钟；成功即恢复
 * - 304（未修改）不重置退避计数，但会重置定时器
 *
 * 刻意不用 setInterval：每次跑完再排下一次，避免慢请求堆叠。
 */
export class PollScheduler {
  private readonly entries = new Map<ProviderId, Entry>()

  constructor(private readonly hooks: SchedulerHooks) {}

  configure(providerId: ProviderId, intervalMs: number): void {
    const entry = this.ensure(providerId)
    entry.intervalMs = Math.max(intervalMs, 5_000)
    entry.stopped = false
    this.scheduleNext(providerId, entry.intervalMs)
  }

  /** 立即触发一次（手动刷新），成功后恢复正常节奏 */
  async trigger(providerId: ProviderId): Promise<PollOutcome | null> {
    const entry = this.entries.get(providerId)
    if (!entry) return null
    // 正在跑：直接复用当前这次，避免并发
    if (entry.running) return null
    return this.execute(providerId, entry)
  }

  stop(providerId: ProviderId): void {
    const entry = this.entries.get(providerId)
    if (!entry) return
    entry.stopped = true
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = null
    entry.nextRunAt = null
    this.hooks.onSchedule?.(providerId, null)
  }

  stopAll(): void {
    for (const providerId of [...this.entries.keys()]) this.stop(providerId)
  }

  isRunning(providerId: ProviderId): boolean {
    return this.entries.get(providerId)?.running ?? false
  }

  private ensure(providerId: ProviderId): Entry {
    let entry = this.entries.get(providerId)
    if (entry) return entry

    entry = {
      intervalMs: 60_000,
      failures: 0,
      running: false,
      timer: null,
      nextRunAt: null,
      stopped: false
    }
    this.entries.set(providerId, entry)
    return entry
  }

  private backoffDelay(entry: Entry): number {
    if (entry.failures === 0) return entry.intervalMs
    return Math.min(entry.intervalMs * 2 ** entry.failures, MAX_BACKOFF_MS)
  }

  private scheduleNext(providerId: ProviderId, delayMs: number): void {
    const entry = this.entries.get(providerId)
    if (!entry || entry.stopped) return

    if (entry.timer) clearTimeout(entry.timer)
    entry.nextRunAt = new Date(Date.now() + delayMs)
    this.hooks.onSchedule?.(providerId, entry.nextRunAt)

    entry.timer = setTimeout(() => {
      entry.timer = null
      void this.execute(providerId, entry)
    }, delayMs)

    // 让 Electron 主进程在只有 timer 时也能正常退出
    entry.timer.unref?.()
  }

  private async execute(providerId: ProviderId, entry: Entry): Promise<PollOutcome> {
    entry.running = true

    let outcome: PollOutcome
    try {
      const result = await this.hooks.run(providerId)
      entry.failures = 0
      outcome = { providerId, ok: true, notModified: result.notModified }
    } catch (error) {
      entry.failures += 1
      outcome = {
        providerId,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    } finally {
      entry.running = false
    }

    try {
      this.hooks.onOutcome(outcome)
    } finally {
      if (!entry.stopped) this.scheduleNext(providerId, this.backoffDelay(entry))
    }

    return outcome
  }
}
