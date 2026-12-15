<script setup lang="ts">
import { addLocalDays, localNowParts, sourceLabel, statusLabel } from '~/utils/calendar-layout'
import { longDateLabel } from '~/utils/timeline-layout'

definePageMeta({ layout: 'app' })

interface DayBookAppointment {
  id: string
  staffMemberId: string
  staffName: string
  startLocal: string
  endLocal: string
  status: 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  source: string
  guestName: string
  guestPhone: string | null
  services: string[]
}

interface DayBookResponse {
  date: string
  timezone: string
  today: string
  staff: Array<{ id: string, name: string, active: boolean }>
  appointments: DayBookAppointment[]
}

const route = useRoute()
const router = useRouter()

const { data: shop } = await useFetch<{ business: { timezone: string } }>('/api/staff/business')
const timezone = computed(() => shop.value?.business.timezone || 'America/Vancouver')

function requestedDate(): string {
  const value = route.query.localDate
  if (typeof value === 'string' && value.trim())
    return value.trim()
  return localNowParts(timezone.value).date
}

const requestQuery = computed(() => {
  const query: Record<string, string> = { localDate: requestedDate() }
  const barber = route.query.staffMemberId
  const status = route.query.status
  if (typeof barber === 'string' && barber.trim())
    query.staffMemberId = barber.trim()
  if (typeof status === 'string' && status.trim())
    query.status = status.trim()
  return query
})

const { data, error, pending, refresh } = await useFetch<DayBookResponse>('/api/staff/appointments', {
  query: requestQuery,
})

const selectedBarber = computed(() => typeof route.query.staffMemberId === 'string' ? route.query.staffMemberId : '')
const selectedStatus = computed(() => typeof route.query.status === 'string' ? route.query.status : '')
const filtersActive = computed(() => Boolean(selectedBarber.value || selectedStatus.value))
const errorMessage = computed(() => {
  const err = error.value as { statusMessage?: string, message?: string } | null
  return err?.statusMessage || err?.message || 'Could not load the day book.'
})

function pushQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = { localDate: requestedDate() }
  if (selectedBarber.value)
    next.staffMemberId = selectedBarber.value
  if (selectedStatus.value)
    next.status = selectedStatus.value
  for (const [key, value] of Object.entries(patch)) {
    if (!value)
      delete next[key]
    else
      next[key] = value
  }
  return router.push({ query: next })
}

function statusClass(status: string): string {
  if (status === 'confirmed')
    return 'bg-accent-soft text-accent-deep'
  if (status === 'completed')
    return 'bg-ok-soft text-ok'
  if (status === 'no_show')
    return 'bg-paper-deep text-warn'
  return 'bg-busy text-busy-ink'
}
</script>

<template>
  <div>
    <AppPageHeader
      eyebrow="Staff"
      title="Shop Day Book"
      description="Every visit that starts on this shop day, including cancelled and no-show."
    >
      <NuxtLink
        v-if="data"
        :to="`/app/calendar?date=${data.date}`"
        class="btn-secondary"
      >
        Open calendar
      </NuxtLink>
    </AppPageHeader>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <div
        class="inline-flex overflow-hidden rounded-control border border-line-strong bg-panel"
        role="group"
        aria-label="Change day"
      >
        <button
          type="button"
          class="min-h-11 px-3 hover:bg-paper-deep"
          aria-label="Previous day"
          @click="pushQuery({ localDate: addLocalDays(requestedDate(), -1) })"
        >
          <i
            class="pi pi-chevron-left text-xs"
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          class="min-h-11 border-x border-line px-3 text-sm font-semibold hover:bg-paper-deep"
          @click="pushQuery({ localDate: localNowParts(timezone).date })"
        >
          Today
        </button>
        <button
          type="button"
          class="min-h-11 px-3 hover:bg-paper-deep"
          aria-label="Next day"
          @click="pushQuery({ localDate: addLocalDays(requestedDate(), 1) })"
        >
          <i
            class="pi pi-chevron-right text-xs"
            aria-hidden="true"
          />
        </button>
      </div>
      <input
        :value="requestedDate()"
        type="date"
        class="field !w-auto"
        aria-label="Day book date"
        @change="pushQuery({ localDate: ($event.target as HTMLInputElement).value })"
      >
      <span
        v-if="data"
        class="text-sm font-semibold"
      >
        {{ longDateLabel(data.date) }}
        <span
          v-if="data.date === data.today"
          class="ml-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent-deep"
        >Today</span>
      </span>
    </div>

    <div class="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:max-w-xl">
      <label class="flex flex-col gap-1 text-sm text-muted">
        Barber
        <select
          class="field"
          aria-label="Filter by barber"
          :value="selectedBarber"
          @change="pushQuery({ staffMemberId: ($event.target as HTMLSelectElement).value || undefined })"
        >
          <option value="">
            All barbers
          </option>
          <option
            v-for="member in data?.staff ?? []"
            :key="member.id"
            :value="member.id"
          >
            {{ member.name }}{{ member.active ? '' : ' (inactive)' }}
          </option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-sm text-muted">
        Status
        <select
          class="field"
          aria-label="Filter by status"
          :value="selectedStatus"
          @change="pushQuery({ status: ($event.target as HTMLSelectElement).value || undefined })"
        >
          <option value="">
            All statuses
          </option>
          <option value="confirmed">
            Confirmed
          </option>
          <option value="completed">
            Completed
          </option>
          <option value="cancelled">
            Cancelled
          </option>
          <option value="no_show">
            No-show
          </option>
        </select>
      </label>
    </div>

    <p
      v-if="pending && !data"
      class="text-sm text-muted"
      data-testid="day-book-loading"
    >
      Loading the day book…
    </p>
    <div
      v-else-if="error"
      data-testid="day-book-error"
    >
      <p class="mb-3 text-sm text-accent">
        {{ errorMessage }}
      </p>
      <button
        type="button"
        class="btn-secondary"
        @click="refresh()"
      >
        Retry
      </button>
    </div>
    <p
      v-else-if="data && data.appointments.length === 0"
      class="notice"
      data-testid="day-book-empty"
    >
      {{ filtersActive ? 'No appointments match these filters.' : 'No appointments start on this day.' }}
    </p>
    <ul
      v-else-if="data"
      class="m-0 flex list-none flex-col gap-3 p-0"
      data-testid="day-book-list"
    >
      <li
        v-for="item in data.appointments"
        :key="item.id"
        class="card grid min-w-0 grid-cols-1 gap-2 p-4 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:items-center"
        :data-status="item.status"
      >
        <p class="m-0 font-semibold tabular-nums">
          {{ item.startLocal }}–{{ item.endLocal }}
        </p>
        <div class="min-w-0">
          <p class="m-0 truncate font-display text-xl leading-tight">
            {{ item.guestName }}
          </p>
          <p class="m-0 text-sm text-muted">
            {{ item.guestPhone || 'No phone' }}
          </p>
          <p class="m-0 mt-1 text-sm">
            {{ item.staffName }} · {{ item.services.join(', ') || 'No service' }}
          </p>
          <p class="m-0 text-sm text-muted">
            {{ sourceLabel(item.source) }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
          <span
            class="rounded-full px-2 py-0.5 text-xs font-semibold"
            :class="statusClass(item.status)"
          >
            {{ statusLabel(item.status) }}
          </span>
          <NuxtLink
            :to="`/app/calendar?date=${data.date}`"
            class="inline-flex min-h-11 items-center text-sm font-semibold text-accent no-underline"
          >
            Open calendar
          </NuxtLink>
        </div>
      </li>
    </ul>
  </div>
</template>
