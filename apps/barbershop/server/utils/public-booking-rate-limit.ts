import { DomainError } from '../domain/rules'

const WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 8
const hits = new Map<string, number[]>()

/**
 * In-process limit, per server process and per socket address. `scope` keeps
 * booking attempts from using up the guest's management attempts.
 * X-Forwarded-For is not read here; callers pass the socket address.
 */
export function assertPublicBookingRateLimit(ip: string, now = Date.now(), scope = 'reserve'): void {
  const key = `${scope}:${ip}`
  const windowStart = now - WINDOW_MS
  const recent = (hits.get(key) ?? []).filter(time => time > windowStart)
  if (recent.length >= MAX_ATTEMPTS) {
    hits.set(key, recent)
    throw new DomainError('Please wait and try again.', 'RATE_LIMITED')
  }
  recent.push(now)
  hits.set(key, recent)
}

export function resetPublicBookingRateLimit(): void {
  hits.clear()
}
