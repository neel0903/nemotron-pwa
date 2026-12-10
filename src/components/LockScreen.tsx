import { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { decryptKey } from '../lib/vault'
import { getSettings, saveSettings } from '../lib/settings'

export default function LockScreen() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fails, setFails] = useState(0)

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault()
    const enc = getSettings().apiKeyEnc
    if (!enc || !code) return
    setBusy(true)
    setError('')
    try {
      const apiKey = await decryptKey(code, enc)
      saveSettings({ apiKey })
    } catch {
      const n = fails + 1
      setFails(n)
      setCode('')
      // Slow down repeated guessing.
      await new Promise((r) => setTimeout(r, Math.min(30, 2 ** n) * 1000))
      setError('Wrong passcode.')
    } finally {
      setBusy(false)
    }
  }

  const forgot = () => {
    if (!confirm('Remove the saved API key? You will need to paste it again in Settings. Your chats and notes stay.')) return
    saveSettings({ apiKeyEnc: undefined, apiKey: '' })
  }

  return (
    <div className="safe-top flex h-full flex-col items-center justify-center gap-5 p-6">
      <div className="rounded-full border border-line bg-panel p-4 text-brand">
        <Lock size={28} />
      </div>
      <div className="text-center">
        <h1 className="text-lg font-semibold">Nemo is locked</h1>
        <p className="mt-1 text-sm text-mute">Enter your passcode to unlock your API key.</p>
      </div>
      <form onSubmit={unlock} className="w-full max-w-xs space-y-3">
        <input
          type="password"
          inputMode="text"
          autoComplete="current-password"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={busy}
          placeholder="Passcode"
          className="w-full rounded-xl border border-line bg-panel px-3 py-3 text-center text-base outline-none focus:border-brand/60"
        />
        <button
          type="submit"
          disabled={busy || !code}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-sm font-semibold text-ink disabled:opacity-40"
        >
          {busy && <Loader2 size={16} className="animate-spin" />} Unlock
        </button>
        {error && <p className="text-center text-xs text-red-400">{error}</p>}
      </form>
      <button onClick={forgot} className="text-xs text-mute underline">
        Forgot passcode?
      </button>
    </div>
  )
}
