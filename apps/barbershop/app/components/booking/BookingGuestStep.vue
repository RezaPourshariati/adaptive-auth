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
  <div class="grid gap-4">
    <label class="grid gap-1">
      <span>Name</span>
      <input
        :value="guestName"
        type="text"
        name="name"
        autocomplete="name"
        required
        class="min-h-11 rounded border border-line bg-panel px-3"
        :aria-invalid="Boolean(errors.guestName)"
        :aria-describedby="errors.guestName ? 'guest-name-error' : undefined"
        data-testid="book-name"
        @input="emit('update:guestName', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestName"
        id="guest-name-error"
        class="text-sm text-accent"
      >
        {{ errors.guestName }}
      </span>
    </label>
    <label class="grid gap-1">
      <span>Phone</span>
      <input
        :value="guestPhone"
        type="tel"
        name="tel"
        autocomplete="tel"
        inputmode="tel"
        required
        class="min-h-11 rounded border border-line bg-panel px-3"
        :aria-invalid="Boolean(errors.guestPhone)"
        :aria-describedby="errors.guestPhone ? 'guest-phone-error' : undefined"
        data-testid="book-phone"
        @input="emit('update:guestPhone', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestPhone"
        id="guest-phone-error"
        class="text-sm text-accent"
      >
        {{ errors.guestPhone }}
      </span>
    </label>
    <label class="grid gap-1">
      <span>Email <span class="text-muted">(optional)</span></span>
      <input
        :value="guestEmail"
        type="email"
        name="email"
        autocomplete="email"
        inputmode="email"
        class="min-h-11 rounded border border-line bg-panel px-3"
        :aria-invalid="Boolean(errors.guestEmail)"
        :aria-describedby="errors.guestEmail ? 'guest-email-error' : undefined"
        @input="emit('update:guestEmail', ($event.target as HTMLInputElement).value)"
      >
      <span
        v-if="errors.guestEmail"
        id="guest-email-error"
        class="text-sm text-accent"
      >
        {{ errors.guestEmail }}
      </span>
    </label>
    <label class="grid gap-1">
      <span>Notes <span class="text-muted">(optional)</span></span>
      <textarea
        :value="notes"
        name="notes"
        rows="3"
        class="rounded border border-line bg-panel px-3 py-2"
        :aria-invalid="Boolean(errors.notes)"
        :aria-describedby="errors.notes ? 'guest-notes-error' : undefined"
        @input="emit('update:notes', ($event.target as HTMLTextAreaElement).value)"
      />
      <span
        v-if="errors.notes"
        id="guest-notes-error"
        class="text-sm text-accent"
      >
        {{ errors.notes }}
      </span>
    </label>
  </div>
</template>
