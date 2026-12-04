import type { GitifierApi } from '../shared/ipc'

declare global {
  interface Window {
    gitifier: GitifierApi
  }
}

export {}
