import { useEffect, useState, type JSX, type ReactNode } from 'react'
import { useAppStore } from '../store/appStore'
import { Switch } from '../components/Switch'
import { POLL_INTERVAL_OPTIONS, type CredentialMeta, type Settings } from '@shared/ipc'
import { PROVIDER_DISPLAY_NAMES, type ProviderId } from '@shared/providers/types'

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="px-3.5 pt-4">
      <h2 className="pb-1.5 text-[10.5px] font-medium uppercase tracking-wide text-fg-subtle">
        {title}
      </h2>
      <div className="overflow-hidden rounded-panel border border-border bg-surface">{children}</div>
    </section>
  )
}

function Row({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}): JSX.Element {
  return (
    <div className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-medium">{title}</p>
        {description ? (
          <p className="mt-0.5 text-[11px] leading-snug text-fg-muted">{description}</p>
        ) : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function CredentialRow({ meta }: { meta: CredentialMeta }): JSX.Element {
  const saveCredential = useAppStore((state) => state.saveCredential)
  const clearCredential = useAppStore((state) => state.clearCredential)
  const testConnection = useAppStore((state) => state.testConnection)

  const [editing, setEditing] = useState(!meta.configured)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState<'save' | 'test' | 'clear' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (meta.configured) setEditing(false)
  }, [meta.configured])

  const handleSave = async (): Promise<void> => {
    if (!value.trim()) return
    setBusy('save')
    setMessage(null)
    try {
      const next = await saveCredential(meta.providerId, value)
      setValue('')
      setEditing(false)
      setFailed(false)
      setMessage(`已保存（${next.encrypted ? '已加密' : '明文，见下方提示'}）`)
    } catch (error) {
      setFailed(true)
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(null)
    }
  }

  const handleTest = async (): Promise<void> => {
    setBusy('test')
    setMessage(null)
    try {
      const result = await testConnection(meta.providerId)
      setFailed(!result.ok)
      setMessage(
        result.ok ? `连接成功：${result.login}` : `连接失败：${result.error ?? '未知错误'}`
      )
    } finally {
      setBusy(null)
    }
  }

  const handleClear = async (): Promise<void> => {
    setBusy('clear')
    try {
      await clearCredential(meta.providerId)
      setValue('')
      setEditing(true)
      setFailed(false)
      setMessage('凭据已删除')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="border-b border-border px-3 py-2.5 last:border-b-0">
      <div className="flex items-center gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-muted text-[11px] font-semibold">
          {PROVIDER_DISPLAY_NAMES[meta.providerId].slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-medium">{PROVIDER_DISPLAY_NAMES[meta.providerId]}</p>
          <p className="text-[11px] text-fg-muted">
            {meta.configured ? (meta.login ? `已连接 ${meta.login}` : '已配置') : '未配置'}
            {meta.configured && meta.mask ? ` · ${meta.mask}` : ''}
          </p>
        </div>
        {meta.configured && !editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 text-[11px] text-accent hover:underline"
          >
            更换
          </button>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-2 space-y-1.5">
          <input
            type="password"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="ghp_… 或 github_pat_…"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-item border border-border bg-surface px-2 py-1.5 text-[12px] outline-none placeholder:text-fg-subtle focus:border-accent"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={busy !== null || !value.trim()}
              className="rounded-item bg-accent px-2.5 py-1 text-[11.5px] font-medium text-white disabled:opacity-40"
            >
              {busy === 'save' ? '保存中…' : '保存'}
            </button>
            {meta.configured ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(false)
                  setValue('')
                }}
                className="text-[11.5px] text-fg-muted hover:text-fg"
              >
                取消
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={busy !== null}
            className="rounded-item border border-border px-2 py-1 text-[11.5px] hover:bg-surface-hover disabled:opacity-40"
          >
            {busy === 'test' ? '测试中…' : '测试连接'}
          </button>
          <button
            type="button"
            onClick={() => void handleClear()}
            disabled={busy !== null}
            className="rounded-item px-2 py-1 text-[11.5px] text-danger hover:bg-danger/10 disabled:opacity-40"
          >
            {busy === 'clear' ? '清除中…' : '清除凭据'}
          </button>
        </div>
      )}

      {message ? (
        <p className={`mt-1.5 text-[11px] ${failed ? 'text-danger' : 'text-fg-muted'}`}>{message}</p>
      ) : null}

      {meta.configured && !meta.encrypted ? (
        <p className="mt-1.5 rounded-item bg-danger/10 px-2 py-1 text-[10.5px] leading-snug text-danger">
          当前系统 safeStorage 不可用，凭据以明文保存在本地文件里。请自行确保磁盘安全。
        </p>
      ) : null}
    </div>
  )
}

function ComingSoonProvider({ providerId }: { providerId: ProviderId }): JSX.Element {
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 opacity-45 last:border-b-0">
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-muted text-[11px] font-semibold">
        {PROVIDER_DISPLAY_NAMES[providerId].slice(0, 1)}
      </span>
      <p className="min-w-0 flex-1 text-[12.5px]">{PROVIDER_DISPLAY_NAMES[providerId]}</p>
      <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-fg-muted">
        即将支持
      </span>
    </div>
  )
}

