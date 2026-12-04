import { app, safeStorage } from 'electron'
import { join } from 'node:path'
import type { ProviderId } from '../../shared/providers/types'
import { readJsonFile, writeJsonFile } from './json-file'

/**
 * 30 行的凭据 store：safeStorage 加密后落到 userData/credentials.json。
 * 不用 electron-store，也不引 keytar（已归档）。
 *
 * 安全边界：safeStorage 背后是 macOS Keychain / Windows DPAPI。
 * 磁盘上的密文只能被同一个 OS 用户解开 —— 它防的是「拷贝文件」，
 * 防不住「同一用户下运行的恶意进程」。详见 docs/architecture.md。
 */

interface StoredEntry {
  /** base64(safeStorage 密文)，或明文（加密不可用时的降级） */
  value: string
  encrypted: boolean
  updatedAt: string
  login?: string
  avatarUrl?: string
}

interface CredentialsFile {
  version: 1
  credentials: Partial<Record<ProviderId, StoredEntry>>
}

export interface StoredCredential {
  secret: string
  encrypted: boolean
  login?: string
  avatarUrl?: string
}

function filePath(): string {
  return join(app.getPath('userData'), 'credentials.json')
}

function read(): CredentialsFile {
  const data = readJsonFile<CredentialsFile>(filePath(), { version: 1, credentials: {} })
  return data?.credentials ? data : { version: 1, credentials: {} }
}

function write(data: CredentialsFile): void {
  writeJsonFile(filePath(), data)
}

export function isEncryptionAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function getCredential(providerId: ProviderId): StoredCredential | null {
  const entry = read().credentials[providerId]
  if (!entry) return null

  if (!entry.encrypted) {
    return { secret: entry.value, encrypted: false, login: entry.login, avatarUrl: entry.avatarUrl }
  }

  try {
    const secret = safeStorage.decryptString(Buffer.from(entry.value, 'base64'))
    return { secret, encrypted: true, login: entry.login, avatarUrl: entry.avatarUrl }
  } catch {
    // 换了机器 / 钥匙串被重置，密文解不开 —— 当作未配置
    return null
  }
}

export function setCredential(
  providerId: ProviderId,
  secret: string,
  meta: { login?: string; avatarUrl?: string } = {}
): { encrypted: boolean } {
  const encrypted = isEncryptionAvailable()
  const value = encrypted ? safeStorage.encryptString(secret).toString('base64') : secret
  const data = read()

  data.credentials[providerId] = {
    value,
    encrypted,
    updatedAt: new Date().toISOString(),
    login: meta.login,
    avatarUrl: meta.avatarUrl
  }
  write(data)

  return { encrypted }
}

export function clearCredential(providerId: ProviderId): void {
  const data = read()
  delete data.credentials[providerId]
  write(data)
}

/** 只用于 UI 回显，形如 `ghp_••••1234`；太短的一律全遮 */
export function maskCredential(secret: string): string {
  if (secret.length <= 8) return '••••••••'
  const prefix = secret.startsWith('ghp_') || secret.startsWith('github_pat_') ? secret.slice(0, 4) : ''
  const tail = secret.slice(-4)
  return prefix ? `${prefix}••••${tail}` : `••••${tail}`
}
