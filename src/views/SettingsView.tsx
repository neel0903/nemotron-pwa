import { useRef, useState } from 'react'
import { Download, Eye, EyeOff, ExternalLink, KeyRound, Loader2, Lock, Mic, Upload } from 'lucide-react'
import { db } from '../lib/db'
import { complete } from '../lib/openrouter'
import { lock, MODEL_OPTIONS, saveSettings, useSettings, type Settings } from '../lib/settings'
import { encryptKey } from '../lib/vault'
import { VOICE_LANGS, voiceSupported } from '../lib/voice'

const maskKey = (k: string) => `${k.slice(0, 8)}••••••••${k.slice(-4)}`

export default function SettingsView() {
  const s = useSettings()
  const [show, setShow] = useState(false)
  const [test, setTest] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false })
  const fileRef = useRef<HTMLInputElement>(null)
  const custom = !MODEL_OPTIONS.some((m) => m.id === s.model)
  const [draft, setDraft] = useState('')
  const [pass, setPass] = useState<{ a: string; b: string; busy: boolean; msg?: string }>({ a: '', b: '', busy: false })

  const saveKey = async (e: React.FormEvent) => {
    e.preventDefault()
    const key = draft.trim()
    if (!key.startsWith('sk-or-')) return setPass({ ...pass, msg: 'That doesn’t look like an OpenRouter key (it starts with sk-or-).' })
    if (pass.a.length < 6) return setPass({ ...pass, msg: 'Use a passcode of at least 6 characters.' })
    if (pass.a !== pass.b) return setPass({ ...pass, msg: 'The passcodes don’t match.' })
    setPass({ ...pass, busy: true, msg: undefined })
    const apiKeyEnc = await encryptKey(pass.a, key)
    saveSettings({ apiKey: key, apiKeyEnc })
    setDraft('')
    setShow(false)
    setPass({ a: '', b: '', busy: false })
  }

  const removeKey = () => {
    if (!confirm('Remove the saved API key from this device?')) return
    saveSettings({ apiKey: '', apiKeyEnc: undefined })
    setTest({ busy: false })
  }

  const testKey = async () => {
    setTest({ busy: true })
    try {
      const out = await complete([{ role: 'user', content: 'Reply with exactly: OK' }])
      setTest({ busy: false, ok: true, msg: `Connected ✓ (${out.slice(0, 40)})` })
    } catch (e) {
      setTest({ busy: false, ok: false, msg: (e as Error).message })
    }
  }

  const exportData = async () => {
    const data = {
      exportedAt: new Date().toISOString(),
      conversations: await db.conversations.toArray(),
      messages: await db.messages.toArray(),
      todos: await db.todos.toArray(),
      notes: await db.notes.toArray(),
      templates: await db.templates.toArray(),
      spaces: await db.spaces.toArray(),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `nemo-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importData = async (file: File) => {
    try {
      const data = JSON.parse(await file.text())
      await db.transaction('rw', [db.conversations, db.messages, db.todos, db.notes, db.templates, db.spaces], async () => {
        if (data.conversations) await db.conversations.bulkPut(data.conversations)
        if (data.messages) await db.messages.bulkPut(data.messages)
        if (data.todos) await db.todos.bulkPut(data.todos)
        if (data.notes) await db.notes.bulkPut(data.notes)
        if (data.templates) await db.templates.bulkPut(data.templates)
        if (data.spaces) await db.spaces.bulkPut(data.spaces)
      })
      alert('Backup restored.')
    } catch {
      alert('That file is not a valid Nemo backup.')
    }
  }

  const wipe = async () => {
    if (!confirm('Delete all chats, spaces, notes, to-dos and custom templates on this device?')) return
    await db.delete()
    location.reload()
  }

  const field = 'w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-brand/60'

  return (
    <div className="mx-auto max-w-xl space-y-6 p-4">
      <section>
        <h3 className="mb-2 text-sm font-semibold">OpenRouter API key</h3>
        {s.apiKey ? (
          <div className="flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2">
            <KeyRound size={14} className="text-brand" />
            <span className="flex-1 font-mono text-sm text-mute">{maskKey(s.apiKey)}</span>
            <button onClick={removeKey} className="text-xs text-red-400">
              Remove
            </button>
          </div>
        ) : (
          <form onSubmit={saveKey} className="space-y-2">
            <div className="relative">
              <input
                type={show ? 'text' : 'password'}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="sk-or-v1-…"
                autoComplete="off"
                spellCheck={false}
                className={`${field} pr-10 font-mono`}
              />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-2 text-mute" aria-label="Show key while typing">
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <input
              type="password"
              autoComplete="new-password"
              value={pass.a}
              onChange={(e) => setPass({ ...pass, a: e.target.value })}
              placeholder="Choose a passcode (6+ characters)"
              className={field}
            />
            <input
              type="password"
              autoComplete="new-password"
              value={pass.b}
              onChange={(e) => setPass({ ...pass, b: e.target.value })}
              placeholder="Repeat passcode"
              className={field}
            />
            <button
              type="submit"
              disabled={!draft.trim() || pass.busy}
              className="flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-ink disabled:opacity-40"
            >
              {pass.busy && <Loader2 size={14} className="animate-spin" />} Save key
            </button>
            {pass.msg && <p className="text-xs text-red-400">{pass.msg}</p>}
          </form>
        )}
        <div className="mt-2 flex items-center gap-3 text-xs">
          <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-brand">
            Get a free key <ExternalLink size={11} />
          </a>
          <button onClick={testKey} disabled={!s.apiKey || test.busy} className="ml-auto flex items-center gap-1 rounded-lg border border-line px-3 py-1 text-mute disabled:opacity-40">
            {test.busy && <Loader2 size={12} className="animate-spin" />} Test connection
          </button>
        </div>
        {test.msg && <p className={`mt-2 text-xs ${test.ok ? 'text-brand' : 'text-red-400'}`}>{test.msg}</p>}
        <p className="mt-2 text-xs text-mute">
          Stored only on this device and sent only to openrouter.ai. Once saved it can’t be shown again. On the free tier, NVIDIA logs prompts — don’t paste
          confidential work code or personal data.
        </p>
      </section>

      {s.apiKeyEnc && (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Lock size={14} /> Passcode lock
          </h3>
          <p className="mb-2 text-xs text-mute">
            On. Your key is stored encrypted. Nemo asks for the passcode each time it opens and after 5 minutes in the background. To change the
            passcode, remove the key and save it again.
          </p>
          <button onClick={lock} className="rounded-lg border border-line px-3 py-2 text-sm">
            Lock now
          </button>
        </section>
      )}

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <Mic size={14} /> Voice input language
        </h3>
        <select value={s.voiceLang} onChange={(e) => saveSettings({ voiceLang: e.target.value })} className={field}>
          {VOICE_LANGS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-mute">
          {voiceSupported
            ? 'Tap the mic in the chat box to talk. Your phone turns speech into text before anything is sent.'
            : 'This browser has no built-in voice input — use the mic on your keyboard instead.'}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Model</h3>
        <select
          value={custom ? '__custom' : s.model}
          onChange={(e) => saveSettings({ model: e.target.value === '__custom' ? '' : e.target.value })}
          className={field}
        >
          {MODEL_OPTIONS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
          <option value="__custom">Other OpenRouter model…</option>
        </select>
        {custom && (
          <input value={s.model} onChange={(e) => saveSettings({ model: e.target.value.trim() })} placeholder="provider/model-id" className={`${field} mt-2 font-mono`} />
        )}
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div>
          <h3 className="mb-2 text-sm font-semibold">Reasoning</h3>
          <select value={s.reasoning} onChange={(e) => saveSettings({ reasoning: e.target.value as Settings['reasoning'] })} className={field}>
            <option value="off">Off (fastest)</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High (best for hard problems)</option>
          </select>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold">Temperature · {s.temperature.toFixed(1)}</h3>
          <input type="range" min={0} max={1.2} step={0.1} value={s.temperature} onChange={(e) => saveSettings({ temperature: Number(e.target.value) })} className="mt-3 w-full accent-[#76b900]" />
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">About me</h3>
        <textarea
          value={s.userContext}
          onChange={(e) => saveSettings({ userContext: e.target.value })}
          rows={4}
          placeholder="e.g. .NET developer in NJ. Prefer concise answers with code. Vegetarian."
          className={`${field} resize-none`}
        />
        <p className="mt-1 text-xs text-mute">Added to every request so answers fit you.</p>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Your data</h3>
        <p className="mb-2 text-xs text-mute">Everything is stored on this device (IndexedDB). Back up to move it to another device.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportData} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm">
            <Download size={14} /> Export backup
          </button>
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm">
            <Upload size={14} /> Import
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
          <button onClick={wipe} className="ml-auto rounded-lg px-3 py-2 text-sm text-red-400">Erase all</button>
        </div>
      </section>

      <p className="pb-6 text-center text-xs text-mute">Nemo PWA · NVIDIA Nemotron 3 Ultra via OpenRouter</p>
    </div>
  )
}
