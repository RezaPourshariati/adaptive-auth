<script setup lang="ts">
import { longDateLabel } from '~/utils/timeline-layout'

defineProps<{
  date: string
  today: string
}>()

const emit = defineEmits<{
  shift: [days: number]
  today: []
  pick: [date: string]
  refresh: []
  walkIn: []
  block: []
}>()
</script>

<template>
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
        @click="emit('shift', -1)"
      >
        <i
          class="pi pi-chevron-left text-xs"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        class="min-h-11 border-x border-line px-3 text-sm font-semibold hover:bg-paper-deep"
        @click="emit('today')"
      >
        Today
      </button>
      <button
        type="button"
        class="min-h-11 px-3 hover:bg-paper-deep"
        aria-label="Next day"
        @click="emit('shift', 1)"
      >
        <i
          class="pi pi-chevron-right text-xs"
          aria-hidden="true"
        />
      </button>
    </div>
    <input
      :value="date"
      type="date"
      class="field !w-auto"
      :aria-label="`Selected date, today is ${today}`"
      @change="emit('pick', ($event.target as HTMLInputElement).value)"
    >
    <span class="hidden text-sm font-semibold sm:inline">
      {{ longDateLabel(date) }}
      <span
        v-if="date === today"
        class="ml-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent-deep"
      >Today</span>
    </span>
    <span class="flex-1" />
    <NuxtLink
      :to="`/app/day-book?localDate=${date}`"
      class="btn-ghost"
    >
      Day book
    </NuxtLink>
    <button
      type="button"
      class="btn-ghost"
      @click="emit('refresh')"
    >
      <i
        class="pi pi-refresh text-xs"
        aria-hidden="true"
      />
      Refresh
    </button>
    <button
      type="button"
      class="btn-secondary"
      @click="emit('block')"
    >
      Block time
    </button>
    <button
      type="button"
      class="btn-primary"
      @click="emit('walkIn')"
    >
      Add walk-in
    </button>
  </div>
</template>
