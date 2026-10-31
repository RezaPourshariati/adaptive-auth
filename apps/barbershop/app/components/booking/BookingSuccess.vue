<script setup lang="ts">
import type { PublicConfirmation } from '~/utils/booking-types'
import { formatPrice } from '~/utils/booking-state'
import { managementHref } from '~/utils/manage-link'
import { longDateLabel } from '~/utils/timeline-layout'

const props = defineProps<{
  confirmation: PublicConfirmation
}>()

const emit = defineEmits<{
  again: []
}>()

const copyState = ref<'idle' | 'copied' | 'failed'>('idle')
const manageLink = computed(() => {
  const token = props.confirmation.managementToken
  if (!token || !import.meta.client)
    return ''
  return managementHref(window.location.origin, token)
})

async function copyLink() {
  if (!manageLink.value)
    return
  try {
    await navigator.clipboard.writeText(manageLink.value)
    copyState.value = 'copied'
  }
  catch {
    copyState.value = 'failed'
  }
}
</script>

<template>
  <div data-testid="book-success">
    <div class="mb-5 flex items-start gap-3">
      <span
        class="grid size-11 shrink-0 place-items-center rounded-full bg-ok text-white"
        aria-hidden="true"
      >
        <i class="pi pi-check" />
      </span>
      <div>
        <p class="text-sm text-muted">
          You’re booked, {{ confirmation.guestName }}.
        </p>
        <p class="font-display text-2xl">
          Reference <span class="tracking-wider">{{ confirmation.reference }}</span>
        </p>
      </div>
    </div>
    <dl class="grid gap-4 rounded-card border border-line bg-paper-deep/60 p-5 sm:grid-cols-2">
      <div class="sm:col-span-2">
        <dt class="eyebrow">
          Service
        </dt>
        <dd
          v-for="service in confirmation.services"
          :key="service.serviceName"
          class="mt-1"
        >
          <span class="font-semibold">{{ service.serviceName }}</span>
          <span class="text-muted"> · {{ service.durationMinutes }} min · {{ formatPrice(service.priceCents, service.currency) }}</span>
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          Barber
        </dt>
        <dd class="mt-1 font-semibold">
          {{ confirmation.staffName }}
        </dd>
      </div>
      <div>
        <dt class="eyebrow">
          When
        </dt>
        <dd class="mt-1 font-semibold">
          {{ longDateLabel(confirmation.localDate) }}
        </dd>
        <dd class="text-sm">
          {{ confirmation.startLocal }}–{{ confirmation.endLocal }} <span class="text-muted">({{ confirmation.timezone }})</span>
        </dd>
      </div>
    </dl>
    <div
      v-if="confirmation.managementToken"
      class="mt-4 rounded-card border border-line p-4"
      data-testid="book-manage-link"
    >
      <p class="font-medium">
        Your cancellation link
      </p>
      <p class="mt-1 text-sm text-muted">
        Save this link if you want to cancel online later. It stays in this browser until you close the tab, and it is not sent by email or text.
      </p>
      <p
        v-if="manageLink"
        class="mt-3 break-all font-mono text-sm"
      >
        {{ manageLink }}
      </p>
      <button
        type="button"
        class="btn-secondary mt-3"
        @click="copyLink"
      >
        {{ copyState === 'copied' ? 'Copied' : 'Copy link' }}
      </button>
      <p
        v-if="copyState === 'failed'"
        class="mt-2 text-sm"
      >
        Copy didn’t work. Select the link above and copy it yourself.
      </p>
    </div>
    <p class="mt-4 text-sm">
      To cancel or change this appointment, contact the shop at least {{ confirmation.cancelNoticeHours }} hours ahead.
      <a
        v-if="confirmation.shopPhone"
        :href="`tel:${confirmation.shopPhone.replace(/[^+\d]/g, '')}`"
        class="font-semibold text-accent"
      >Call {{ confirmation.shopPhone }}</a>
    </p>
    <p
      v-if="confirmation.contactInstructions"
      class="mt-1 text-sm text-muted"
    >
      {{ confirmation.contactInstructions }}
    </p>
    <p class="mt-1 text-sm text-muted">
      Keep this reference. It is the quickest way for the shop to find your visit.
    </p>
    <button
      type="button"
      class="btn-secondary mt-5"
      @click="emit('again')"
    >
      Book another visit
    </button>
  </div>
</template>