export function SettingsView(): JSX.Element {
  const snapshot = useAppStore((state) => state.snapshot)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const statuses = useAppStore((state) => state.statuses)

  const settings: Settings | null = snapshot?.settings ?? null
  const credentials = snapshot?.credentials ?? []
  const githubMeta = credentials.find((item) => item.providerId === 'github')
  const githubStatus = statuses.find((status) => status.providerId === 'github')

  return (
    <div className="pb-4">
      <Section title="账号">
        {githubMeta ? <CredentialRow meta={githubMeta} /> : null}
        <ComingSoonProvider providerId="gitlab" />
        <ComingSoonProvider providerId="gitee" />
        <ComingSoonProvider providerId="gitea" />
      </Section>

      <Section title="轮询">
        <Row title="检查间隔" description="失败时自动指数退避，最长 30 分钟一次">
          <select
            value={settings?.pollIntervalMs ?? 60_000}
            onChange={(event) => void updateSettings({ pollIntervalMs: Number(event.target.value) })}
            className="rounded-item border border-border bg-surface px-2 py-1 text-[11.5px] outline-none focus:border-accent"
          >
            {POLL_INTERVAL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Row>
        <div className="border-b border-border px-3 py-2 text-[10.5px] text-fg-subtle last:border-b-0">
          {githubStatus?.lastSuccessAt
            ? `上次成功：${new Date(githubStatus.lastSuccessAt).toLocaleTimeString()}`
            : '还没有成功拉取过'}
          {githubStatus?.nextPollAt
            ? ` · 下次：${new Date(githubStatus.nextPollAt).toLocaleTimeString()}`
            : ''}
          {githubStatus?.consecutiveFailures
            ? ` · 连续失败 ${githubStatus.consecutiveFailures} 次`
            : ''}
        </div>
      </Section>

      <Section title="窗口">
        <Row title="失焦自动隐藏" description="点别处时收起面板">
          <Switch
            label="失焦自动隐藏"
            checked={settings?.hideOnBlur ?? true}
            onChange={(next) => void updateSettings({ hideOnBlur: next })}
          />
        </Row>
        <Row title="开机自启" description="登录后常驻托盘">
          <Switch
            label="开机自启"
            checked={settings?.launchAtLogin ?? false}
            onChange={(next) => void updateSettings({ launchAtLogin: next })}
          />
        </Row>
      </Section>

      <p className="px-4 pt-4 text-[10.5px] leading-relaxed text-fg-subtle">
        v1 只轮询 GitHub 的未读通知。凭据在 macOS 上由钥匙串、Windows 上由 DPAPI
        加密后落盘，但同一用户下的进程仍可解密 —— 这不是沙箱。
      </p>
    </div>
  )
}
