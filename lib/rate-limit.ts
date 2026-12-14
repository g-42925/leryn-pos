/**
 * Rate limit sederhana berbasis memori untuk aksi login.
 * Cukup untuk satu instance Node; di balik load balancer gunakan
 * penyimpanan bersama (Redis) — saat ini aplikasi dideploy single-instance.
 */

const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000 // 15 menit
const LOCKOUT_MS = 15 * 60 * 1000

interface AttemptRecord {
  count: number
  firstAttemptAt: number
  lockedUntil: number
}

const attempts = new Map<string, AttemptRecord>()

function cleanup(now: number) {
  for (const [key, record] of attempts) {
    if (now - record.firstAttemptAt > WINDOW_MS && record.lockedUntil < now) {
      attempts.delete(key)
    }
  }
}

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  cleanup(now)
  const record = attempts.get(key)
  if (!record) return { allowed: true, retryAfterSeconds: 0 }
  if (record.lockedUntil > now) {
    return { allowed: false, retryAfterSeconds: Math.ceil((record.lockedUntil - now) / 1000) }
  }
  return { allowed: true, retryAfterSeconds: 0 }
}

export function recordFailedAttempt(key: string): void {
  const now = Date.now()
  let record = attempts.get(key)
  if (!record || now - record.firstAttemptAt > WINDOW_MS) {
    record = { count: 0, firstAttemptAt: now, lockedUntil: 0 }
    attempts.set(key, record)
  }
  record.count += 1
  if (record.count >= MAX_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_MS
  }
}

export function clearAttempts(key: string): void {
  attempts.delete(key)
}

/** Pesan kesalahan login yang seragam agar tidak membocorkan keberadaan akun. */
export const GENERIC_LOGIN_ERROR = "Email atau password salah."
