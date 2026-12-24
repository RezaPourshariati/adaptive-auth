<script setup lang="ts">
import type { CalendarAppointment } from '~/utils/calendar-types'
import { sourceLabel, statusLabel } from '~/utils/calendar-layout'

defineProps<{
  appointment: CalendarAppointment
  compact: boolean
}>()

function historical(status: CalendarAppointment['status']) {
  return status === 'cancelled' || status === 'no_show'
}
</script>

<template>
  <div
    class="h-full overflow-hidden px-1 py-0.5 text-left"
    :class="historical(appointment.status)
      ? (appointment.status === 'cancelled'
        ? 'border border-dashed border-stone-400 bg-paper-deep text-muted'
        : 'border border-warn bg-paper text-warn')
      : (appointment.status === 'completed' ? 'bg-stone-200 text-stone-700' : 'bg-orange-100 text-ink')"
  >
    <p class="truncate text-sm font-medium">
      {{ appointment.guestName }}
    </p>
    <p
      v-if="historical(appointment.status)"
      class="truncate text-xs font-semibold"
    >
      {{ statusLabel(appointment.status) }}
    </p>
    <p
      v-if="!compact && !historical(appointment.status)"
      class="truncate text-xs"
    >
      {{ appointment.startLocal }}–{{ appointment.endLocal }}
    </p>
    <p
      v-if="!compact && !historical(appointment.status)"
      class="truncate text-xs"
    >
      {{ sourceLabel(appointment.source) }}
    </p>
  </div>
</template>
