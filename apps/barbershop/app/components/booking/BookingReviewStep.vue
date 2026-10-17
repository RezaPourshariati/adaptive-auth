<script setup lang="ts">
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
  <div class="grid gap-3 rounded border border-line bg-panel p-4">
    <p><span class="text-muted">Service</span><br>{{ serviceName }}</p>
    <p><span class="text-muted">Duration</span><br>{{ durationMinutes }} min</p>
    <p><span class="text-muted">Price</span><br>{{ priceLabel }}</p>
    <p><span class="text-muted">Barber</span><br>{{ barberLabel }}</p>
    <p><span class="text-muted">When</span><br>{{ date }} · {{ startLocal }}–{{ endLocal }}</p>
    <p class="text-sm text-muted">
      Times shown in {{ timezone }}.
    </p>
    <p><span class="text-muted">Name</span><br>{{ guestName }}</p>
    <p><span class="text-muted">Phone</span><br>{{ guestPhone }}</p>
    <p v-if="guestEmail">
      <span class="text-muted">Email</span><br>{{ guestEmail }}
    </p>
    <p v-if="notes">
      <span class="text-muted">Notes</span><br>{{ notes }}
    </p>
    <p class="text-sm">
      To cancel or change this appointment, contact the shop at least {{ cancelNoticeHours }} hours ahead.
      <span v-if="shopPhone"> Call {{ shopPhone }}.</span>
    </p>
    <p
      v-if="contactInstructions"
      class="text-sm text-muted"
    >
      {{ contactInstructions }}
    </p>
  </div>
</template>
