import { DomainError } from './rules'

/** `owner` is the Admin-equivalent role. Manager and barber are not. */
export function assertOwnerRole(role: string): void {
  if (role !== 'owner')
    throw new DomainError('Only an Admin can manage time off.', 'FORBIDDEN')
}
