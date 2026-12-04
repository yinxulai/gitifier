import { Notification, shell } from 'electron'
import type { UnifiedNotification } from '../shared/providers/types'
import { PROVIDER_DISPLAY_NAMES } from '../shared/providers/types'
import { REASON_LABELS } from '../shared/notifications/selectors'

export interface NotificationHandlers {
  onActivate: () => void
}

let handlers: NotificationHandlers = { onActivate: () => {} }

export function setNotificationHandlers(next: NotificationHandlers): void {
  handlers = next
}

/** 一条未读 → 一条系统原生通知，点击打开网页并聚焦面板 */
export function showNativeNotification(item: UnifiedNotification): void {
  if (!Notification.isSupported()) return

  const reason = REASON_LABELS[item.reason] ?? '新通知'
  const notification = new Notification({
    title: `${PROVIDER_DISPLAY_NAMES[item.providerId]} · ${reason}`,
    body: item.subtitle ? `${item.title}\n${item.subtitle}` : item.title,
    silent: false
  })

  notification.on('click', () => {
    if (item.url) void shell.openExternal(item.url)
    handlers.onActivate()
  })

  notification.show()
}
