<script setup lang="ts">
import { longDateLabel } from '~/utils/timeline-layout'

defineProps<{
  serviceName: string
  durationMinutes: number
  priceLabel: string
  barberLabel: string
  date: string
  startLocal: string
  endLocal: string
  guestName: string
  guestPhone: string
  guestEmail: string
  notes: string
  timezone: string
  cancelNoticeHours: number
  contactInstructions: string
  shopPhone: string
}>()
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
    <dl class="grid gap-4 rounded-card border border-line bg-paper-deep/60 p-5 sm:grid-cols-2">
      <div class="sm:col-span-2">
        <dt class="eyebrow">
          Service
        </dt>
        <dd class="mt-1 font-display text-xl">
          {{ serviceName }}
        </dd>
        <dd class="text-sm text-muted">
          {{ durationMinutes }} min · {{ priceLabel }}
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          Barber
        </dt>
        <dd class="mt-1 font-semibold">
          {{ barberLabel }}
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          When
        </dt>
        <dd class="mt-1 font-semibold">
          {{ longDateLabel(date) }}
        </dd>
        <dd class="text-sm">
          {{ startLocal }}–{{ endLocal }} <span class="text-muted">({{ timezone }})</span>
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          Name
        </dt>
        <dd class="mt-1">
          {{ guestName }}
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          Phone
        </dt>
        <dd class="mt-1">
          {{ guestPhone }}
        </dd>
      </div>
      <div v-if="guestEmail">
        <dt class="eyebrow">
          Email
        </dt>
        <dd class="mt-1 break-all">
          {{ guestEmail }}
        </dd>
      </div>
      <div
        v-if="notes"
        class="sm:col-span-2"
      >
        <dt class="eyebrow">
          Notes
        </dt>
        <dd class="mt-1 whitespace-pre-line">
          {{ notes }}
        </dd>
      </div>
    </dl>
    <div class="rounded-card border border-line p-5 text-sm">
      <p class="eyebrow mb-2">
        Before you confirm
      </p>
      <p>
        The time is held only once the shop confirms it on the next step.
      </p>
      <p class="mt-3">
        To cancel or change this appointment, contact the shop at least {{ cancelNoticeHours }} hours ahead.
        <a
          v-if="shopPhone"
          :href="`tel:${shopPhone.replace(/[^+\d]/g, '')}`"
          class="font-semibold text-accent"
        >Call {{ shopPhone }}</a>
      </p>
      <p
        v-if="contactInstructions"
        class="mt-2 text-muted"
      >
        {{ contactInstructions }}
      </p>
    </div>
  </div>
</template>
