<script setup lang="ts">
import type { PublicBarber, PublicBusyInterval, PublicDayTimeline } from '~/utils/booking-types'
import {
  columnCount,
  columnIndex,
  hmAtColumn,
  hourTicks,
  intervalSpan,
  longDateLabel,
  pastColumns,
  visitEnd,
} from '~/utils/timeline-layout'

interface TimelineRow {
  id: string | 'any'
  name: string
  detail: string
  hours: { startLocal: string, endLocal: string } | null
  starts: Set<string>
  busy: PublicBusyInterval[]
}

const props = defineProps<{
  day: PublicDayTimeline | null
  pending: boolean
  error: string
  serviceName: string
  durationMinutes: number
  barbers: PublicBarber[]
  selectedBarberId: string | 'any' | null
  selectedTime: string | null
  focusBarberId: string | 'any'
  zoneNote: string
}>()

const emit = defineEmits<{
  pick: [barberId: string | 'any', startLocal: string]
  focus: [barberId: string | 'any']
  retry: []
}>()

const root = ref<HTMLElement | null>(null)
const scroller = ref<HTMLElement | null>(null)

const shopWindow = computed(() => props.day?.shopHours ?? null)
const columns = computed(() => shopWindow.value ? columnCount(shopWindow.value.startLocal, shopWindow.value.endLocal) : 0)
const ticks = computed(() => shopWindow.value ? hourTicks(shopWindow.value.startLocal, shopWindow.value.endLocal) : [])
const past = computed(() => shopWindow.value ? pastColumns(shopWindow.value.startLocal, props.day?.nowLocal ?? null, columns.value) : 0)
const duration = computed(() => props.day?.durationMinutes ?? props.durationMinutes)

const rows = computed<TimelineRow[]>(() => {
  const day = props.day
  if (!day || !day.shopHours)
    return []
  const any: TimelineRow = {
    id: 'any',
    name: 'Any Barber',
    detail: 'First available',
    hours: day.shopHours,
    starts: new Set(day.anyStarts),
    busy: [],
  }
  return [
    any,
    ...day.barbers.map(barber => ({
      id: barber.id,
      name: barber.name,
      detail: barber.specialty ?? (barber.hours ? `${barber.hours.startLocal}–${barber.hours.endLocal}` : 'Not working'),
      hours: barber.hours,
      starts: new Set(barber.starts),
      busy: barber.busy,
    })),
  ]
})

const chipBarbers = computed(() => props.day?.barbers.map(item => ({ id: item.id, name: item.name })) ?? props.barbers.map(item => ({ id: item.id, name: item.name })))

const hasAnyStart = computed(() => rows.value.some(row => row.starts.size > 0))

const focusRow = computed(() => rows.value.find(row => row.id === props.focusBarberId) ?? rows.value[0] ?? null)

function cellTime(column: number) {
  return hmAtColumn(shopWindow.value!.startLocal, column)
}

function isOff(row: TimelineRow, column: number) {
  if (!row.hours)
    return true
  const time = cellTime(column)
  return time < row.hours.startLocal || time >= row.hours.endLocal
}

function busySpans(row: TimelineRow) {
  const start = shopWindow.value!.startLocal
  return row.busy
    .map(item => ({ item, span: intervalSpan(start, item.startLocal, item.endLocal, columns.value) }))
    .filter((entry): entry is { item: PublicBusyInterval, span: { start: number, end: number } } => entry.span != null)
}

function selectionSpan(row: TimelineRow) {
  if (!props.selectedTime || props.selectedBarberId !== row.id)
    return null
  return intervalSpan(shopWindow.value!.startLocal, props.selectedTime, visitEnd(props.selectedTime, duration.value), columns.value)
}

function anchorTime(row: TimelineRow) {
  if (props.selectedBarberId === row.id && props.selectedTime && row.starts.has(props.selectedTime))
    return props.selectedTime
  return [...row.starts][0] ?? null
}

function rowClass(row: TimelineRow) {
  return row.id === props.focusBarberId ? 'grid' : 'hidden md:grid'
}

