<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { formatPrice } from '~/utils/booking-state'

const { data: shop } = await usePublicShop()

const flow = ref<(ComponentPublicInstance & { chooseService: (id: string) => void }) | null>(null)

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const openToday = computed(() => todayHours(shop.value))
const openDays = computed(() => (shop.value?.hours ?? []).filter(day => !day.closed).length)
const phoneHref = computed(() => shop.value?.shop.phone ? `tel:${shop.value.shop.phone.replace(/[^+\d]/g, '')}` : '#')
const fromPrice = computed(() => {
  const services = shop.value?.services ?? []
  if (!services.length)
    return null
  const cheapest = services.reduce((low, item) => item.priceCents < low.priceCents ? item : low)
  return formatPrice(cheapest.priceCents, cheapest.currency)
})

function serviceCount(barberId: string) {
  return shop.value?.barbers.find(item => item.id === barberId)?.serviceIds.length ?? 0
}

function bookService(serviceId: string) {
  flow.value?.chooseService(serviceId)
  document.getElementById('book')?.scrollIntoView({ block: 'start' })
}

useHead({
  title: computed(() => shop.value ? `${shop.value.shop.name} · Book a visit` : 'Book a visit'),
})
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div
        class="pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <div class="absolute -right-24 -top-24 size-96 rounded-full bg-accent-soft blur-3xl" />
        <div class="absolute -left-32 top-40 size-80 rounded-full bg-paper-deep blur-3xl" />
      </div>
      <div class="mx-auto grid max-w-6xl gap-10 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:pb-16 lg:pt-16">
        <div>
          <p class="eyebrow mb-4">
            {{ shop?.shop.city }}, {{ shop?.shop.region }}
          </p>
          <h1 class="font-display text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
            Walk out sharper.
          </h1>
          <p class="mt-5 max-w-xl text-lg text-muted">
            Pick a service, see every barber’s open chair on one timeline, and book the time that suits you. No account needed.
          </p>
          <div class="mt-7 flex flex-wrap gap-3">
            <a
              href="#book"
              class="btn-primary !min-h-12 !px-6 !text-base"
            >
              Book an appointment
            </a>
            <a
              href="#services"
              class="btn-secondary !min-h-12 !px-6 !text-base"
            >
              See services
            </a>
          </div>
          <dl class="mt-9 grid max-w-xl grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div class="card p-4">
              <dt class="eyebrow">
                Today
              </dt>
              <dd class="mt-1 font-semibold">
                {{ openToday ? `Open ${openToday}` : 'Closed today' }}
              </dd>
            </div>
            <div class="card p-4">
              <dt class="eyebrow">
                Barbers
              </dt>
              <dd class="mt-1 font-semibold">
                {{ shop?.barbers.length ?? 0 }} on the floor
              </dd>
            </div>
            <div
              v-if="fromPrice"
              class="card p-4"
            >
              <dt class="eyebrow">
                Prices
              </dt>
              <dd class="mt-1 font-semibold">
                From {{ fromPrice }}
              </dd>
            </div>
          </dl>
        </div>
        <div
          class="relative hidden lg:block"
          aria-hidden="true"
        >
          <div class="card rotate-[-2deg] p-6">
            <p class="eyebrow">
              How it works
            </p>
            <ol class="mt-4 grid gap-4 text-sm">
              <li class="flex gap-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-semibold text-paper">1</span>
                <span><strong>Choose a service.</strong> Every start time you see already fits its full length.</span>
              </li>
              <li class="flex gap-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-semibold text-paper">2</span>
                <span><strong>Pick a chair and a time.</strong> Barbers run as rows, the day runs left to right.</span>
              </li>
              <li class="flex gap-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-semibold text-paper">3</span>
                <span><strong>Leave your name and number.</strong> You get a reference as soon as the shop confirms.</span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <BookingFlow
        ref="flow"
        variant="embedded"
      />
    </section>

    <section
      id="services"
      class="scroll-mt-20 bg-paper-deep/50 py-16"
    >
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="eyebrow">
              Services
            </p>
            <h2 class="mt-2 font-display text-3xl">
              What’s on the menu
            </h2>
          </div>
          <p class="max-w-md text-sm text-muted">
            Prices and lengths come straight from the shop’s current list. Pick one to jump to the timeline.
          </p>
        </div>
        <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="service in shop?.services ?? []"
            :key="service.id"
            class="card flex flex-col gap-3 p-5"
          >
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-display text-xl">
                {{ service.name }}
              </h3>
              <span class="rounded-full bg-paper-deep px-3 py-1 text-sm font-semibold">
                {{ formatPrice(service.priceCents, service.currency) }}
              </span>
            </div>
            <p class="text-sm text-muted">
              {{ service.durationMinutes }} min<template v-if="service.description">
                · {{ service.description }}
              </template>
            </p>
            <button
              type="button"
              class="btn-secondary mt-auto self-start"
              @click="bookService(service.id)"
            >
              Book {{ service.name }}
            </button>
          </li>
        </ul>
      </div>
    </section>

    <section
      id="barbers"
      class="scroll-mt-20 py-16"
    >
      <div class="mx-auto max-w-6xl px-4 sm:px-6">
        <p class="eyebrow">
          Barbers
        </p>
        <h2 class="mt-2 font-display text-3xl">
          The chairs
        </h2>
        <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <li
            v-for="barber in shop?.barbers ?? []"
            :key="barber.id"
            class="card flex items-center gap-4 p-5"
          >
            <span
              class="grid size-12 shrink-0 place-items-center rounded-full bg-accent-soft font-display text-lg text-accent-deep"
              aria-hidden="true"
            >{{ barber.name.slice(0, 1) }}</span>
            <div class="min-w-0">
              <h3 class="truncate font-semibold">
                {{ barber.name }}
              </h3>
              <p class="text-sm text-muted">
                {{ barber.specialty || `${serviceCount(barber.id)} services` }}
              </p>
            </div>
          </li>
        </ul>
      </div>
    </section>

    <section
      id="visit"
      class="scroll-mt-20 bg-ink py-16 text-paper"
    >
      <div class="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <p class="eyebrow !text-stone-400">
            Visit
          </p>
          <h2 class="mt-2 font-display text-3xl">
            Find us
          </h2>
          <address
            v-if="shop"
            class="mt-6 grid gap-2 not-italic text-stone-300"
          >
            <p>{{ shop.shop.addressLine }}</p>
            <p>{{ shop.shop.city }}, {{ shop.shop.region }} {{ shop.shop.postalCode }}, {{ shop.shop.country }}</p>
            <p>
              <a
                :href="phoneHref"
                class="font-semibold text-paper no-underline hover:underline"
              >{{ shop.shop.phone }}</a>
            </p>
          </address>
          <p class="mt-6 max-w-md text-sm text-stone-400">
            To cancel or change a booking, contact the shop at least {{ shop?.shop.cancelNoticeHours }} hours ahead.
            <template v-if="shop?.shop.contactInstructions">
              {{ shop.shop.contactInstructions }}
            </template>
          </p>
        </div>
        <div>
          <p class="eyebrow !text-stone-400">
            Hours · {{ openDays }} days a week
          </p>
          <table class="mt-4 w-full text-sm">
            <tbody>
              <tr
                v-for="day in shop?.hours ?? []"
                :key="day.weekday"
                class="border-b border-stone-800"
              >
                <th
                  scope="row"
                  class="py-2 text-left font-medium text-stone-300"
                >
                  {{ WEEKDAYS[day.weekday] }}
                </th>
                <td class="py-2 text-right tabular-nums">
                  <span
                    v-if="day.closed"
                    class="text-stone-500"
                  >Closed</span>
                  <span v-else>{{ day.startLocal }}–{{ day.endLocal }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3 text-xs text-stone-500">
            Times in {{ shop?.shop.timezone }}.
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
