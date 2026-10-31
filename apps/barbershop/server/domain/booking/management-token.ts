import { createHash, randomBytes } from 'node:crypto'

/** 32 bytes, base64url, no padding. Safe in a URL fragment. */
const TOKEN_PATTERN = /^[\w-]{43}$/

export function newManagementToken(): string {
  return randomBytes(32).toString('base64url')
}

/** Null when the token is not the shape we issue, so unknown and malformed tokens share one result. */
export function hashManagementToken(token: string): string | null {
  if (!TOKEN_PATTERN.test(token))
    return null
  return createHash('sha256').update(token).digest('hex')
}

/**
 * Guest cancellation is allowed when the visit start is at least `noticeHours` away.
 * An exact match is allowed. A start that has already passed is `started`.
 * The comparison uses instants; the shop timezone is not involved.
 */
export function guestCancelDecision(
  startAt: Date,
  status: string,
  noticeHours: number,
  now: Date,
): { canCancel: boolean, blocked: 'notice' | 'started' | null } {
  if (status !== 'confirmed')
    return { canCancel: false, blocked: null }
  if (startAt.getTime() < now.getTime())
    return { canCancel: false, blocked: 'started' }
  if (startAt.getTime() < now.getTime() + noticeHours * 60 * 60 * 1000)
    return { canCancel: false, blocked: 'notice' }
  return { canCancel: true, blocked: null }
}
