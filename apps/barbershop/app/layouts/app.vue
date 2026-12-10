<script setup lang="ts">
const email = useState('staff-email', () => '')
const menuOpen = ref(false)
const route = useRoute()

const links = [
  { to: '/app/calendar', label: 'Calendar', icon: 'pi pi-calendar' },
  { to: '/app/day-book', label: 'Day book', icon: 'pi pi-book' },
  { to: '/app', label: 'Overview', icon: 'pi pi-home', exact: true },
  { to: '/app/services', label: 'Services', icon: 'pi pi-list' },
  { to: '/app/team', label: 'Barbers', icon: 'pi pi-users' },
  { to: '/app/hours', label: 'Hours', icon: 'pi pi-clock' },
  { to: '/app/time-off', label: 'Time off', icon: 'pi pi-ban' },
  { to: '/app/business', label: 'Business', icon: 'pi pi-building' },
]

watch(() => route.path, () => {
  menuOpen.value = false
})

async function logout() {
  await $fetch('/api/staff/logout', { method: 'POST' })
  await navigateTo('/app/login')
}
</script>

<template>
  <div class="min-h-screen bg-paper text-ink md:flex">
    <header class="flex items-center justify-between bg-sidebar px-4 py-3 text-stone-100 md:hidden">
      <span class="flex items-center gap-2">
        <span
          class="grid size-8 place-items-center rounded-full bg-paper font-display text-xs text-ink"
          aria-hidden="true"
        >CB</span>
        <span class="font-display">Crypto Barber</span>
      </span>
      <button
        type="button"
        class="min-h-11 rounded-control px-3 text-sm font-semibold hover:bg-stone-800"
        :aria-expanded="menuOpen"
        aria-controls="staff-menu"
        @click="menuOpen = !menuOpen"
      >
        {{ menuOpen ? 'Close' : 'Menu' }}
      </button>
    </header>
    <div
      v-if="menuOpen"
      id="staff-menu"
      class="bg-sidebar px-4 pb-4 text-stone-100 md:hidden"
    >
      <nav
        class="flex flex-col gap-1"
        aria-label="Staff"
      >
        <NuxtLink
          v-for="link in links"
          :key="`mobile-${link.to}`"
          :to="link.to"
          class="flex min-h-11 items-center gap-3 rounded-control px-3 text-stone-300 no-underline hover:bg-stone-800 hover:text-white"
          :active-class="link.exact ? undefined : 'bg-stone-800 text-white'"
          exact-active-class="bg-stone-800 text-white"
        >
          <i
            :class="link.icon"
            class="text-sm"
            aria-hidden="true"
          />
          {{ link.label }}
        </NuxtLink>
      </nav>
      <div class="mt-4 flex flex-col gap-2 border-t border-stone-800 pt-4 text-sm text-stone-400">
        <span class="truncate">{{ email }}</span>
        <NuxtLink
          to="/"
          class="text-stone-300 no-underline hover:text-white"
        >
          View public site
        </NuxtLink>
        <Button
          label="Sign out"
          severity="secondary"
          outlined
          size="small"
          @click="logout"
        />
      </div>
    </div>
    <aside class="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 bg-sidebar p-6 text-stone-100 md:flex">
      <NuxtLink
        to="/app"
        class="flex items-center gap-3 no-underline"
      >
        <span
          class="grid size-9 place-items-center rounded-full bg-paper font-display text-sm text-ink"
          aria-hidden="true"
        >CB</span>
        <span>
          <span class="block font-display text-lg leading-none">Crypto Barber</span>
          <span class="block text-xs text-stone-400">Staff</span>
        </span>
      </NuxtLink>
      <nav
        class="flex flex-col gap-1"
        aria-label="Staff"
      >
        <NuxtLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          class="flex items-center gap-3 rounded-control px-3 py-2.5 text-sm text-stone-300 no-underline hover:bg-stone-800 hover:text-white"
          :active-class="link.exact ? undefined : 'bg-stone-800 text-white shadow-[inset_3px_0_0_var(--color-accent)]'"
          exact-active-class="bg-stone-800 text-white shadow-[inset_3px_0_0_var(--color-accent)]"
        >
          <i
            :class="link.icon"
            class="text-sm"
            aria-hidden="true"
          />
          {{ link.label }}
        </NuxtLink>
      </nav>
      <div class="mt-auto flex flex-col gap-3 border-t border-stone-800 pt-4 text-sm text-stone-400">
        <span class="truncate">{{ email }}</span>
        <NuxtLink
          to="/"
          class="text-stone-300 no-underline hover:text-white"
        >
          View public site →
        </NuxtLink>
        <Button
          label="Sign out"
          severity="secondary"
          outlined
          size="small"
          @click="logout"
        />
      </div>
    </aside>
    <div class="min-w-0 flex-1 p-4 md:p-8 lg:p-10">
      <slot />
    </div>
  </div>
</template>
