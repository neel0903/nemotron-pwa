// Encrypts the API key with a passcode so it is never stored in readable form.
// PBKDF2-SHA256 (600k iterations) derives an AES-256-GCM key from the passcode.

export interface EncryptedKey {
  salt: string
  iv: string
  data: string
}

const ITERATIONS = 600_000

const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function derive(passcode: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function encryptKey(passcode: string, apiKey: string): Promise<EncryptedKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await derive(passcode, salt)
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(apiKey))
  return { salt: toB64(salt), iv: toB64(iv), data: toB64(data) }
}

/** Returns the API key, or throws if the passcode is wrong. */
export async function decryptKey(passcode: string, enc: EncryptedKey): Promise<string> {
  const key = await derive(passcode, fromB64(enc.salt))
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(enc.iv) as BufferSource }, key, fromB64(enc.data) as BufferSource)
  return new TextDecoder().decode(plain)
}
