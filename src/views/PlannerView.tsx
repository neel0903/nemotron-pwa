import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, Loader2, Pin, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { db, uid, type Note, type Todo } from '../lib/db'
import { complete, systemPrompt } from '../lib/openrouter'
import { useSettings } from '../lib/settings'
import Markdown from '../components/Markdown'

const todayISO = () => {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}

export default function PlannerView({ goSettings }: { goSettings: () => void }) {
  const [tab, setTab] = useState<'todos' | 'notes'>('todos')
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-line p-2">
        {(['todos', 'notes'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${tab === t ? 'bg-panel text-white' : 'text-mute'}`}
          >
            {t === 'todos' ? 'To-dos' : 'Notes'}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto">{tab === 'todos' ? <Todos goSettings={goSettings} /> : <Notes goSettings={goSettings} />}</div>
    </div>
  )
}

/* ---------------- To-dos ---------------- */

type Filter = 'today' | 'upcoming' | 'all' | 'done'

function Todos({ goSettings }: { goSettings: () => void }) {
  const { apiKey } = useSettings()
  const [text, setText] = useState('')
  const [due, setDue] = useState(todayISO())
  const [priority, setPriority] = useState<Todo['priority']>('med')
  const [filter, setFilter] = useState<Filter>('today')
  const [plan, setPlan] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const todos = useLiveQuery(() => db.todos.orderBy('createdAt').toArray(), []) ?? []

  const today = todayISO()
  const rank = { high: 0, med: 1, low: 2 }
  const visible = todos
    .filter((t) => {
      if (filter === 'done') return t.done
      if (t.done) return false
      if (filter === 'today') return !t.due || t.due <= today
      if (filter === 'upcoming') return !!t.due && t.due > today
      return true
    })
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || rank[a.priority] - rank[b.priority])

  const add = async () => {
    if (!text.trim()) return
    await db.todos.add({ id: uid(), text: text.trim(), done: false, due: due || undefined, priority, createdAt: Date.now() })
    setText('')
  }

  const planDay = async () => {
    if (!apiKey) return goSettings()
    const open = todos.filter((t) => !t.done)
    if (!open.length) {
      setPlan('Nothing open — add a few to-dos first.')
      return
    }
    setBusy(true)
    setPlan(null)
    try {
      const list = open.map((t) => `- [${t.priority}] ${t.text}${t.due ? ` (due ${t.due})` : ''}`).join('\n')
      const out = await complete([
        systemPrompt('You are a practical productivity coach. Be concise.'),
        {
          role: 'user',
          content: `Here are my open tasks:\n${list}\n\nBuild a realistic plan for today: a short time-blocked schedule (assume a normal workday plus evening), what to do first and why, what to postpone, and one tip. Use Markdown.`,
        },
      ])
      setPlan(out)
    } catch (e) {
      setPlan(`⚠️ ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  const saveAsNote = async () => {
    if (!plan) return
    await db.notes.add({ id: uid(), title: `Plan — ${new Date().toLocaleDateString()}`, body: plan, pinned: false, updatedAt: Date.now() })
    setPlan(null)
  }

  return (
    <div className="mx-auto max-w-3xl p-3">
      <div className="rounded-2xl border border-line bg-panel p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Add a to-do…"
          className="w-full bg-transparent text-sm outline-none placeholder:text-mute"
        />
        <div className="mt-2 flex items-center gap-2">
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="rounded-md bg-ink px-2 py-1 text-xs text-mute [color-scheme:dark]" />
          <select value={priority} onChange={(e) => setPriority(e.target.value as Todo['priority'])} className="rounded-md bg-ink px-2 py-1 text-xs text-mute">
            <option value="high">High</option>
            <option value="med">Medium</option>
            <option value="low">Low</option>
          </select>
          <button onClick={add} disabled={!text.trim()} className="ml-auto rounded-lg bg-brand p-1.5 text-ink disabled:opacity-30" aria-label="Add">
            <Plus size={16} />
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1 overflow-x-auto">
        {(['today', 'upcoming', 'all', 'done'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-xs capitalize ${filter === f ? 'bg-brand text-ink' : 'bg-panel text-mute'}`}
          >
            {f}
          </button>
        ))}
        <button onClick={planDay} disabled={busy} className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-brand/40 px-3 py-1 text-xs text-brand">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Plan my day
        </button>
      </div>

      {plan && (
        <div className="mt-3 rounded-2xl border border-brand/30 bg-brand/5 p-3">
          <Markdown text={plan} />
          <div className="mt-2 flex gap-2">
            <button onClick={saveAsNote} className="rounded-lg bg-brand px-3 py-1 text-xs font-medium text-ink">Save as note</button>
            <button onClick={() => setPlan(null)} className="rounded-lg px-3 py-1 text-xs text-mute">Dismiss</button>
          </div>
        </div>
      )}

      <ul className="mt-3 flex flex-col gap-1.5">
        {visible.length === 0 && <li className="py-8 text-center text-sm text-mute">Nothing here.</li>}
        {visible.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded-xl bg-panel px-3 py-2.5">
            <button
              onClick={() => db.todos.update(t.id, { done: !t.done })}
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${t.done ? 'border-brand bg-brand text-ink' : 'border-mute'}`}
              aria-label="Toggle"
            >
              {t.done && <Check size={13} />}
            </button>
            <div className="min-w-0 flex-1">
              <div className={`text-sm ${t.done ? 'text-mute line-through' : ''}`}>{t.text}</div>
              <div className="flex gap-2 text-[11px] text-mute">
                {t.due && <span className={!t.done && t.due < today ? 'text-red-400' : ''}>{t.due === today ? 'Today' : t.due}</span>}
                <span className={t.priority === 'high' ? 'text-orange-400' : ''}>{t.priority}</span>
              </div>
            </div>
            <button onClick={() => db.todos.delete(t.id)} className="p-1 text-mute hover:text-red-400" aria-label="Delete">
              <Trash2 size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------------- Notes ---------------- */

function Notes({ goSettings }: { goSettings: () => void }) {
  const [editing, setEditing] = useState<Note | null>(null)
  const [q, setQ] = useState('')
  const notes = useLiveQuery(() => db.notes.orderBy('updatedAt').reverse().toArray(), []) ?? []

  if (editing) return <NoteEditor note={editing} onClose={() => setEditing(null)} goSettings={goSettings} />

  const filtered = notes
    .filter((n) => (n.title + n.body).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))

  return (
    <div className="mx-auto max-w-3xl p-3">
      <div className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" className="flex-1 rounded-xl border border-line bg-panel px-3 py-2 text-sm outline-none placeholder:text-mute" />
        <button
          onClick={() => setEditing({ id: uid(), title: '', body: '', pinned: false, updatedAt: Date.now() })}
          className="rounded-xl bg-brand px-3 text-ink"
          aria-label="New note"
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {filtered.length === 0 && <p className="py-8 text-center text-sm text-mute sm:col-span-2">No notes yet.</p>}
        {filtered.map((n) => (
          <button key={n.id} onClick={() => setEditing(n)} className="rounded-xl border border-line bg-panel p-3 text-left hover:border-brand/40">
            <div className="flex items-center gap-1 text-sm font-medium">
              {n.pinned && <Pin size={12} className="text-brand" />}
              <span className="truncate">{n.title || 'Untitled'}</span>
            </div>
            <div className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-mute">{n.body}</div>
          </button>
        ))}
      </div>
    </div>
  )
}

const NOTE_ACTIONS = [
  { label: 'Tidy up', prompt: 'Rewrite this note so it is clear and well organized in Markdown. Keep all facts. Return only the note.' },
  { label: 'Summarize', prompt: 'Summarize this note in a few bullets. Return only the summary.' },
  { label: 'Extract to-dos', prompt: 'List every action item in this note, one per line, starting each line with "- ". Return only the list.' },
]

function NoteEditor({ note, onClose, goSettings }: { note: Note; onClose: () => void; goSettings: () => void }) {
  const { apiKey } = useSettings()
  const [title, setTitle] = useState(note.title)
  const [body, setBody] = useState(note.body)
  const [pinned, setPinned] = useState(note.pinned)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [aiOut, setAiOut] = useState<{ label: string; text: string } | null>(null)

  const save = async () => {
    if (title.trim() || body.trim()) await db.notes.put({ ...note, title, body, pinned, updatedAt: Date.now() })
    onClose()
  }

  const run = async (a: (typeof NOTE_ACTIONS)[number]) => {
    if (!apiKey) return goSettings()
    if (!body.trim()) return
    setBusy(a.label)
    try {
      const text = await complete([systemPrompt('You edit personal notes.'), { role: 'user', content: `${a.prompt}\n\n---\n${body}` }])
      setAiOut({ label: a.label, text })
    } catch (e) {
      setAiOut({ label: 'Error', text: `⚠️ ${(e as Error).message}` })
    } finally {
      setBusy(null)
    }
  }

  const applyAi = async () => {
    if (!aiOut) return
    if (aiOut.label === 'Extract to-dos') {
      const items = aiOut.text.split('\n').map((l) => l.replace(/^[-*\d.)\s[\]x]+/i, '').trim()).filter(Boolean)
      await db.todos.bulkAdd(items.map((text) => ({ id: uid(), text, done: false, priority: 'med' as const, due: todayISO(), createdAt: Date.now() })))
    } else if (aiOut.label === 'Summarize') {
      setBody(`${body}\n\n## Summary\n${aiOut.text}`)
    } else setBody(aiOut.text)
    setAiOut(null)
  }

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col p-3">
      <div className="flex items-center gap-2">
        <button onClick={save} className="rounded-lg p-1.5 text-mute hover:bg-panel" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="flex-1 bg-transparent text-base font-semibold outline-none placeholder:text-mute" />
        <button onClick={() => setPinned(!pinned)} className={`p-1.5 ${pinned ? 'text-brand' : 'text-mute'}`} aria-label="Pin">
          <Pin size={18} />
        </button>
        <button
          onClick={async () => {
            await db.notes.delete(note.id)
            onClose()
          }}
          className="p-1.5 text-mute hover:text-red-400"
          aria-label="Delete note"
        >
          <Trash2 size={18} />
        </button>
      </div>

      <div className="mt-2 flex items-center gap-1.5 overflow-x-auto">
        <button onClick={() => setPreview(!preview)} className="shrink-0 rounded-full bg-panel px-3 py-1 text-xs text-mute">
          {preview ? 'Edit' : 'Preview'}
        </button>
        {NOTE_ACTIONS.map((a) => (
          <button key={a.label} onClick={() => run(a)} disabled={!!busy} className="flex shrink-0 items-center gap-1 rounded-full border border-brand/40 px-3 py-1 text-xs text-brand">
            {busy === a.label ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />} {a.label}
          </button>
        ))}
      </div>

      {aiOut && (
        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-brand/30 bg-brand/5 p-3">
          <Markdown text={aiOut.text} />
          {aiOut.label !== 'Error' && (
            <button onClick={applyAi} className="mr-2 mt-2 rounded-lg bg-brand px-3 py-1 text-xs font-medium text-ink">
              {aiOut.label === 'Extract to-dos' ? 'Add to to-dos' : aiOut.label === 'Summarize' ? 'Append to note' : 'Replace note'}
            </button>
          )}
          <button onClick={() => setAiOut(null)} className="mt-2 rounded-lg px-3 py-1 text-xs text-mute">Dismiss</button>
        </div>
      )}

      {preview ? (
        <div className="mt-3 flex-1 overflow-y-auto">
          <Markdown text={body || '_Empty_'} />
        </div>
      ) : (
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write in Markdown…"
          className="mt-3 flex-1 resize-none rounded-xl border border-line bg-panel p-3 text-sm outline-none placeholder:text-mute"
        />
      )}
    </div>
  )
}
