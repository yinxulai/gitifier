import { useEffect, type JSX } from 'react'
import { useAppStore } from './store/appStore'
import { AppHeader } from './components/AppHeader'
import { ErrorBar } from './components/ErrorBar'
import { NotificationsView } from './views/NotificationsView'
import { SettingsView } from './views/SettingsView'

export default function App(): JSX.Element {
  const view = useAppStore((state) => state.view)
  const loading = useAppStore((state) => state.loading)
  const loadError = useAppStore((state) => state.loadError)
  const actionError = useAppStore((state) => state.actionError)
  const init = useAppStore((state) => state.init)
  const dismissActionError = useAppStore((state) => state.dismissActionError)

  useEffect(() => {
    void init()
  }, [init])

  // Esc 收起面板，符合 macOS 浮层习惯
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') window.gitifier.hidePanel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-panel bg-surface">
      <AppHeader />
      {actionError ? <ErrorBar message={actionError} onDismiss={dismissActionError} /> : null}
      <main className="min-h-0 flex-1 overflow-y-auto">
        {view === 'list' ? (
          <NotificationsView loading={loading} loadError={loadError} />
        ) : (
          <SettingsView />
        )}
      </main>
    </div>
  )
}
