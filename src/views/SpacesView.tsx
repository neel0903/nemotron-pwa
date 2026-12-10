import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, FolderOpen, Loader2, Paperclip, Plus, Trash2, X } from 'lucide-react'
import { db, uid, type Space } from '../lib/db'
import { ACCEPT, readAttachment, type Attachment } from '../lib/attachments'
import { AttachmentChip } from '../components/Attachments'

export const MAX_SPACE_FILES = 20

interface Props {
  onClose: () => void
  /** Called when the user picks a space to start a chat in. */
  onUse: (spaceId: string) => void
}

/** Full-screen manager for Spaces (saved instructions + reference files). */
export default function SpacesView({ onClose, onUse }: Props) {
  const spaces = useLiveQuery(() => db.spaces.orderBy('updatedAt').reverse().toArray(), [])
  const [editing, setEditing] = useState<Space | null>(null)

  const create = () => {
    const now = Date.now()
    setEditing({ id: uid(), name: '', instructions: '', files: [], createdAt: now, updatedAt: now })
  }

  if (editing) return <SpaceEditor space={editing} onDone={() => setEditing(null)} onUse={onUse} />

  return (
    <div className="safe-top fixed inset-0 z-50 flex flex-col bg-ink">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button onClick={onClose} className="rounded-lg p-2 text-mute hover:bg-panel" aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 text-sm font-medium">Spaces</div>
        <button onClick={create} className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-ink">
          <Plus size={16} /> New space
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-xl space-y-2">
          <p className="pb-2 text-xs text-mute">
            A space keeps instructions and files that every chat in it can use — upload once, ask any time. Stored only on this device.
          </p>
          {spaces?.length === 0 && (
            <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">
              No spaces yet. Try one for a work project, your home documents, or a course you’re studying.
            </div>
          )}
          {spaces?.map((sp) => (
            <div key={sp.id} className="flex items-center gap-2 rounded-xl border border-line bg-panel p-3">
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(sp)}>
                <FolderOpen size={20} className="shrink-0 text-brand" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{sp.name || 'Untitled space'}</div>
                  <div className="truncate text-xs text-mute">
                    {sp.files.length} file{sp.files.length === 1 ? '' : 's'}
                    {sp.instructions ? ` · ${sp.instructions.slice(0, 60)}` : ''}
                  </div>
                </div>
              </button>
              <button onClick={() => onUse(sp.id)} className="rounded-lg border border-line px-3 py-1.5 text-xs text-brand">
                New chat
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function SpaceEditor({ space, onDone, onUse }: { space: Space; onDone: () => void; onUse: (id: string) => void }) {
  const [draft, setDraft] = useState(space)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const isNew = !space.name && !space.files.length && !space.instructions

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return
    setMsg('')
    setBusy(true)
    const room = MAX_SPACE_FILES - draft.files.length
    if (list.length > room) setMsg(`A space can hold up to ${MAX_SPACE_FILES} files.`)
    const added: Attachment[] = []
    for (const f of Array.from(list).slice(0, Math.max(0, room))) {
      try {
        added.push(await readAttachment(f))
      } catch (e) {
        setMsg((e as Error).message)
      }
    }
    setDraft((d) => ({ ...d, files: [...d.files, ...added] }))
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const save = async () => {
    const sp = { ...draft, name: draft.name.trim() || 'Untitled space', updatedAt: Date.now() }
    await db.spaces.put(sp)
    return sp
  }

  const remove = async () => {
    if (!confirm(`Delete the space “${draft.name || 'Untitled space'}” and its files? Chats made in it stay, without the files.`)) return
    await db.spaces.delete(draft.id)
    onDone()
  }

  const field = 'w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm outline-none focus:border-brand/60'

  return (
    <div className="safe-top fixed inset-0 z-50 flex flex-col bg-ink">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button onClick={onDone} className="rounded-lg p-2 text-mute hover:bg-panel" aria-label="Back without saving">
          <X size={20} />
        </button>
        <div className="flex-1 text-sm font-medium">{isNew ? 'New space' : 'Edit space'}</div>
        <button
          onClick={async () => {
            await save()
            onDone()
          }}
          className="rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-ink"
        >
          Save
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-xl space-y-5">
          <section>
            <h3 className="mb-2 text-sm font-semibold">Name</h3>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Oracle migration project" className={field} />
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold">Instructions</h3>
            <textarea
              value={draft.instructions}
              onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
              rows={5}
              placeholder="What should Nemo know or do in this space? e.g. “We use Oracle 19c and .NET 8. Answer with code that matches the attached schema.”"
              className={`${field} resize-none`}
            />
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                Files <span className="font-normal text-mute">({draft.files.length}/{MAX_SPACE_FILES})</span>
              </h3>
              <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => void addFiles(e.target.files)} />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={busy || draft.files.length >= MAX_SPACE_FILES}
                className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs disabled:opacity-40"
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />} Add files
              </button>
            </div>
            {msg && <p className="mb-2 text-xs text-red-400">{msg}</p>}
            {draft.files.length === 0 ? (
              <p className="text-xs text-mute">Text and code files, PDFs and pictures. Every chat in this space can read them.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {draft.files.map((f) => (
                  <AttachmentChip key={f.id} a={f} onRemove={() => setDraft({ ...draft, files: draft.files.filter((x) => x.id !== f.id) })} />
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-mute">
              Files are sent with each message in this space, so many large files make replies slower. Free models log what you send — keep
              confidential files out.
            </p>
          </section>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              onClick={async () => {
                const sp = await save()
                onUse(sp.id)
              }}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-ink"
            >
              Save &amp; start a chat
            </button>
            {!isNew && (
              <button onClick={remove} className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-red-400">
                <Trash2 size={14} /> Delete space
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
