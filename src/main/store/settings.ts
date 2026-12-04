import { app } from 'electron'
import { join } from 'node:path'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/ipc'
import { readJsonFile, writeJsonFile } from './json-file'

let cache: Settings | null = null

function filePath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function getSettings(): Settings {
  if (cache) return { ...cache }
  const stored = readJsonFile<Partial<Settings>>(filePath(), {})
  cache = { ...DEFAULT_SETTINGS, ...stored }
  return { ...cache }
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const next: Settings = { ...getSettings(), ...patch }
  cache = next
  writeJsonFile(filePath(), next)
  return { ...next }
}

/** 测试或更换 userData 目录后重置内存缓存 */
export function resetSettingsCache(): void {
  cache = null
}
