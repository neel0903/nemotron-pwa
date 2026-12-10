import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Brain, ChevronDown, History, Mic, Plus, Send, Square, Trash2, X } from 'lucide-react'
import { db, uid, type Message, type Mode } from '../lib/db'
import { streamChat, systemPrompt, type ChatMsg } from '../lib/openrouter'
import { CHAT_SYSTEM, DEV_PRESETS, devSystem } from '../lib/presets'
import { useSettings } from '../lib/settings'
import Markdown from '../components/Markdown'
import { useVoice, voiceSupported } from '../lib/voice'

interface Props {
  mode: Mode
  pending: string | null
  onPendingConsumed: () => void
  goSettings: () => void
}

interface Live {
  id: string
  content: string
  reasoning: string
}

const HISTORY_LIMIT = 40 // messages sent as context

export default function ChatView({ mode, pending, onPendingConsumed, goSettings }: Props) {
  const settings = useSettings()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [input, setInput] = useState('')
  const [live, setLive] = useState<Live | null>(null)
  const [preset, setPreset] = useState(DEV_PRESETS[0].id)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  const resize = () => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 180) + 'px'
  }
  const voice = useVoice(settings.voiceLang, (text) => {
    setInput(text)
    requestAnimationFrame(resize)
  })

  const conversations = useLiveQuery(
    () => db.conversations.where('mode').equals(mode).reverse().sortBy('updatedAt'),
    [mode],
  )
  const messages = useLiveQuery(
    () => (activeId ? db.messages.where('conversationId').equals(activeId).sortBy('createdAt') : []),
    [activeId],
  )
  const active = conversations?.find((c) => c.id === activeId)

  // Auto-scroll while streaming / on new messages
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages?.length, live?.content, live?.reasoning])

  const send = async (text: string, forceNew = false) => {
    const content = text.trim()
    if (!content || live) return
    voice.stop(true)
    if (!settings.apiKey) {
      goSettings()
      return
    }
    setInput('')

    let convId = forceNew ? null : activeId
    const now = Date.now()
    if (!convId) {
      convId = uid()
      await db.conversations.add({
        id: convId,
        mode,
        title: content.replace(/\s+/g, ' ').slice(0, 60),
        devPreset: mode === 'dev' ? preset : undefined,
        createdAt: now,
        updatedAt: now,
      })
      setActiveId(convId)
    }
    const userMsg: Message = { id: uid(), conversationId: convId, role: 'user', content, createdAt: now }
    await db.messages.add(userMsg)

    const history = await db.messages.where('conversationId').equals(convId).sortBy('createdAt')
    const sys = systemPrompt(mode === 'dev' ? devSystem(preset) : CHAT_SYSTEM)
    const payload: ChatMsg[] = [
      sys,
      ...history
        .filter((m) => !m.error)
        .slice(-HISTORY_LIMIT)
        .map((m) => ({ role: m.role, content: m.content }) as ChatMsg),
    ]

    const liveMsg: Live = { id: uid(), content: '', reasoning: '' }
    setLive(liveMsg)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let errored = false

    try {
      await streamChat(
        payload,
        {
          onContent: (d) => {
            liveMsg.content += d
            setLive({ ...liveMsg })
          },
          onReasoning: (d) => {
            liveMsg.reasoning += d
            setLive({ ...liveMsg })
          },
        },
        ctrl.signal,
      )
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        errored = true
        liveMsg.content += `${liveMsg.content ? '\n\n' : ''}⚠️ ${(e as Error).message}`
      }
    } finally {
      abortRef.current = null
      await db.messages.add({
        id: liveMsg.id,
        conversationId: convId,
        role: 'assistant',
        content: liveMsg.content || '_(stopped)_',
        reasoning: liveMsg.reasoning || undefined,
        error: errored,
        createdAt: Date.now(),
      })
      await db.conversations.update(convId, { updatedAt: Date.now() })
      setLive(null)
    }
  }

  // Template runs arrive here: always start a fresh conversation
  const pendingRef = useRef<string | null>(null)
  useEffect(() => {
    if (pending && pendingRef.current !== pending) {
      pendingRef.current = pending
      onPendingConsumed()
      void send(pending, true)
    }
  }, [pending])

  const newChat = () => {
    setActiveId(null)
    setDrawer(false)
    taRef.current?.focus()
  }

  const deleteConv = async (id: string) => {
    await db.messages.where('conversationId').equals(id).delete()
    await db.conversations.delete(id)
    if (id === activeId) setActiveId(null)
  }

  const shown: (Message | (Live & { role: 'assistant'; live: true }))[] = [
    ...(messages ?? []),
    ...(live ? [{ ...live, role: 'assistant' as const, live: true as const }] : []),
  ]

  const title = active?.title ?? (mode === 'dev' ? 'New dev session' : 'New chat')

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button onClick={() => setDrawer(true)} className="rounded-lg p-2 text-mute hover:bg-panel" aria-label="History">
          <History size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{title}</div>
          {mode === 'dev' && (
            <div className="relative mt-0.5 inline-flex items-center">
              <select
                value={preset}
                disabled={!!activeId}
                onChange={(e) => setPreset(e.target.value)}
                className="appearance-none bg-transparent pr-5 text-xs text-brand outline-none disabled:opacity-70"
              >
                {DEV_PRESETS.map((p) => (
                  <option key={p.id} value={p.id} className="bg-panel">
                    {p.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-0 text-brand" />
            </div>
          )}
        </div>
        <button onClick={newChat} className="rounded-lg p-2 text-mute hover:bg-panel" aria-label="New">
          <Plus size={20} />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-4">
        {shown.length === 0 && (
          <EmptyState mode={mode} hasKey={!!settings.apiKey} goSettings={goSettings} onPick={(t) => send(t)} />
        )}
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          {shown.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand/15 px-3.5 py-2 text-sm">
                {m.content}
              </div>
            ) : (
              <div key={m.id} className="max-w-full">
                {m.reasoning && <Reasoning text={m.reasoning} streaming={'live' in m && !m.content} />}
                {m.content ? (
                  <div className={'error' in m && m.error ? 'text-red-300' : ''}>
                    <Markdown text={m.content} />
                  </div>
                ) : (
                  'live' in m && !m.reasoning && <TypingDots />
                )}
              </div>
            ),
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-line p-2">
        {voice.error && <p className="mx-auto mb-1 max-w-3xl px-1 text-xs text-red-400">{voice.error}</p>}
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line bg-panel px-3 py-2">
          <textarea
            ref={taRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              resize()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                e.preventDefault()
                void send(input)
              }
            }}
            rows={1}
            placeholder={voice.listening ? 'Listening…' : mode === 'dev' ? 'Paste code, an error, or ask…' : 'Message Nemo…'}
            className="max-h-44 flex-1 resize-none bg-transparent py-1 text-sm outline-none placeholder:text-mute"
          />
          {voiceSupported && !live && (
            <button
              onClick={() => (voice.listening ? voice.stop() : voice.start(input))}
              className={`rounded-full p-2 ${voice.listening ? 'animate-pulse bg-red-500 text-white' : 'text-mute hover:text-white'}`}
              aria-label={voice.listening ? 'Stop voice input' : 'Voice input'}
            >
              <Mic size={16} />
            </button>
          )}
          {live ? (
            <button onClick={() => abortRef.current?.abort()} className="rounded-full bg-white/10 p-2" aria-label="Stop">
              <Square size={16} />
            </button>
          ) : (
            <button
              onClick={() => send(input)}
              disabled={!input.trim()}
              className="rounded-full bg-brand p-2 text-ink disabled:opacity-30"
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          )}
        </div>
      </div>

      {/* History drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 flex" onClick={() => setDrawer(false)}>
          <div className="safe-top flex w-80 max-w-[85%] flex-col bg-panel shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line p-3">
              <span className="font-medium">{mode === 'dev' ? 'Dev sessions' : 'Chats'}</span>
              <button onClick={() => setDrawer(false)} className="p-1 text-mute" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <button onClick={newChat} className="m-2 flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:bg-white/5">
              <Plus size={16} /> New
            </button>
            <div className="flex-1 overflow-y-auto px-2 pb-4">
              {conversations?.length === 0 && <p className="p-3 text-sm text-mute">Nothing yet.</p>}
              {conversations?.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-1 rounded-lg px-2 py-2 text-sm ${c.id === activeId ? 'bg-white/10' : 'hover:bg-white/5'}`}
                >
                  <button
                    className="min-w-0 flex-1 truncate text-left"
                    onClick={() => {
                      setActiveId(c.id)
                      if (c.devPreset) setPreset(c.devPreset)
                      setDrawer(false)
                    }}
                  >
                    {c.title}
                    <div className="text-xs text-mute">{new Date(c.updatedAt).toLocaleString()}</div>
                  </button>
                  <button onClick={() => deleteConv(c.id)} className="p-1 text-mute hover:text-red-400" aria-label="Delete">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
          <div className="flex-1 bg-black/50" />
        </div>
      )}
    </div>
  )
}

function Reasoning({ text, streaming }: { text: string; streaming: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mb-2 rounded-lg border border-line bg-panel/60 text-xs">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-mute">
        <Brain size={13} className={streaming ? 'animate-pulse text-brand' : ''} />
        {streaming ? 'Thinking…' : 'Reasoning'}
        <ChevronDown size={13} className={`ml-auto transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="max-h-64 overflow-y-auto whitespace-pre-wrap px-2.5 pb-2 text-mute">{text}</div>}
    </div>
  )
}

function TypingDots() {
  return (
    <div className="flex gap-1 py-2">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-mute" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  )
}

function EmptyState({
  mode,
  hasKey,
  goSettings,
  onPick,
}: {
  mode: Mode
  hasKey: boolean
  goSettings: () => void
  onPick: (t: string) => void
}) {
  const ideas =
    mode === 'dev'
      ? [
          'Explain the difference between IEnumerable and IQueryable with an EF Core example',
          'Write an Oracle query to find duplicate rows by two columns and keep the latest',
          'Set up a systemd service for a .NET 10 Web API on Ubuntu',
        ]
      : ['Plan a healthy vegetarian meal prep for the week', 'Explain how Mixture-of-Experts models work, simply', 'Help me write a polite reminder to my landlord']
  return (
    <div className="mx-auto mt-10 max-w-md text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand/15 text-2xl font-bold text-brand">N</div>
      <h2 className="text-lg font-semibold">{mode === 'dev' ? 'Dev helper' : 'Hi, I’m Nemo'}</h2>
      <p className="mb-5 text-sm text-mute">Powered by NVIDIA Nemotron 3 Ultra.</p>
      {!hasKey ? (
        <button onClick={goSettings} className="rounded-xl bg-brand px-4 py-2 text-sm font-medium text-ink">
          Add your OpenRouter key to start
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          {ideas.map((t) => (
            <button key={t} onClick={() => onPick(t)} className="rounded-xl border border-line bg-panel px-3 py-2.5 text-left text-sm hover:border-brand/50">
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
