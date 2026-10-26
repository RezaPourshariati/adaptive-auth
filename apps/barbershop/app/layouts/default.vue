<script setup lang="ts">
const { data: shop } = usePublicShop()
const route = useRoute()

const name = computed(() => shop.value?.shop.name ?? 'Crypto Barber Shop')
const phoneHref = computed(() => shop.value?.shop.phone ? `tel:${shop.value.shop.phone.replace(/[^+\d]/g, '')}` : null)
const onHome = computed(() => route.path === '/')

const sections = [
  { hash: '#services', label: 'Services' },
  { hash: '#barbers', label: 'Barbers' },
  { hash: '#visit', label: 'Visit' },
]
</script>

<template>
  <div class="flex min-h-screen flex-col bg-paper text-ink">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-panel focus:px-4 focus:py-2 focus:shadow-card"
    >
      Skip to content
    </a>
    <header class="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <NuxtLink
          to="/"
          class="flex items-center gap-2 no-underline"
        >
          <span
            class="grid size-9 place-items-center rounded-full bg-ink font-display text-sm text-paper"
            aria-hidden="true"
          >CB</span>
          <span class="font-display text-base leading-none sm:text-lg">{{ name }}</span>
        </NuxtLink>
        <nav
          class="flex items-center gap-1 sm:gap-2"
          aria-label="Site"
        >
          <NuxtLink
            v-for="section in sections"
            :key="section.hash"
            :to="onHome ? section.hash : `/${section.hash}`"
            class="hidden min-h-10 items-center rounded-full px-3 text-sm text-muted no-underline hover:bg-paper-deep hover:text-ink md:inline-flex"
          >
            {{ section.label }}
          </NuxtLink>
          <a
            v-if="phoneHref"
            :href="phoneHref"
            class="hidden min-h-10 items-center rounded-full px-3 text-sm text-muted no-underline hover:bg-paper-deep hover:text-ink sm:inline-flex"
          >
            {{ shop?.shop.phone }}
          </a>
          <NuxtLink
            to="/book"
            class="btn-primary min-h-10! whitespace-nowrap"
          >
            Book now
          </NuxtLink>
        </nav>
      </div>
    </header>

    <main
      id="main"
      class="flex-1"
    >
      <slot />
    </main>

    <footer class="border-t border-line bg-paper-deep/60">
      <div class="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div>
          <p class="font-display text-base text-ink">
            {{ name }}
          </p>
          <p v-if="shop">
            {{ shop.shop.addressLine }}, {{ shop.shop.city }}, {{ shop.shop.region }} {{ shop.shop.postalCode }}
          </p>
          <p v-if="shop">
            <a
              :href="phoneHref ?? '#'"
              class="no-underline hover:text-ink"
            >{{ shop.shop.phone }}</a>
            · <a
              :href="`mailto:${shop.shop.email}`"
              class="no-underline hover:text-ink"
            >{{ shop.shop.email }}</a>
          </p>
        </div>
        <NuxtLink
          to="/app"
          class="inline-flex min-h-10 items-center self-start text-sm no-underline hover:text-ink"
        >
          Staff sign in →
        </NuxtLink>
      </div>
    </footer>
  </div>
</template>
