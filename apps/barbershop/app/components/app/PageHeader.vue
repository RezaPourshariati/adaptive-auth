<script setup lang="ts">
defineProps<{
  title: string
  eyebrow?: string
  description?: string
}>()
</script>

<template>
  <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <p
        v-if="eyebrow"
        class="eyebrow"
      >
        {{ eyebrow }}
      </p>
      <h1 class="m-0 font-display text-3xl leading-tight">
        {{ title }}
      </h1>
      <p
        v-if="description"
        class="mt-1 max-w-2xl text-sm text-muted"
      >
        {{ description }}
      </p>
    </div>
    <div
      v-if="$slots.default"
      class="flex flex-wrap gap-2"
    >
      <slot />
    </div>
  </div>
</template>
