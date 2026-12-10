import Dexie, { type EntityTable } from 'dexie'
import type { Attachment } from './attachments'

export type Mode = 'chat' | 'dev'

export interface Conversation {
  id: string
  mode: Mode
  title: string
  devPreset?: string
  spaceId?: string
  createdAt: number
  updatedAt: number
}

/** A saved workspace: instructions + reference files that every chat in it can use. */
export interface Space {
  id: string
  name: string
  instructions: string
  files: Attachment[]
  createdAt: number
  updatedAt: number
}

export interface Message {
  id: string
  conversationId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  reasoning?: string
  error?: boolean
  attachments?: Attachment[]
  model?: string // set when a different model than the default answered (e.g. for pictures)
  createdAt: number
}

export interface Todo {
  id: string
  text: string
  done: boolean
  due?: string // YYYY-MM-DD
  priority: 'low' | 'med' | 'high'
  createdAt: number
}

export interface Note {
  id: string
  title: string
  body: string
  pinned: boolean
  updatedAt: number
}

export interface Template {
  id: string
  name: string
  prompt: string // use {{input}} where the user's text goes
  mode: Mode
  builtin?: boolean
}

export const db = new Dexie('nemo-pwa') as Dexie & {
  conversations: EntityTable<Conversation, 'id'>
  messages: EntityTable<Message, 'id'>
  todos: EntityTable<Todo, 'id'>
  notes: EntityTable<Note, 'id'>
  templates: EntityTable<Template, 'id'>
  spaces: EntityTable<Space, 'id'>
}

db.version(1).stores({
  conversations: 'id, mode, updatedAt',
  messages: 'id, conversationId, createdAt',
  todos: 'id, done, due, createdAt',
  notes: 'id, pinned, updatedAt',
  templates: 'id, name',
})

db.version(2).stores({
  conversations: 'id, mode, updatedAt, spaceId',
  spaces: 'id, updatedAt',
})

export const uid = () => crypto.randomUUID()

const BUILTIN_TEMPLATES: Template[] = [
  { id: 't-summarize', name: 'Summarize', mode: 'chat', builtin: true, prompt: 'Summarize the following in 5 short bullet points, then one line with the key takeaway:\n\n{{input}}' },
  { id: 't-email', name: 'Draft email', mode: 'chat', builtin: true, prompt: 'Write a clear, polite, professional email based on these notes. Keep it short. Include a subject line.\n\nNotes:\n{{input}}' },
  { id: 't-reply', name: 'Reply to message', mode: 'chat', builtin: true, prompt: 'Draft a friendly, concise reply to this message:\n\n{{input}}' },
  { id: 't-gujarati', name: 'Translate → Gujarati', mode: 'chat', builtin: true, prompt: 'Translate into natural Gujarati, then give the English transliteration below it:\n\n{{input}}' },
  { id: 't-explain-err', name: 'Explain error', mode: 'dev', builtin: true, prompt: 'Explain this error, list the most likely root causes in order, and give the fix:\n\n```\n{{input}}\n```' },
  { id: 't-review', name: 'Code review', mode: 'dev', builtin: true, prompt: 'Review this code for bugs, security issues, performance and readability. Give a prioritized list and a corrected version:\n\n```\n{{input}}\n```' },
  { id: 't-plsql', name: 'Optimize SQL / PL-SQL', mode: 'dev', builtin: true, prompt: 'Analyze this Oracle SQL / PL-SQL for correctness and performance (indexes, bulk operations, cursor usage). Return an improved version with comments:\n\n```sql\n{{input}}\n```' },
  { id: 't-unit', name: 'Write unit tests (C#)', mode: 'dev', builtin: true, prompt: 'Write xUnit tests with Moq for this C# code. Cover edge cases:\n\n```csharp\n{{input}}\n```' },
  { id: 't-commit', name: 'Commit message', mode: 'dev', builtin: true, prompt: 'Write a conventional commit message (subject ≤ 72 chars + body) for this diff:\n\n```diff\n{{input}}\n```' },
]

db.on('populate', async () => {
  await db.templates.bulkAdd(BUILTIN_TEMPLATES)
})