function visibleStartButtons(rowId: string) {
  if (!root.value)
    return []
  return [...root.value.querySelectorAll<HTMLButtonElement>(`button[data-row="${CSS.escape(rowId)}"]`)]
    .filter(button => button.offsetParent !== null)
}

function visibleRowIds() {
  if (!root.value)
    return []
  return [...root.value.querySelectorAll<HTMLElement>('[data-track]')]
    .filter(track => track.offsetParent !== null)
    .map(track => track.dataset.track!)
}

function onKey(event: KeyboardEvent) {
  const target = event.currentTarget as HTMLButtonElement
  const rowId = target.dataset.row!
  const time = target.dataset.time!
  const inRow = visibleStartButtons(rowId)
  const index = inRow.indexOf(target)
  let next: HTMLButtonElement | undefined
  if (event.key === 'ArrowRight') {
    next = inRow[index + 1]
  }
  else if (event.key === 'ArrowLeft') {
    next = inRow[index - 1]
  }
  else if (event.key === 'Home') {
    next = inRow[0]
  }
  else if (event.key === 'End') {
    next = inRow.at(-1)
  }
  else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    const ids = visibleRowIds()
    const at = ids.indexOf(rowId)
    const neighbour = ids[event.key === 'ArrowDown' ? at + 1 : at - 1]
    if (neighbour) {
      const buttons = visibleStartButtons(neighbour)
      next = buttons.find(button => button.dataset.time! >= time) ?? buttons.at(-1)
    }
  }
  else {
    return
  }
  event.preventDefault()
  next?.focus()
}

function columnWidth() {
  const header = root.value?.querySelector<HTMLElement>('[data-col]')
  return header?.offsetWidth ?? 44
}

function scrollByHours(direction: 1 | -1) {
  scroller.value?.scrollBy({ left: direction * 6 * columnWidth(), behavior: 'smooth' })
}

function revealFirstStart() {
  const box = scroller.value
  const start = shopWindow.value
  if (!box || !start)
    return
  const row = focusRow.value
  const candidates = row && row.starts.size ? [...row.starts] : rows.value.flatMap(item => [...item.starts])
  const first = candidates.sort()[0]
  const column = first ? columnIndex(start.startLocal, first, columns.value) : null
  const target = column != null ? Math.max(0, column - 1) : past.value
  box.scrollLeft = target * columnWidth()
}

watch(() => [props.day, props.focusBarberId] as const, () => {
  void nextTick(revealFirstStart)
}, { flush: 'post' })
</script>

