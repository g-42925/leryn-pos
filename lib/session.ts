// Signed session tokens (HMAC-SHA256) berbasis Web Crypto sehingga bisa
// diverifikasi di Node (server action) maupun di edge/proxy.

export type SessionKind = "account" | "admin" | "staff"

export interface SessionPayload {
  kind: SessionKind
  sub: string
  accountId: string
  branchId?: string
  staffId?: string
  role?: string
  module?: string
  permissions?: string[]
  iat: number
  exp: number
}

export const SESSION_COOKIE = {
  account: "session_token",
  admin: "admin_session_token",
  staff: "staff_session_token",
} as const

const encoder = new TextEncoder()

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/")
    const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (secret && secret.length >= 16) return secret

  // Di produksi, token tanpa secret kuat bisa dipalsukan siapa pun.
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET belum diset (minimal 16 karakter). Set di .env sebelum deploy produksi."
    )
  }

  console.warn(
    "[session] SESSION_SECRET belum diset; memakai secret pengembangan. Jangan dipakai di produksi."
  )
  return "leryn-pos-dev-secret-ganti-di-produksi"
}

let cachedKey: Promise<CryptoKey> | null = null

function getKey(): Promise<CryptoKey> {
  if (!cachedKey) {
    cachedKey = crypto.subtle.importKey(
      "raw",
      encoder.encode(getSecret()),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"]
    )
  }
  return cachedKey
}

export async function signSession(
  payload: Omit<SessionPayload, "iat" | "exp">,
  ttlSeconds: number
): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const full: SessionPayload = { ...payload, iat: now, exp: now + ttlSeconds }
  const body = base64UrlEncode(encoder.encode(JSON.stringify(full)))
  const key = await getKey()
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body))
  return `${body}.${base64UrlEncode(new Uint8Array(signature))}`
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null
  const [body, signature] = token.split(".")
  if (!body || !signature) return null

  const sigBytes = base64UrlDecode(signature)
  if (!sigBytes) return null

  try {
    const key = await getKey()
    const valid = await crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(body))
    if (!valid) return null

    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(body) || new Uint8Array())) as SessionPayload
    if (!payload || typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null
    if (payload.kind !== "account" && payload.kind !== "admin" && payload.kind !== "staff") return null
    return payload
  } catch {
    return null
  }
}
