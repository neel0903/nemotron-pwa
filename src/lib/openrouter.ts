import { getSettings } from './settings'
import type { ContentPart } from './attachments'

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant'
  content: string | ContentPart[]
}

export interface StreamHandlers {
  onContent: (delta: string) => void
  onReasoning?: (delta: string) => void
}

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'

/** Streams a chat completion from OpenRouter (OpenAI-compatible SSE). */
export async function streamChat(
  messages: ChatMsg[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
  opts: { model?: string } = {},
): Promise<void> {
  const s = getSettings()
  if (!s.apiKey) throw new Error('Add your OpenRouter API key in Settings first.')

  const body: Record<string, unknown> = {
    model: opts.model ?? s.model,
    messages,
    stream: true,
    temperature: s.temperature,
  }
  if (s.reasoning === 'off') body.reasoning = { enabled: false }
  else body.reasoning = { effort: s.reasoning }
  // PDFs: use OpenRouter's free text extractor.
  const hasPdf = messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'file'))
  if (hasPdf) body.plugins = [{ id: 'file-parser', pdf: { engine: 'pdf-text' } }]

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    signal,
    headers: {
      Authorization: `Bearer ${s.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': location.origin,
      'X-Title': 'Nemo PWA',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok || !res.body) {
    let detail = `${res.status} ${res.statusText}`
    try {
      const j = await res.json()
      detail = j?.error?.message ?? detail
    } catch {
      /* ignore */
    }
    if (res.status === 429) detail += ' — free tier rate limit reached; wait a bit and retry.'
    if (res.status === 401) detail += ' — check your API key in Settings.'
    throw new Error(detail)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let nl: number
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line.startsWith('data:')) continue // skips ": OPENROUTER PROCESSING" keep-alives
      const data = line.slice(5).trim()
      if (data === '[DONE]') return
      try {
        const json = JSON.parse(data)
        if (json.error) throw new Error(json.error.message ?? 'Stream error')
        const delta = json.choices?.[0]?.delta ?? {}
        if (delta.reasoning) handlers.onReasoning?.(delta.reasoning)
        if (delta.content) handlers.onContent(delta.content)
      } catch (e) {
        if (e instanceof SyntaxError) continue
        throw e
      }
    }
  }
}

/** Non-streaming convenience helper: returns the full reply text. */
export async function complete(messages: ChatMsg[], signal?: AbortSignal): Promise<string> {
  let out = ''
  await streamChat(messages, { onContent: (d) => (out += d) }, signal)
  return out.trim()
}

export function systemPrompt(base: string): ChatMsg {
  const ctx = getSettings().userContext.trim()
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  return {
    role: 'system',
    content: `${base}\n\nToday is ${today}.${ctx ? `\n\nAbout the user:\n${ctx}` : ''}`,
  }
}
