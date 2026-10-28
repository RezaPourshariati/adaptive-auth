<script setup lang="ts">
import type { CalendarBlockItem } from '~/utils/calendar-types'
import { blockTimeLabel } from '~/utils/calendar-layout'

defineProps<{
  block: CalendarBlockItem
  compact: boolean
}>()
</script>

<template>
  <div class="h-full overflow-hidden border border-dashed border-stone-500 bg-stone-300/80 px-1 py-0.5 text-left">
    <p class="truncate text-sm font-medium">
      {{ block.title }}
    </p>
    <p
      v-if="!compact"
      class="truncate text-xs"
    >
      {{ block.title === 'Time off' ? 'Time off' : (block.staffMemberId ? 'Blocked' : 'Shop-wide') }}
      {{ blockTimeLabel(block.startLocal, block.endLocal) }}
    </p>
  </div>
</template>
