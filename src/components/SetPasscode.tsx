import { useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { encryptKey } from '../lib/vault'
import { getSettings, saveSettings } from '../lib/settings'

/** Shown when a key was saved before passcodes were required: protect it before going on. */
export default function SetPasscode() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (a.length < 6) return setMsg('Use at least 6 characters.')
    if (a !== b) return setMsg('The passcodes don’t match.')
    setBusy(true)
    const apiKeyEnc = await encryptKey(a, getSettings().apiKey)
    saveSettings({ apiKeyEnc })
  }

  const field = 'w-full rounded-xl border border-line bg-panel px-3 py-3 text-center text-base outline-none focus:border-brand/60'

  return (
    <div className="safe-top flex h-full flex-col items-center justify-center gap-5 p-6">
      <div className="rounded-full border border-line bg-panel p-4 text-brand">
        <ShieldCheck size={28} />
      </div>
      <div className="max-w-xs text-center">
        <h1 className="text-lg font-semibold">Protect your API key</h1>
        <p className="mt-1 text-sm text-mute">
          Set a passcode. Your key will be stored encrypted, and Nemo will ask for the passcode when it opens.
        </p>
      </div>
      <form onSubmit={submit} className="w-full max-w-xs space-y-3">
        <input type="password" autoComplete="new-password" autoFocus value={a} onChange={(e) => setA(e.target.value)} placeholder="New passcode" className={field} />
        <input type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} placeholder="Repeat passcode" className={field} />
        <button
          type="submit"
          disabled={busy || !a}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3 text-sm font-semibold text-ink disabled:opacity-40"
        >
          {busy && <Loader2 size={16} className="animate-spin" />} Set passcode
        </button>
        {msg && <p className="text-center text-xs text-red-400">{msg}</p>}
      </form>
    </div>
  )
}
