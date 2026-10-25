<script setup lang="ts">
defineProps<{
  guestName: string
  guestPhone: string
  guestEmail: string
  notes: string
  errors: Record<string, string>
}>()

const emit = defineEmits<{
  'update:guestName': [value: string]
  'update:guestPhone': [value: string]
  'update:guestEmail': [value: string]
  'update:notes': [value: string]
}>()
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <label class="grid gap-1.5 text-sm">
      <span class="font-medium">Name</span>
      <input
        :value="guestName"
        type="text"
        name="name"
        autocomplete="name"
        required
        class="field"
        :aria-invalid="Boolean(errors.guestName)"
        :aria-describedby="errors.guestName ? 'guest-name-error' : undefined"
        data-testid="book-name"
        @input="emit('update:guestName', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestName"
        id="guest-name-error"
        class="text-xs text-accent-deep"
      >
        {{ errors.guestName }}
      </span>
    </label>
    <label class="grid gap-1.5 text-sm">
      <span class="font-medium">Phone</span>
      <input
        :value="guestPhone"
        type="tel"
        name="tel"
        autocomplete="tel"
        inputmode="tel"
        required
        class="field"
        :aria-invalid="Boolean(errors.guestPhone)"
        :aria-describedby="errors.guestPhone ? 'guest-phone-error' : 'guest-phone-hint'"
        data-testid="book-phone"
        @input="emit('update:guestPhone', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestPhone"
        id="guest-phone-error"
        class="text-xs text-accent-deep"
      >
        {{ errors.guestPhone }}
      </span>
      <span
        v-else
        id="guest-phone-hint"
        class="text-xs text-muted"
      >
        The shop uses this if anything changes.
      </span>
    </label>
    <label class="grid gap-1.5 text-sm sm:col-span-2">
      <span class="font-medium">Email <span class="font-normal text-muted">(optional)</span></span>
      <input
        :value="guestEmail"
        type="email"
        name="email"
        autocomplete="email"
        inputmode="email"
        class="field"
        :aria-invalid="Boolean(errors.guestEmail)"
        :aria-describedby="errors.guestEmail ? 'guest-email-error' : undefined"
        @input="emit('update:guestEmail', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestEmail"
        id="guest-email-error"
        class="text-xs text-accent-deep"
      >
        {{ errors.guestEmail }}
      </span>
    </label>
    <label class="grid gap-1.5 text-sm sm:col-span-2">
      <span class="font-medium">Notes <span class="font-normal text-muted">(optional)</span></span>
      <textarea
        :value="notes"
        name="notes"
        rows="3"
        class="field min-h-24 py-2"
        placeholder="Anything your barber should know"
        :aria-invalid="Boolean(errors.notes)"
        :aria-describedby="errors.notes ? 'guest-notes-error' : undefined"
        @input="emit('update:notes', ($event.target as HTMLTextAreaElement).value)"
      />
      <span
        v-if="errors.notes"
        id="guest-notes-error"
        class="text-xs text-accent-deep"
      >
        {{ errors.notes }}
      </span>
    </label>
  </div>
</template>
