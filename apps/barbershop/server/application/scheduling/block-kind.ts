import { schedulingError } from '../../domain/scheduling/errors'
import { TIME_OFF_TITLE } from '../../domain/scheduling/time-off'

/** Generic block routes cannot create or rename a row into time off. Kind, not the title, is the record. */
export function assertOrdinaryBlockTitle(title: string): void {
  if (title === TIME_OFF_TITLE)
    schedulingError('TIME_OFF_FORBIDDEN', 'Time off is managed from the Time off page.')
}

export function assertOrdinaryBlockKind(kind: string): void {
  if (kind === 'time_off')
    schedulingError('TIME_OFF_FORBIDDEN', 'Time off can only be changed by an Admin from the Time off page.')
}
