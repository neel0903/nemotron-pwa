import { useSyncExternalStore } from 'react'

export interface Settings {
  apiKey: string
  model: string
  reasoning: 'off' | 'low' | 'medium' | 'high'
  temperature: number
  userContext: string // short "about me" added to every system prompt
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
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    /* storage unavailable — keep in memory */
  }
  listeners.forEach((l) => l())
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
