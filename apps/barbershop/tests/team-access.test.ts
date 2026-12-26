import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { assertOwnerRole } from '../server/domain/staff-access'
import { staffUpdateBodySchema } from '../server/validation/config'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')

describe('barber management access', () => {
  it('refuses manager and barber and names the action', () => {
    expect(() => assertOwnerRole('owner', 'manage barbers')).not.toThrow()
    for (const role of ['manager', 'barber', '']) {
      expect(() => assertOwnerRole(role, 'manage barbers')).toThrow(expect.objectContaining({
        code: 'FORBIDDEN',
        message: 'Only an Admin can manage barbers.',
      }))
    }
  })

  it('wires every barber write through requireOwner and leaves the list on requireStaff', () => {
    for (const path of [
      'server/api/staff/team.post.ts',
      'server/api/staff/team/[id].patch.ts',
      'server/api/staff/team/[id].delete.ts',
    ]) {
      expect(read(path), path).toContain('requireOwner(event, \'manage barbers\')')
      expect(read(path), path).not.toContain('requireStaff')
    }
    expect(read('server/api/staff/team.get.ts')).toContain('requireStaff')
    expect(read('server/api/staff/team.get.ts')).not.toContain('requireOwner')
  })

  it('takes the business from the session, never from the request body', () => {
    for (const path of [
      'server/api/staff/team.post.ts',
      'server/api/staff/team/[id].patch.ts',
      'server/api/staff/team/[id].delete.ts',
    ]) {
      expect(read(path), path).toContain('businessId: user.businessId')
    }
    const parsed = staffUpdateBodySchema.parse({
      name: 'Moe',
      specialty: null,
      active: false,
      serviceIds: [],
      businessId: '11111111-1111-4111-8111-111111111111',
    })
    expect(parsed).not.toHaveProperty('businessId')
    expect(parsed.keepUpcomingVisits).toBeUndefined()
  })
})
