<script setup lang="ts">
import type { PublicDayAvailability, PublicDaysResult } from '~/utils/booking-types'
import { weekdayLabel } from '~/utils/booking-state'
import {
  dayTone,
  dayToneLabel,
  longDateLabel,
  navigatorPageCount,
  navigatorWindow,
  pageForDate,
  rangeLabel,
} from '~/utils/timeline-layout'

const props = defineProps<{
  dates: string[]
  selected: string | null
  today: string
  days: PublicDaysResult | null
  pending: boolean
  error: string
}>()

const emit = defineEmits<{
  pick: [date: string]
  retry: []
}>()

const page = ref(pageForDate(props.dates, props.selected))
const pages = computed(() => navigatorPageCount(props.dates.length))
const visibleDates = computed(() => navigatorWindow(props.dates, page.value))

watch(() => props.selected, (date) => {
  if (date && !visibleDates.value.includes(date))
    page.value = pageForDate(props.dates, date)
})

const byDate = computed(() => {
  const map = new Map<string, PublicDayAvailability>()
  for (const day of props.days?.days ?? [])
    map.set(day.date, day)
  return map
})

function dayFor(date: string) {
  return byDate.value.get(date)
}

function tileLabel(date: string) {
  const state = props.pending ? 'checking availability' : (dayToneLabel(dayFor(date)) || 'availability unknown')
  return `${longDateLabel(date)}${date === props.today ? ', today' : ''}, ${state}`
}

function marker(date: string) {
  const tone = dayTone(dayFor(date))
  if (tone === 'closed')
    return 'Closed'
  if (tone === 'none')
    return 'Full'
  if (tone === 'open')
    return String(dayFor(date)!.bookableStarts)
  return ''
}
</script>

<template>
  <div data-testid="book-dates">
    <div class="mb-3 flex items-center justify-between gap-2">
      <button
        type="button"
        class="btn-secondary min-h-10! px-3!"
        :disabled="page === 0"
        aria-label="Earlier dates"
        @click="page = Math.max(0, page - 1)"
      >
        <i
          class="pi pi-chevron-left text-xs"
          aria-hidden="true"
        />
      </button>
      <p
        class="text-sm font-semibold"
        aria-live="polite"
      >
        {{ rangeLabel(visibleDates) }}
      </p>
      <button
        type="button"
        class="btn-secondary min-h-10 px-3!"
        :disabled="page >= pages - 1"
        aria-label="Later dates"
        @click="page = Math.min(pages - 1, page + 1)"
      >
        <i
          class="pi pi-chevron-right text-xs"
          aria-hidden="true"
        />
      </button>
    </div>

    <div
      role="group"
      aria-label="Choose a date"
      class="grid grid-cols-7 gap-1.5 sm:gap-2"
    >
      <button
        v-for="date in visibleDates"
        :key="date"
        type="button"
        class="relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-control border px-1 py-2 transition-colors"
        :class="[
          date === selected
            ? 'border-accent bg-accent text-white shadow-card'
            : dayTone(dayFor(date)) === 'closed' || dayTone(dayFor(date)) === 'none'
              ? 'border-line bg-paper-deep text-muted hover:border-line-strong'
              : 'border-line bg-panel text-ink hover:border-ink',
          date === today && date !== selected ? 'ring-2 ring-inset ring-accent/40' : '',
        ]"
        :aria-pressed="date === selected"
        :aria-label="tileLabel(date)"
        data-testid="book-date"
        @click="emit('pick', date)"
      >
        <span class="text-[10px] font-semibold uppercase tracking-wide">{{ weekdayLabel(date) }}</span>
        <span
          class="font-display text-lg leading-none"
          :class="dayTone(dayFor(date)) === 'closed' ? 'line-through decoration-1' : ''"
        >{{ Number(date.slice(8)) }}</span>
        <span
          v-if="pending"
          class="mt-0.5 h-2 w-6 animate-pulse rounded-full"
          :class="date === selected ? 'bg-white/40' : 'bg-line'"
          aria-hidden="true"
        />
        <span
          v-else
          class="text-[10px] leading-none"
          :class="date === selected ? 'text-white/90' : dayTone(dayFor(date)) === 'open' ? 'text-ok' : 'text-muted'"
          aria-hidden="true"
        >{{ marker(date) }}</span>
      </button>
    </div>

    <p
      v-if="error"
      class="mt-2 text-xs text-accent-deep"
    >
      {{ error }}
      <button
        type="button"
        class="ml-1 underline"
        @click="emit('retry')"
      >
        Retry
      </button>
    </p>
    <p
      v-else
      class="mt-2 text-xs text-muted"
    >
      Numbers are start times still open for this service. Online booking runs through {{ longDateLabel(dates.at(-1) ?? today) }}.
    </p>
  </div>
</template>
