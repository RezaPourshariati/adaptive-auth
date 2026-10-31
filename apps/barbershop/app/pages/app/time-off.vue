<script setup lang="ts">
import { longDateLabel } from '~/utils/timeline-layout'

definePageMeta({ layout: 'app' })

interface StaffRow {
  id: string
  name: string
  active: boolean
}

interface TimeOffEntry {
  id: string
  staffMemberId: string
  staffName: string
  coverage: 'full' | 'partial'
  startsOn: string
  endsOn: string
  startLocal: string | null
  endLocal: string | null
}

const { data: me } = await useFetch<{ user: { role: string } }>('/api/staff/me')
const isOwner = computed(() => me.value?.user.role === 'owner')
const { data: teamData } = await useFetch<{ staff: StaffRow[] }>('/api/staff/team')
const { data: timeOff, refresh } = await useFetch<{ timezone: string, entries: TimeOffEntry[] }>('/api/staff/time-off')

const staff = computed(() => teamData.value?.staff ?? [])
const entries = computed(() => timeOff.value?.entries ?? [])
const editingId = ref<string | null>(null)
const staffMemberId = ref('')
const coverage = ref<'full' | 'partial'>('full')
const fullDates = ref<Date[] | null>(null)
const partialDate = ref<Date | null>(null)
const startLocal = ref('12:00')
const endLocal = ref('17:00')
const error = ref('')
const pending = ref(false)
const confirmRemoveId = ref<string | null>(null)

watch(staff, (rows) => {
  if (!staffMemberId.value && rows[0])
    staffMemberId.value = rows[0].id
}, { immediate: true })

