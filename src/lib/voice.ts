import { useEffect, useRef, useState } from 'react'

// Minimal typings for the Web Speech API (not in TypeScript's DOM lib).
interface SpeechResult {
  isFinal: boolean
  0: { transcript: string }
}
interface SpeechEvent {
  resultIndex: number
  results: ArrayLike<SpeechResult>
}
interface Recognizer {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  onresult: ((e: SpeechEvent) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

const Ctor = (globalThis as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer })
const Recognition = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition

export const voiceSupported = !!Recognition

export const VOICE_LANGS = [
  { id: 'en-US', label: 'English (US)' },
  { id: 'en-IN', label: 'English (India)' },
  { id: 'gu-IN', label: 'ગુજરાતી (Gujarati)' },
  { id: 'hi-IN', label: 'हिन्दी (Hindi)' },
]

/**
 * Dictation into a text field. `onText` receives the text that should be shown:
 * what was there before + everything heard so far (including words still being recognized).
 */
export function useVoice(lang: string, onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const rec = useRef<Recognizer | null>(null)
  const cb = useRef(onText)
  useEffect(() => {
    cb.current = onText
  })

  useEffect(() => () => rec.current?.stop(), [])

  const start = (baseText: string) => {
    if (!Recognition || listening) return
    setError('')
    const r = new Recognition()
    r.lang = lang
    r.continuous = true
    r.interimResults = true
    const base = baseText ? baseText.replace(/\s*$/, ' ') : ''
    let finalText = ''
    r.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) finalText += res[0].transcript
        else interim += res[0].transcript
      }
      cb.current((base + finalText + interim).replace(/\s+/g, ' ').trimStart())
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        setError('Microphone access is blocked. Allow it in your phone settings for this site.')
      else if (e.error !== 'aborted' && e.error !== 'no-speech') setError(`Voice input stopped (${e.error}).`)
    }
    r.onend = () => {
      setListening(false)
      rec.current = null
    }
    rec.current = r
    r.start()
    setListening(true)
  }

  /** discard = ignore anything heard after this point (used when the message is sent). */
  const stop = (discard = false) => {
    if (!rec.current) return
    if (discard) rec.current.onresult = null
    rec.current.stop()
  }

  return { listening, error, start, stop }
}
