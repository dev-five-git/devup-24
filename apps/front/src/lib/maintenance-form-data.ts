import { serverApi } from '@/lib/api'
import { zoneOf } from '@/lib/customer'

import { KIND_LABEL } from './labels'
import {
  blankDraft,
  draftBody,
  draftOf,
  type FormPage,
  type FormTarget,
} from './maintenance-form'
import { subtitle } from './rowText'
import { timezoneOptions } from './timezone-options'

/** What 점검 일정 추가 · 수정 needs of its customer (FR-003): monitors, status pages, time zone. */
async function loadForm(customerId: number, now: Date) {
  const api = await serverApi()
  const query = { customerId }
  const [me, customers, monitors, list, settings] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/customers'),
    api.get('/api/monitors', { query }),
    api.get('/api/status-pages', { query }),
    api.get('/api/settings'),
  ])
  const timezone = zoneOf(
    customers.data ?? [],
    customerId,
    settings.data?.timezone ?? 'Asia/Seoul',
  )
  const names = new Map((monitors.data ?? []).map((m) => [m.id, m.name]))
  // The services of each page are in its own answer only.
  const details = await Promise.all(
    (list.data ?? []).map((p) =>
      api.get('/api/status-pages/{id}', { params: { id: p.id } }),
    ),
  )
  const pages: FormPage[] = details.flatMap(({ data: p }) =>
    p
      ? [
          {
            id: p.id,
            isPublished: p.isPublished,
            services: p.monitors.map((s) => ({
              monitorId: s.monitorId,
              name: s.displayName ?? names.get(s.monitorId) ?? '',
            })),
            timezone: p.timezone ?? timezone,
            title: p.title,
          },
        ]
      : [],
  )
  const targets: FormTarget[] = (monitors.data ?? []).map((m) => ({
    address:
      m.kind === 'heartbeat'
        ? KIND_LABEL.heartbeat
        : subtitle(m, timezone, now),
    id: m.id,
    name: m.name,
    tags: m.tags,
  }))
  return {
    now,
    pages,
    targets,
    timezone,
    timezones: timezoneOptions(now),
    username: me.data?.username ?? '',
  }
}

/** /maintenances/new for a customer. */
export async function loadNewMaintenance(customerId: number) {
  const now = new Date()
  const form = await loadForm(customerId, now)
  return { ...form, initial: blankDraft(form.timezone, now) }
}

/** /maintenances/:id; null once it is over or cancelled. */
export async function loadMaintenance(id: number) {
  const api = await serverApi()
  const { data: saved } = await api.get('/api/maintenances/{id}', {
    params: { id },
  })
  if (!saved) return null
  const now = new Date()
  const initial = draftOf(saved, now)
  const [form, plan] = await Promise.all([
    loadForm(saved.customerId, now),
    // Asked along: 앞으로 5번 is there from the first.
    api.post('/api/maintenances/plan', {
      body: {
        id,
        schedule: draftBody(initial, saved.customerId, saved.pageIds),
      },
    }),
  ])
  return { ...form, initial, plan: plan.data ?? null, saved }
}
