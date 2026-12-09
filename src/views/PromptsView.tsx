import { useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Code2, MessageSquare, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { db, uid, type Mode, type Template } from '../lib/db'

interface Props {
  onRun: (mode: Mode, text: string) => void
}

export default function PromptsView({ onRun }: Props) {
  const templates = useLiveQuery(() => db.templates.orderBy('name').toArray(), []) ?? []
  const [running, setRunning] = useState<Template | null>(null)
  const [editing, setEditing] = useState<Template | null>(null)

  const groups: { mode: Mode; label: string; icon: typeof Code2 }[] = [
    { mode: 'chat', label: 'Everyday', icon: MessageSquare },
    { mode: 'dev', label: 'Developer', icon: Code2 },
  ]

  return (
    <div className="mx-auto max-w-3xl p-3">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-mute">Tap a template, paste your text, run.</p>
        <button
          onClick={() => setEditing({ id: uid(), name: '', prompt: '{{input}}', mode: 'chat' })}
          className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-ink"
        >
          <Plus size={14} /> New
        </button>
      </div>

      {groups.map((g) => (
        <section key={g.mode} className="mb-5">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-mute">
            <g.icon size={13} /> {g.label}
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {templates
              .filter((t) => t.mode === g.mode)
              .map((t) => (
                <div key={t.id} className="flex items-stretch rounded-xl border border-line bg-panel">
                  <button onClick={() => setRunning(t)} className="min-w-0 flex-1 px-3 py-3 text-left text-sm hover:text-brand">
                    <span className="line-clamp-2">{t.name}</span>
                  </button>
                  <button onClick={() => setEditing(t)} className="px-2 text-mute hover:text-white" aria-label="Edit">
                    <Pencil size={13} />
                  </button>
                </div>
              ))}
          </div>
        </section>
      ))}

      {running && (
        <RunSheet
          template={running}
          onClose={() => setRunning(null)}
          onRun={(text) => {
            setRunning(null)
            onRun(running.mode, running.prompt.includes('{{input}}') ? running.prompt.replaceAll('{{input}}', text) : `${running.prompt}\n\n${text}`)
          }}
        />
      )}
      {editing && <EditSheet template={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
      <div className="safe-bottom w-full max-w-lg rounded-t-2xl border border-line bg-panel p-4 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="p-1 text-mute" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function RunSheet({ template, onClose, onRun }: { template: Template; onClose: () => void; onRun: (text: string) => void }) {
  const [text, setText] = useState('')
  const paste = async () => {
    try {
      setText(await navigator.clipboard.readText())
    } catch {
      /* permission denied */
    }
  }
  return (
    <Sheet title={template.name} onClose={onClose}>
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        placeholder="Paste or type your text…"
        className="w-full resize-none rounded-xl border border-line bg-ink p-3 text-sm outline-none placeholder:text-mute"
      />
      <div className="mt-3 flex gap-2">
        <button onClick={paste} className="rounded-lg border border-line px-3 py-2 text-sm text-mute">Paste</button>
        <button onClick={() => onRun(text)} disabled={!text.trim()} className="ml-auto flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink disabled:opacity-30">
          <Play size={14} /> Run
        </button>
      </div>
    </Sheet>
  )
}

function EditSheet({ template, onClose }: { template: Template; onClose: () => void }) {
  const [t, setT] = useState(template)
  const save = async () => {
    if (!t.name.trim() || !t.prompt.trim()) return
    await db.templates.put(t)
    onClose()
  }
  return (
    <Sheet title={template.name ? 'Edit template' : 'New template'} onClose={onClose}>
      <input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="Name" className="mb-2 w-full rounded-xl border border-line bg-ink px-3 py-2 text-sm outline-none" />
      <div className="mb-2 flex gap-2">
        {(['chat', 'dev'] as Mode[]).map((m) => (
          <button key={m} onClick={() => setT({ ...t, mode: m })} className={`flex-1 rounded-lg py-1.5 text-xs ${t.mode === m ? 'bg-brand text-ink' : 'bg-ink text-mute'}`}>
            {m === 'chat' ? 'Everyday (Chat)' : 'Developer (Dev)'}
          </button>
        ))}
      </div>
      <textarea value={t.prompt} onChange={(e) => setT({ ...t, prompt: e.target.value })} rows={7} className="w-full resize-none rounded-xl border border-line bg-ink p-3 font-mono text-xs outline-none" />
      <p className="mt-1 text-xs text-mute">
        Put <code className="text-brand">{'{{input}}'}</code> where your text should go.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          onClick={async () => {
            await db.templates.delete(t.id)
            onClose()
          }}
          className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-red-400"
        >
          <Trash2 size={14} /> Delete
        </button>
        <button onClick={save} className="ml-auto rounded-lg bg-brand px-4 py-2 text-sm font-medium text-ink">Save</button>
      </div>
    </Sheet>
  )
}
