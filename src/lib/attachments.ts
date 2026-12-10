// Turns picked files into attachments that can be stored on the device and sent to the model.

export interface Attachment {
  id: string
  name: string
  kind: 'text' | 'pdf' | 'image'
  size: number // bytes of the original file
  text?: string // for text files
  dataUrl?: string // for PDFs and (resized) images
}

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'file'; file: { filename: string; file_data: string } }

/** Free NVIDIA model that can read images; used automatically when a chat has pictures. */
export const VISION_MODEL = 'nvidia/nemotron-3.5-super-vl:free'

export const MAX_FILES = 5
const MAX_TEXT_CHARS = 150_000
const MAX_PDF_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_SIDE = 1600

export const ACCEPT = [
  'image/*',
  'application/pdf',
  'text/*',
  '.txt,.md,.csv,.tsv,.json,.xml,.yaml,.yml,.log,.ini,.env.example,.sql,.pls,.pkb,.pks',
  '.cs,.csproj,.sln,.vb,.js,.jsx,.ts,.tsx,.py,.java,.kt,.go,.rs,.c,.h,.cpp,.hpp,.php,.rb,.swift',
  '.html,.css,.scss,.sh,.ps1,.bat,.dockerfile,.tf,.rdl,.rpt.xml',
].join(',')

const readAs = (file: Blob, how: 'text' | 'dataUrl') =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    if (how === 'text') r.readAsText(file)
    else r.readAsDataURL(file)
  })

async function shrinkImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}

/** Reads a picked file. Throws an Error with a friendly message if it can't be used. */
export async function readAttachment(file: File): Promise<Attachment> {
  const base = { id: crypto.randomUUID(), name: file.name || 'file', size: file.size }

  if (file.type.startsWith('image/')) {
    try {
      return { ...base, kind: 'image', dataUrl: await shrinkImage(file) }
    } catch {
      throw new Error(`Couldn’t open the picture “${base.name}”.`)
    }
  }

  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_PDF_BYTES) throw new Error(`“${base.name}” is over 10 MB.`)
    return { ...base, kind: 'pdf', dataUrl: await readAs(file, 'dataUrl') }
  }

  // Anything else: accept it if it is really text.
  const text = await readAs(file, 'text')
  if (text.includes('\u0000') || /�{3,}/.test(text.slice(0, 4000)))
    throw new Error(`“${base.name}” isn’t a text file. Supported: text and code files, PDFs and pictures.`)
  const trimmed = text.length > MAX_TEXT_CHARS ? text.slice(0, MAX_TEXT_CHARS) + '\n…[file cut off: too long]' : text
  return { ...base, kind: 'text', text: trimmed }
}

const fence = (name: string) => {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return /^[a-z0-9]+$/.test(ext) && ext !== name.toLowerCase() ? ext : ''
}

/** Builds the API message content for a message with attachments. */
export function toContent(text: string, attachments?: Attachment[]): string | ContentPart[] {
  if (!attachments?.length) return text
  return [...filesToParts(attachments), { type: 'text', text: text || 'Please look at the attached file(s).' }]
}

export function filesToParts(attachments: Attachment[]): ContentPart[] {
  const parts: ContentPart[] = []
  for (const a of attachments) {
    if (a.kind === 'text') parts.push({ type: 'text', text: `Attached file “${a.name}”:\n\`\`\`${fence(a.name)}\n${a.text}\n\`\`\`` })
    else if (a.kind === 'pdf') parts.push({ type: 'file', file: { filename: a.name, file_data: a.dataUrl! } })
    else parts.push({ type: 'image_url', image_url: { url: a.dataUrl! } })
  }
  return parts
}

/** Adds files that apply to the whole chat (e.g. a Space's files) in front of a message's content. */
export function prependFiles(content: string | ContentPart[], files: Attachment[], intro: string): ContentPart[] {
  const own: ContentPart[] = typeof content === 'string' ? [{ type: 'text', text: content }] : content
  return [{ type: 'text', text: intro }, ...filesToParts(files), ...own]
}

export const formatSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`
