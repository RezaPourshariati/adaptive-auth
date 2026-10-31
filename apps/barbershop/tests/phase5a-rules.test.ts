import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { managementHref } from '../app/utils/manage-link'
import { guestCancelDecision, hashManagementToken, newManagementToken } from '../server/domain/booking/management-token'
import { DomainError } from '../server/domain/rules'
import { assertOwnerRole } from '../server/domain/staff-access'
import { assertPublicBookingRateLimit, resetPublicBookingRateLimit } from '../server/utils/public-booking-rate-limit'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('owner role', () => {
  it('allows only the owner to manage time off', () => {
    expect(() => assertOwnerRole('owner')).not.toThrow()
    expect(() => assertOwnerRole('manager')).toThrow(DomainError)
    expect(() => assertOwnerRole('barber')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }))
  })

  it('wires time-off mutations through requireOwner and leaves the list on requireStaff', () => {
    const read = (path: string) => readFileSync(join(root, path), 'utf8')
    for (const path of [
      'server/api/staff/time-off.post.ts',
      'server/api/staff/time-off/[id].patch.ts',
      'server/api/staff/time-off/[id]/cancel.post.ts',
    ]) {
      expect(read(path), path).toContain('requireOwner')
      expect(read(path), path).not.toContain('requireStaff')
    }
    expect(read('server/api/staff/time-off.get.ts')).toContain('requireStaff')
    expect(read('server/api/staff/time-off.get.ts')).not.toContain('requireOwner')
  })
})

describe('guest cancellation deadline', () => {
  const start = new Date('2026-11-10T23:00:00.000Z')
  const notice = 4
  const edge = new Date(start.getTime() - notice * 60 * 60 * 1000)

  it('allows an exact notice boundary and rejects anything closer or already started', () => {
    expect(guestCancelDecision(start, 'confirmed', notice, edge)).toEqual({ canCancel: true, blocked: null })
    expect(guestCancelDecision(start, 'confirmed', notice, new Date(edge.getTime() + 1))).toEqual({ canCancel: false, blocked: 'notice' })
    expect(guestCancelDecision(start, 'confirmed', notice, new Date(start.getTime() + 1))).toEqual({ canCancel: false, blocked: 'started' })
    expect(guestCancelDecision(start, 'confirmed', 0, start)).toEqual({ canCancel: true, blocked: null })
    expect(guestCancelDecision(start, 'cancelled', notice, edge)).toEqual({ canCancel: false, blocked: null })
  })
})

describe('management link', () => {
  it('puts the token in the fragment and stores only a hash', () => {
    const token = newManagementToken()
    const href = managementHref('http://localhost:3001', token)
    const url = new URL(href)
    expect(url.pathname).toBe('/book/manage')
    expect(url.search).toBe('')
    expect(url.hash).toBe(`#${token}`)
    const hash = hashManagementToken(token)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(hash).not.toContain(token)
    expect(hashManagementToken('not-a-token')).toBeNull()
    expect(hashManagementToken(`${token}x`)).toBeNull()
  })

  it('does not let booking attempts consume the management limit', () => {
    resetPublicBookingRateLimit()
    const start = Date.parse('2026-12-15T12:00:00.000Z')
    for (let attempt = 0; attempt < 8; attempt++)
      assertPublicBookingRateLimit('203.0.113.20', start + attempt, 'reserve')
    expect(() => assertPublicBookingRateLimit('203.0.113.20', start + 8, 'reserve')).toThrow(DomainError)
    expect(() => assertPublicBookingRateLimit('203.0.113.20', start + 8, 'manage')).not.toThrow()
    resetPublicBookingRateLimit()
  })
})
