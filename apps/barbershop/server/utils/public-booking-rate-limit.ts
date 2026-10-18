import { DomainError } from '../domain/rules'

const WINDOW_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 8
const hits = new Map<string, number[]>()

export function assertPublicBookingRateLimit(ip: string, now = Date.now()): void {
  const windowStart = now - WINDOW_MS
  const recent = (hits.get(ip) ?? []).filter(time => time > windowStart)
  if (recent.length >= MAX_ATTEMPTS) {
    hits.set(ip, recent)
    throw new DomainError('Please wait and try again.', 'RATE_LIMITED')
  }
  recent.push(now)
  hits.set(ip, recent)
}

export function resetPublicBookingRateLimit(): void {
  hits.clear()
}
