<script setup lang="ts">
import { shortDateLabel } from '~/utils/timeline-layout'

definePageMeta({ layout: 'app' })

interface ServiceRow {
  id: string
  name: string
}

interface StaffRow {
  id: string
  name: string
  specialty: string | null
  active: boolean
  serviceIds: string[]
  canDelete: boolean
}

interface UpcomingVisit {
  id: string
  localDate: string
  startLocal: string
  endLocal: string
  guestName: string
}

interface ApiFailure {
  statusMessage?: string
  data?: { data?: { code?: string, total?: number, visits?: UpcomingVisit[] } }
}

const { data: me } = await useFetch<{ user: { role: string } }>('/api/staff/me')
const isOwner = computed(() => me.value?.user.role === 'owner')
const { data: teamData, refresh: refreshTeam } = await useFetch<{ staff: StaffRow[] }>('/api/staff/team')
const { data: serviceData } = await useFetch<{ services: ServiceRow[] }>('/api/staff/services')
const staff = computed(() => teamData.value?.staff ?? [])
const services = computed(() => serviceData.value?.services ?? [])
const error = ref('')
const pending = ref(false)
const panel = ref<'form' | 'deactivate' | 'delete' | null>(null)
const panelEl = ref<HTMLElement | null>(null)
const target = ref<StaffRow | null>(null)
const upcoming = ref<{ total: number, visits: UpcomingVisit[] } | null>(null)
const form = reactive({
  id: '',
  name: '',
  specialty: '',
  active: true,
  serviceIds: [] as string[],
})

function serviceNames(ids: string[]) {
  const names = services.value.filter(item => ids.includes(item.id)).map(item => item.name)
  return names.length ? names.join(', ') : 'None assigned'
}

/** One panel at a time, so a stale edit form can never overwrite a lifecycle change. */
async function openPanel(next: 'form' | 'deactivate' | 'delete', member: StaffRow | null) {
  error.value = ''
  upcoming.value = null
  target.value = member
  panel.value = next
  await nextTick()
  panelEl.value?.scrollIntoView({ block: 'nearest' })
  panelEl.value?.focus({ preventScroll: true })
}

function closePanel() {
  panel.value = null
  target.value = null
  upcoming.value = null
}

function startCreate() {
  form.id = ''
  form.name = ''
  form.specialty = ''
  form.active = true
  form.serviceIds = services.value.filter(item => !item.name.includes('Design')).map(item => item.id)
  openPanel('form', null)
}

function edit(member: StaffRow) {
  form.id = member.id
  form.name = member.name
  form.specialty = member.specialty ?? ''
  form.active = member.active
  form.serviceIds = [...member.serviceIds]
  openPanel('form', member)
}

async function save() {
  error.value = ''
  pending.value = true
  try {
    const body = {
      name: form.name,
      specialty: form.specialty || null,
      active: form.active,
      serviceIds: form.serviceIds,
    }
    if (form.id)
      await $fetch(`/api/staff/team/${form.id}`, { method: 'PATCH', body })
    else
      await $fetch('/api/staff/team', { method: 'POST', body })
    closePanel()
    await refreshTeam()
  }
  catch (err: unknown) {
    error.value = (err as ApiFailure).statusMessage || 'Could not save barber.'
  }
  finally {
    pending.value = false
  }
}

async function setActive(member: StaffRow, active: boolean, keepUpcomingVisits = false) {
  error.value = ''
  pending.value = true
  try {
    await $fetch(`/api/staff/team/${member.id}`, {
      method: 'PATCH',
      body: {
        name: member.name,
        specialty: member.specialty,
        active,
        serviceIds: member.serviceIds,
        keepUpcomingVisits,
      },
    })
    closePanel()
    await refreshTeam()
  }
  catch (err: unknown) {
    const failure = err as ApiFailure
    const detail = failure.data?.data
    if (detail?.code === 'STAFF_HAS_UPCOMING_VISITS') {
      upcoming.value = { total: detail.total ?? 0, visits: detail.visits ?? [] }
      await nextTick()
      panelEl.value?.scrollIntoView({ block: 'nearest' })
    }
    else {
      error.value = failure.statusMessage || 'Could not update barber.'
    }
  }
  finally {
    pending.value = false
  }
}

