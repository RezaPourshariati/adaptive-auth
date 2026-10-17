<script setup lang="ts">
import type { PublicSlot } from '~/utils/booking-types'
import { groupSlotsByHour, weekdayLabel } from '~/utils/booking-state'

defineProps<{
  dates: string[]
  selectedDate: string | null
  selectedTime: string | null
  closed: boolean
  slots: PublicSlot[]
  pending: boolean
  error: string
  timezone: string
  zoneNote: string
}>()

const emit = defineEmits<{
  pickDate: [date: string]
  pickTime: [startLocal: string]
  retry: []
}>()
</script>

<template>
  <div>
    <p class="mb-3 text-sm text-muted">
      Times shown in {{ timezone }}.
      <span v-if="zoneNote"> {{ zoneNote }}</span>
    </p>
    <div class="mb-4 flex gap-2 overflow-x-auto pb-2">
      <button
        v-for="date in dates"
        :key="date"
        type="button"
        class="min-h-11 min-w-11 shrink-0 rounded border px-3 text-sm"
        :class="date === selectedDate ? 'border-accent bg-panel' : 'border-line bg-panel'"
        :aria-pressed="date === selectedDate"
        @click="emit('pickDate', date)"
      >
        <span class="block">{{ weekdayLabel(date) }}</span>
        <span class="block font-semibold">{{ date.slice(8) }}</span>
      </button>
    </div>
    <p
      v-if="pending"
      class="text-muted"
    >
      Loading times…
    </p>
    <p
      v-else-if="error"
      class="text-muted"
    >
      {{ error }}
      <button
        type="button"
        class="ml-2 min-h-11 underline"
        @click="emit('retry')"
      >
        Retry
      </button>
    </p>
    <p
      v-else-if="closed"
      class="font-semibold"
      data-testid="book-closed"
    >
      Closed
    </p>
    <p
      v-else-if="!slots.length"
      class="text-muted"
      data-testid="book-no-times"
    >
      No times left on this day.
    </p>
    <div
      v-else
      class="grid gap-4"
    >
      <section
        v-for="group in groupSlotsByHour(slots)"
        :key="group.hour"
      >
        <h2 class="mb-2 text-sm text-muted">
          {{ group.hour }}:00
        </h2>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="slot in group.slots"
            :key="slot.startLocal"
            type="button"
            class="min-h-11 rounded border bg-panel"
            :class="slot.startLocal === selectedTime ? 'border-accent' : 'border-line'"
            :aria-pressed="slot.startLocal === selectedTime"
            data-testid="book-time"
            @click="emit('pickTime', slot.startLocal)"
          >
            {{ slot.startLocal }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