<template>
  <div
    ref="root"
    class="min-w-0"
    data-testid="book-timeline"
  >
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm text-muted">
        Times shown in {{ day?.timezone ?? 'shop time' }}.
        <span v-if="zoneNote"> {{ zoneNote }}</span>
      </p>
      <div
        v-if="day && !day.closed && columns"
        class="flex gap-1"
      >
        <button
          type="button"
          class="btn-secondary !min-h-9 !px-3 text-xs"
          aria-label="Earlier in the day"
          @click="scrollByHours(-1)"
        >
          <i
            class="pi pi-arrow-left text-xs"
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          class="btn-secondary !min-h-9 !px-3 text-xs"
          aria-label="Later in the day"
          @click="scrollByHours(1)"
        >
          <i
            class="pi pi-arrow-right text-xs"
            aria-hidden="true"
          />
        </button>
      </div>
    </div>

    <div
      v-if="day && !day.closed && rows.length"
      role="radiogroup"
      aria-label="Barber"
      class="mb-3 flex gap-2 overflow-x-auto pb-1 md:hidden"
    >
      <button
        type="button"
        role="radio"
        class="chip"
        :aria-checked="focusBarberId === 'any'"
        @click="emit('focus', 'any')"
      >
        Any Barber
      </button>
      <button
        v-for="barber in chipBarbers"
        :key="barber.id"
        type="button"
        role="radio"
        class="chip"
        :aria-checked="focusBarberId === barber.id"
        @click="emit('focus', barber.id)"
      >
        {{ barber.name }}
      </button>
    </div>

    <div
      v-if="pending && !day"
      class="grid gap-2"
      aria-busy="true"
    >
      <div
        v-for="index in 3"
        :key="index"
        class="h-12 animate-pulse rounded-control bg-paper-deep"
      />
      <p class="sr-only">
        Loading availability
      </p>
    </div>

    <div
      v-else-if="error"
      class="notice"
      role="alert"
    >
      {{ error }}
      <button
        type="button"
        class="ml-2 font-semibold underline"
        @click="emit('retry')"
      >
        Retry
      </button>
    </div>

    <div
      v-else-if="day && day.closed"
      class="notice flex items-center gap-3"
      data-testid="book-closed"
    >
      <i
        class="pi pi-moon text-muted"
        aria-hidden="true"
      />
      <span><strong>Closed</strong> on {{ longDateLabel(day.date) }}. Pick another day.</span>
    </div>

    <div
      v-else-if="day && !day.barbers.length"
      class="notice"
    >
      No barber offers {{ serviceName }} online right now.
    </div>

    <template v-else-if="day && shopWindow">
      <p
        v-if="!hasAnyStart"
        class="notice mb-3"
        data-testid="book-no-times"
      >
        No start times left on {{ longDateLabel(day.date) }} for {{ serviceName }}. Try another day.
      </p>

      <div
        ref="scroller"
        class="relative overflow-auto rounded-card border border-line bg-panel md:max-h-[min(60vh,34rem)]"
        :class="pending ? 'opacity-70' : ''"
        role="region"
        :aria-label="`Availability on ${longDateLabel(day.date)}`"
        :aria-busy="pending"
      >
        <div
          class="tl-grid"
          :style="{ gridTemplateColumns: `var(--tl-label) repeat(${columns}, var(--tl-col))` }"
        >
          <div
            class="sticky left-0 top-0 z-30 hidden items-end border-b border-r border-line bg-paper px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-muted md:flex"
            style="grid-row: 1; grid-column: 1;"
          >
            Barber
          </div>
          <div
            v-for="column in columns"
            :key="`head-${column}`"
            class="sticky top-0 z-20 h-8 border-b border-line bg-paper text-[11px] text-muted"
            :class="(column - 1) % 6 === 0 ? 'border-l border-l-line-strong' : (column - 1) % 3 === 0 ? 'border-l border-l-line' : ''"
            :style="{ gridRow: 1, gridColumn: column + 1 }"
            data-col
            aria-hidden="true"
          >
            <span
              v-if="ticks.find(tick => tick.column === column - 1)"
              class="block pl-1 pt-1.5 font-semibold"
            >{{ ticks.find(tick => tick.column === column - 1)!.label }}</span>
          </div>

          <template
            v-for="(row, rowIndex) in rows"
            :key="row.id"
          >
            <div
              class="sticky left-0 z-10 hidden flex-col justify-center border-b border-r border-line bg-panel px-3 md:flex"
              :class="row.id === 'any' ? 'bg-paper-deep' : ''"
              :style="{ gridRow: rowIndex + 2, gridColumn: 1, minHeight: 'var(--tl-row)' }"
            >
              <span class="truncate text-sm font-semibold">{{ row.name }}</span>
              <span class="truncate text-xs text-muted">{{ row.detail }}</span>
            </div>
            <div
              class="relative border-b border-line"
              :class="rowClass(row)"
              :style="{
                gridRow: rowIndex + 2,
                gridColumn: `2 / span ${columns}`,
                gridTemplateColumns: `repeat(${columns}, var(--tl-col))`,
                minHeight: 'var(--tl-row)',
              }"
              :data-track="row.id"
            >
              <div
                v-for="column in columns"
                :key="`cell-${row.id}-${column}`"
                class="relative flex items-stretch p-[2px]"
                :class="[
                  (column - 1) % 6 === 0 ? 'border-l border-l-line-strong' : (column - 1) % 3 === 0 ? 'border-l border-l-line' : '',
                  isOff(row, column - 1) ? 'tl-off' : column - 1 < past ? 'tl-past' : '',
                ]"
                :style="{ gridRow: 1, gridColumn: column }"
              >
                <button
                  v-if="row.starts.has(cellTime(column - 1))"
                  type="button"
                  class="flex w-full items-center justify-center rounded-md border text-[11px] font-semibold leading-none transition-colors"
                  :class="selectedBarberId === row.id && selectedTime === cellTime(column - 1)
                    ? 'border-accent bg-accent text-white'
                    : 'border-ok/25 bg-ok-soft text-ok hover:border-ok hover:bg-ok hover:text-white'"
                  :aria-label="`${row.name}, ${cellTime(column - 1)} to ${visitEnd(cellTime(column - 1), duration)}`"
                  :aria-pressed="selectedBarberId === row.id && selectedTime === cellTime(column - 1)"
                  :tabindex="anchorTime(row) === cellTime(column - 1) ? 0 : -1"
                  :data-row="row.id"
                  :data-time="cellTime(column - 1)"
                  data-testid="book-time"
                  @click="emit('pick', row.id, cellTime(column - 1))"
                  @keydown="onKey"
                >
                  {{ cellTime(column - 1) }}
                </button>
              </div>

              <div
                v-for="(entry, busyIndex) in busySpans(row)"
                :key="`busy-${row.id}-${busyIndex}`"
                class="z-10 m-[2px] flex items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11px] font-semibold"
                :class="entry.item.kind === 'booked' ? 'bg-busy text-busy-ink' : 'tl-blocked text-busy-ink'"
                :style="{ gridRow: 1, gridColumn: `${entry.span.start + 1} / ${entry.span.end + 1}` }"
              >
                <i
                  :class="entry.item.kind === 'booked' ? 'pi pi-user' : 'pi pi-ban'"
                  class="text-[10px]"
                  aria-hidden="true"
                />
                <span
                  v-if="entry.span.end - entry.span.start >= 3"
                  class="truncate"
                >{{ entry.item.kind === 'booked' ? 'Booked' : 'Blocked' }}</span>
                <span class="sr-only">{{ entry.item.kind === 'booked' ? 'Booked' : 'Blocked' }} {{ entry.item.startLocal }} to {{ entry.item.endLocal }}</span>
              </div>

              <div
                v-if="selectionSpan(row)"
                class="pointer-events-none z-20 m-[2px] flex items-center overflow-hidden rounded-md border-2 border-accent bg-accent-soft px-1.5 text-[11px] font-semibold text-accent-deep"
                :style="{ gridRow: 1, gridColumn: `${selectionSpan(row)!.start + 1} / ${selectionSpan(row)!.end + 1}` }"
                aria-hidden="true"
              >
                <span
                  v-if="selectionSpan(row)!.end - selectionSpan(row)!.start >= 4"
                  class="truncate"
                >Your visit · {{ selectedTime }}–{{ visitEnd(selectedTime!, duration) }}</span>
              </div>
            </div>
          </template>
        </div>
      </div>

      <ul
        class="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted"
        aria-label="Legend"
      >
        <li class="flex items-center gap-1.5">
          <span class="inline-block h-4 w-7 rounded border border-ok/25 bg-ok-soft" /> Available start
        </li>
        <li class="flex items-center gap-1.5">
          <span class="inline-block h-4 w-7 rounded border-2 border-accent bg-accent-soft" /> Your visit ({{ duration }} min)
        </li>
        <li class="flex items-center gap-1.5">
          <span class="inline-block h-4 w-7 rounded bg-busy" /> Booked
        </li>
        <li class="flex items-center gap-1.5">
          <span class="tl-blocked inline-block h-4 w-7 rounded" /> Blocked
        </li>
        <li class="flex items-center gap-1.5">
          <span class="tl-off inline-block h-4 w-7 rounded border border-line" /> Outside hours
        </li>
        <li
          v-if="past"
          class="flex items-center gap-1.5"
        >
          <span class="tl-past inline-block h-4 w-7 rounded border border-line" /> Already passed
        </li>
      </ul>
    </template>
  </div>
</template>
