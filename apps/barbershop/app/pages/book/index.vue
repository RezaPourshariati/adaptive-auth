<script setup lang="ts">
const { data: shop } = await usePublicShop()

useHead({
  title: computed(() => shop.value ? `Book · ${shop.value.shop.name}` : 'Book an appointment'),
})
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6">
    <div class="mb-6">
      <p class="eyebrow">
        {{ shop?.shop.name ?? 'Crypto Barber Shop' }}
      </p>
      <h1 class="mt-2 font-display text-3xl sm:text-4xl">
        Book an appointment
      </h1>
      <p class="mt-2 max-w-xl text-muted">
        Choose a service, pick a barber and a time on the timeline, and leave your name and number. No account needed.
      </p>
    </div>
    <BookingFlow variant="page" />
  </div>
</template>
