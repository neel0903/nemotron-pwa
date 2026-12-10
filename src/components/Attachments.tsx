import { FileText, X } from 'lucide-react'
import { formatSize, type Attachment } from '../lib/attachments'

export function AttachmentChip({ a, onRemove }: { a: Attachment; onRemove?: () => void }) {
  return (
    <div className="flex max-w-[220px] items-center gap-1.5 rounded-xl border border-line bg-panel py-1 pl-1 pr-2 text-xs">
      {a.kind === 'image' ? (
        <img src={a.dataUrl} alt="" className="h-8 w-8 rounded-lg object-cover" />
      ) : (
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/5 text-brand">
          <FileText size={16} />
        </div>
      )}
      <div className="min-w-0">
        <div className="truncate">{a.name}</div>
        <div className="text-[10px] text-mute">
          {a.kind === 'pdf' ? 'PDF' : a.kind === 'image' ? 'Picture' : 'Text'} · {formatSize(a.size)}
        </div>
      </div>
      {onRemove && (
        <button onClick={onRemove} className="ml-1 text-mute hover:text-white" aria-label={`Remove ${a.name}`}>
          <X size={14} />
        </button>
      )}
    </div>
  )
}

export function AttachmentList({ items }: { items: Attachment[] }) {
  const images = items.filter((a) => a.kind === 'image')
  const others = items.filter((a) => a.kind !== 'image')
  return (
    <>
      {images.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5">
          {images.map((a) => (
            <img key={a.id} src={a.dataUrl} alt={a.name} className="max-h-48 max-w-[200px] rounded-xl border border-line object-cover" />
          ))}
        </div>
      )}
      {others.map((a) => (
        <AttachmentChip key={a.id} a={a} />
      ))}
    </>
  )
}
