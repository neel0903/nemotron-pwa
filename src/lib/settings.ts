import { useSyncExternalStore } from 'react'
import type { EncryptedKey } from './vault'

export interface Settings {
  apiKey: string // when apiKeyEnc is set, this lives in memory only (after unlock)
  apiKeyEnc?: EncryptedKey // passcode-encrypted key
  model: string
  reasoning: 'off' | 'low' | 'medium' | 'high'
  temperature: number
  userContext: string // short "about me" added to every system prompt
  voiceLang: string
}

export const FREE_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b:free'

export const MODEL_OPTIONS = [
  { id: FREE_MODEL, label: 'Nemotron 3 Ultra (free)' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b', label: 'Nemotron 3 Ultra (paid, no free-tier limits)' },
]

const KEY = 'nemo.settings.v1'

const DEFAULTS: Settings = {
  apiKey: '',
  model: FREE_MODEL,
  reasoning: 'medium',
  temperature: 0.6,
  userContext: '',
  voiceLang: 'en-US',
}

function read(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export function getSettings() {
  return current
}

export function saveSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  try {
    // Never write the readable key to storage when a passcode protects it.
    const stored = current.apiKeyEnc ? { ...current, apiKey: '' } : current
    localStorage.setItem(KEY, JSON.stringify(stored))
  } catch {
    /* storage unavailable — keep in memory */
  }
  listeners.forEach((l) => l())
}

/** Locked = a passcode protects the key and it has not been unlocked this session. */
export function isLocked(s: Settings = current) {
  return !!s.apiKeyEnc && !s.apiKey
}

export function lock() {
  if (current.apiKeyEnc) saveSettings({ apiKey: '' })
}

export function useSettings() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}