function civilDate(value: Date): string {
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${value.getFullYear()}-${month}-${day}`
}

function fromCivil(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year!, (month ?? 1) - 1, day ?? 1)
}

function resetForm() {
  editingId.value = null
  coverage.value = 'full'
  fullDates.value = null
  partialDate.value = null
  startLocal.value = '12:00'
  endLocal.value = '17:00'
  error.value = ''
  staffMemberId.value = staff.value[0]?.id ?? ''
}

function editEntry(entry: TimeOffEntry) {
  editingId.value = entry.id
  staffMemberId.value = entry.staffMemberId
  coverage.value = entry.coverage
  error.value = ''
  confirmRemoveId.value = null
  if (entry.coverage === 'full') {
    fullDates.value = [fromCivil(entry.startsOn), fromCivil(entry.endsOn)]
    partialDate.value = null
    return
  }
  partialDate.value = fromCivil(entry.startsOn)
  fullDates.value = null
  startLocal.value = entry.startLocal ?? '12:00'
  endLocal.value = entry.endLocal && entry.endLocal !== '24:00' ? entry.endLocal : '23:50'
}

function selectedDates(): { startDate: string, endDate?: string } | null {
  if (coverage.value === 'partial') {
    if (!partialDate.value)
      return null
    return { startDate: civilDate(partialDate.value) }
  }
  const dates = (fullDates.value ?? []).filter((item): item is Date => item instanceof Date)
  if (!dates.length)
    return null
  const sorted = [...dates].sort((left, right) => left.getTime() - right.getTime())
  return {
    startDate: civilDate(sorted[0]!),
    endDate: civilDate(sorted.at(-1)!),
  }
}

async function save() {
  error.value = ''
  const range = selectedDates()
  if (!staffMemberId.value || !range) {
    error.value = 'Choose a barber and a date.'
    return
  }
  const body = {
    staffMemberId: staffMemberId.value,
    coverage: coverage.value,
    startDate: range.startDate,
    endDate: coverage.value === 'full' ? range.endDate : undefined,
    startLocal: coverage.value === 'partial' ? startLocal.value.slice(0, 5) : undefined,
    endLocal: coverage.value === 'partial' ? endLocal.value.slice(0, 5) : undefined,
  }
  pending.value = true
  try {
    if (editingId.value)
      await $fetch(`/api/staff/time-off/${editingId.value}`, { method: 'PATCH', body })
    else
      await $fetch('/api/staff/time-off', { method: 'POST', body })
    resetForm()
    await refresh()
  }
  catch (err: unknown) {
    error.value = (err as { statusMessage?: string }).statusMessage || 'Could not save time off.'
  }
  finally {
    pending.value = false
  }
}

async function remove(id: string) {
  error.value = ''
  pending.value = true
  try {
    await $fetch(`/api/staff/time-off/${id}/cancel`, { method: 'POST' })
    if (editingId.value === id)
      resetForm()
    confirmRemoveId.value = null
    await refresh()
  }
  catch (err: unknown) {
    error.value = (err as { statusMessage?: string }).statusMessage || 'Could not remove time off.'
  }
  finally {
    pending.value = false
  }
}

function entryLabel(entry: TimeOffEntry): string {
  if (entry.coverage === 'full') {
    return entry.startsOn === entry.endsOn
      ? `Full day · ${longDateLabel(entry.startsOn)}`
      : `Full days · ${longDateLabel(entry.startsOn)} – ${longDateLabel(entry.endsOn)}`
  }
  return `${longDateLabel(entry.startsOn)} · ${entry.startLocal}–${entry.endLocal}`
}
</script>

<template>
  <div>
    <AppPageHeader
      eyebrow="Schedule"
      title="Time off & availability"
      description="Mark a barber unavailable for a day, several days, or part of a day. Existing appointments stay where they are."
    />

    <Message
      v-if="error"
      severity="error"
      class="mb-4"
      :closable="false"
    >
      {{ error }}
    </Message>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <aside
        v-if="me && !isOwner"
        class="card p-5"
        data-testid="time-off-readonly"
      >
        <p class="font-medium">
          Only an Admin can add or change time off.
        </p>
        <p class="mt-2 text-sm text-muted">
          You can still see what is scheduled. Ordinary calendar blocks, such as a lunch break, stay on the calendar.
        </p>
      </aside>
      <form
        v-else
        class="card grid gap-4 p-5"
        data-testid="time-off-form"
        @submit.prevent="save"
      >
        <p class="eyebrow">
          {{ editingId ? 'Edit time off' : 'Add time off' }}
        </p>
        <label class="grid gap-1.5 text-sm">
          <span class="font-medium">Barber</span>
          <select
            v-model="staffMemberId"
            class="field"
            required
            data-testid="time-off-barber"
          >
            <option
              v-for="member in staff"
              :key="member.id"
              :value="member.id"
            >
              {{ member.name }}{{ member.active ? '' : ' (inactive)' }}
            </option>
          </select>
        </label>
        <fieldset class="grid gap-2">
          <legend class="mb-1 text-sm font-medium">
            Coverage
          </legend>
          <label class="flex min-h-11 items-center gap-2 text-sm">
            <input
              v-model="coverage"
              type="radio"
              value="full"
            >
            Full day or date range
          </label>
          <label class="flex min-h-11 items-center gap-2 text-sm">
            <input
              v-model="coverage"
              type="radio"
              value="partial"
            >
            Part of one day
          </label>
        </fieldset>
        <label class="grid gap-1.5 text-sm">
          <span class="font-medium">{{ coverage === 'full' ? 'Dates' : 'Date' }}</span>
          <ClientOnly>
            <DatePicker
              v-if="coverage === 'full'"
              v-model="fullDates"
              selection-mode="range"
              :manual-input="false"
              date-format="M d, yy"
              show-icon
              class="w-full"
              input-class="field"
              data-testid="time-off-dates"
            />
            <DatePicker
              v-else
              v-model="partialDate"
              :manual-input="false"
              date-format="M d, yy"
              show-icon
              class="w-full"
              input-class="field"
              data-testid="time-off-date"
            />
          </ClientOnly>
        </label>
        <div
          v-if="coverage === 'partial'"
          class="grid grid-cols-2 gap-3"
        >
          <label class="grid gap-1.5 text-sm">
            <span class="font-medium">From</span>
            <input
              v-model="startLocal"
              type="time"
              required
              class="field"
              data-testid="time-off-start"
            >
          </label>
          <label class="grid gap-1.5 text-sm">
            <span class="font-medium">To</span>
            <input
              v-model="endLocal"
              type="time"
              required
              class="field"
              data-testid="time-off-end"
            >
          </label>
        </div>
        <p class="text-sm text-muted">
          Times use {{ timeOff?.timezone ?? 'the shop timezone' }}. A new booking cannot overlap this range. Appointments already on the book are listed if they conflict, and they are not cancelled.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="submit"
            class="btn-primary"
            :disabled="pending"
            data-testid="time-off-save"
          >
            {{ editingId ? 'Save changes' : 'Add time off' }}
          </button>
          <button
            v-if="editingId"
            type="button"
            class="btn-ghost"
            :disabled="pending"
            @click="resetForm"
          >
            Cancel edit
          </button>
        </div>
      </form>

      <section
        class="card p-5"
        data-testid="time-off-list"
      >
        <h2 class="font-display text-xl">
          Scheduled time off
        </h2>
        <p
          v-if="!entries.length"
          class="mt-3 text-sm text-muted"
        >
          No time off is scheduled.
        </p>
        <ul
          v-else
          class="mt-4 flex flex-col gap-3"
        >
          <li
            v-for="entry in entries"
            :key="entry.id"
            class="rounded-card border border-line px-4 py-3"
          >
            <p class="font-medium">
              {{ entry.staffName }}
            </p>
            <p class="text-sm text-muted">
              {{ entryLabel(entry) }}
            </p>
            <div
              v-if="isOwner"
              class="mt-3 flex flex-wrap gap-2"
            >
              <button
                type="button"
                class="btn-secondary"
                @click="editEntry(entry)"
              >
                Edit
              </button>
              <button
                v-if="confirmRemoveId !== entry.id"
                type="button"
                class="btn-ghost"
                :disabled="pending"
                @click="confirmRemoveId = entry.id"
              >
                Remove
              </button>
              <template v-else>
                <button
                  type="button"
                  class="btn-primary"
                  :disabled="pending"
                  @click="remove(entry.id)"
                >
                  Confirm remove
                </button>
                <button
                  type="button"
                  class="btn-ghost"
                  :disabled="pending"
                  @click="confirmRemoveId = null"
                >
                  Keep
                </button>
              </template>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
