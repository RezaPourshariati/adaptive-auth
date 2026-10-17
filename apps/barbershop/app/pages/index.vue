<template>
  <main class="mx-auto max-w-xl px-6 py-16">
    <p class="text-xs uppercase tracking-widest text-muted">
      Crypto Barber Shop
    </p>
    <h1 class="mb-3 text-3xl font-semibold">
      Book a visit
    </h1>
    <p class="mb-6 text-muted">
      Choose a service, a barber, and a time. No account needed.
    </p>
    <div class="flex flex-wrap gap-4">
      <NuxtLink
        to="/book"
        class="inline-flex min-h-11 items-center rounded bg-accent px-4 text-white"
      >
        Book an appointment
      </NuxtLink>
      <NuxtLink
        to="/app"
        class="inline-flex min-h-11 items-center underline"
      >
        Staff dashboard
      </NuxtLink>
    </div>
  </main>
</template>