async function remove(member: StaffRow) {
  error.value = ''
  pending.value = true
  try {
    await $fetch(`/api/staff/team/${member.id}`, { method: 'DELETE' })
    closePanel()
    await refreshTeam()
  }
  catch (err: unknown) {
    error.value = (err as ApiFailure).statusMessage || 'Could not delete barber.'
    await refreshTeam()
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <div>
    <AppPageHeader
      eyebrow="Team"
      title="Barbers"
      description="Active barbers with at least one service can be booked online. Inactive barbers keep their past visits and take no new bookings."
    >
      <Button
        v-if="isOwner"
        label="Add barber"
        icon="pi pi-plus"
        @click="startCreate"
      />
    </AppPageHeader>
    <p
      v-if="me && !isOwner"
      class="notice mb-4"
      data-testid="team-readonly"
    >
      Only an Admin can add or change barbers.
    </p>
    <Message
      v-if="error && !panel"
      severity="error"
      class="mb-4"
      :closable="false"
    >
      {{ error }}
    </Message>
    <div class="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
      <Card class="min-w-0">
        <template #content>
          <p
            v-if="isOwner && staff.some(member => !member.canDelete)"
            id="barber-keep-history"
            class="notice mb-4"
            data-testid="barber-keep-history"
          >
            Barbers with historical records cannot be permanently deleted. You can deactivate them instead. Their appointment history will remain available.
          </p>
          <DataTable
            :value="staff"
            data-key="id"
            striped-rows
            data-testid="team-table"
          >
            <Column header="Barber">
              <template #body="{ data: member }">
                <strong :class="{ 'text-muted': !member.active }">{{ member.name }}</strong>
                <div
                  v-if="member.specialty"
                  class="text-xs uppercase tracking-wide text-muted"
                >
                  {{ member.specialty }}
                </div>
                <div class="text-xs text-muted sm:hidden">
                  {{ member.serviceIds.length }} {{ member.serviceIds.length === 1 ? 'service' : 'services' }}
                </div>
                <div class="mt-1 sm:hidden">
                  <Tag
                    :value="member.active ? 'Active' : 'Inactive'"
                    :severity="member.active ? 'success' : 'secondary'"
                  />
                </div>
              </template>
            </Column>
            <Column
              header="Services"
              header-class="hidden sm:table-cell"
              body-class="hidden sm:table-cell"
            >
              <template #body="{ data: member }">
                {{ serviceNames(member.serviceIds) }}
              </template>
            </Column>
            <Column
              header="Status"
              header-class="hidden sm:table-cell"
              body-class="hidden sm:table-cell"
            >
              <template #body="{ data: member }">
                <Tag
                  :value="member.active ? 'Active' : 'Inactive'"
                  :severity="member.active ? 'success' : 'secondary'"
                />
              </template>
            </Column>
            <Column v-if="isOwner">
              <template #body="{ data: member }">
                <div class="flex flex-wrap justify-end gap-1">
                  <Button
                    label="Edit"
                    severity="secondary"
                    text
                    size="small"
                    class="min-h-11"
                    :aria-label="`Edit ${member.name}`"
                    @click="edit(member)"
                  />
                  <Button
                    v-if="member.active"
                    label="Deactivate"
                    severity="secondary"
                    text
                    size="small"
                    class="min-h-11"
                    :aria-label="`Deactivate ${member.name}`"
                    :aria-describedby="member.canDelete ? undefined : 'barber-keep-history'"
                    @click="openPanel('deactivate', member)"
                  />
                  <Button
                    v-else
                    label="Reactivate"
                    severity="secondary"
                    text
                    size="small"
                    class="min-h-11"
                    :disabled="pending"
                    :aria-label="`Reactivate ${member.name}`"
                    :aria-describedby="member.canDelete ? undefined : 'barber-keep-history'"
                    @click="setActive(member, true)"
                  />
                  <Button
                    v-if="member.canDelete"
                    label="Delete"
                    severity="danger"
                    text
                    size="small"
                    class="min-h-11"
                    :aria-label="`Delete ${member.name}`"
                    @click="openPanel('delete', member)"
                  />
                </div>
              </template>
            </Column>
          </DataTable>
        </template>
      </Card>
      <section
        v-if="panel"
        ref="panelEl"
        tabindex="-1"
        class="min-w-0 outline-none xl:sticky xl:top-8 xl:self-start"
        data-testid="team-panel"
      >
        <Card v-if="panel === 'form'">
          <template #title>
            {{ form.id ? 'Edit barber' : 'New barber' }}
          </template>
          <template #content>
            <form
              class="flex flex-col gap-4"
              @submit.prevent="save"
            >
              <Message
                v-if="error"
                severity="error"
                :closable="false"
              >
                {{ error }}
              </Message>
              <label class="flex flex-col gap-1 text-sm text-muted">
                Name
                <InputText
                  v-model="form.name"
                  required
                  fluid
                />
              </label>
              <label class="flex flex-col gap-1 text-sm text-muted">
                Specialty
                <InputText
                  v-model="form.specialty"
                  fluid
                />
              </label>
              <p class="text-xs uppercase tracking-wide text-muted">
                Services this barber can perform
              </p>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label
                  v-for="item in services"
                  :key="item.id"
                  class="flex items-center gap-2 text-sm"
                >
                  <Checkbox
                    v-model="form.serviceIds"
                    :value="item.id"
                  />
                  {{ item.name }}
                </label>
              </div>
              <label
                v-if="!form.id"
                class="flex items-center gap-2 text-sm"
              >
                <Checkbox
                  v-model="form.active"
                  binary
                />
                Active, so guests can book this barber right away
              </label>
              <div class="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  label="Save barber"
                  :disabled="pending"
                  :loading="pending"
                />
                <Button
                  type="button"
                  label="Close"
                  severity="secondary"
                  text
                  :disabled="pending"
                  @click="closePanel"
                />
              </div>
            </form>
          </template>
        </Card>
        <Card
          v-else-if="panel === 'deactivate' && target"
          data-testid="team-deactivate"
        >
          <template #title>
            Deactivate {{ target.name }}?
          </template>
          <template #content>
            <div class="flex flex-col gap-4 text-sm">
              <Message
                v-if="error"
                severity="error"
                :closable="false"
              >
                {{ error }}
              </Message>
              <p>
                {{ target.name }} will no longer be offered in online booking or Any Barber. Past visits stay on the calendar under {{ target.name }}, and you can reactivate at any time.
              </p>
              <div
                v-if="upcoming"
                class="notice-accent"
                role="alert"
                data-testid="team-upcoming"
              >
                <p class="font-semibold">
                  {{ upcoming.total }} confirmed upcoming {{ upcoming.total === 1 ? 'visit is' : 'visits are' }} booked with {{ target.name }}.
                </p>
                <ul class="mt-2 flex flex-col gap-1">
                  <li
                    v-for="visit in upcoming.visits"
                    :key="visit.id"
                  >
                    {{ shortDateLabel(visit.localDate) }} · {{ visit.startLocal }}–{{ visit.endLocal }} · {{ visit.guestName }}
                  </li>
                  <li v-if="upcoming.total > upcoming.visits.length">
                    and {{ upcoming.total - upcoming.visits.length }} more
                  </li>
                </ul>
                <p class="mt-2">
                  Nothing is cancelled or moved. If you continue, {{ upcoming.total === 1 ? 'this visit stays' : 'these visits stay' }} with {{ target.name }}. To cancel a visit, open it on the calendar.
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <Button
                  :label="!upcoming ? 'Deactivate' : upcoming.total === 1 ? 'Deactivate and keep this visit' : 'Deactivate and keep these visits'"
                  :disabled="pending"
                  :loading="pending"
                  data-testid="team-deactivate-confirm"
                  @click="setActive(target, false, Boolean(upcoming))"
                />
                <Button
                  label="Keep active"
                  severity="secondary"
                  text
                  :disabled="pending"
                  @click="closePanel"
                />
              </div>
            </div>
          </template>
        </Card>
        <Card
          v-else-if="panel === 'delete' && target"
          data-testid="team-delete"
        >
          <template #title>
            Delete {{ target.name }}?
          </template>
          <template #content>
            <div class="flex flex-col gap-4 text-sm">
              <Message
                v-if="error"
                severity="error"
                :closable="false"
              >
                {{ error }}
              </Message>
              <p>
                {{ target.name }} has no visits or calendar entries, so the record can be removed completely, along with the service assignments. This cannot be undone.
              </p>
              <div class="flex flex-wrap gap-2">
                <Button
                  label="Delete barber"
                  severity="danger"
                  :disabled="pending"
                  :loading="pending"
                  data-testid="team-delete-confirm"
                  @click="remove(target)"
                />
                <Button
                  label="Keep barber"
                  severity="secondary"
                  text
                  :disabled="pending"
                  @click="closePanel"
                />
              </div>
            </div>
          </template>
        </Card>
      </section>
    </div>
  </div>
</template>
