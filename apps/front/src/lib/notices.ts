import { serverApi } from '@/lib/api'
import { zoneOf } from '@/lib/customer'
import { requestOrigin } from '@/lib/origin'
import type { NoticeState, PublicNotice } from '@/lib/public-status'

/** 단계 in the order a notice goes through them (08-4 11:20143). */
export const NOTICE_STEPS: NoticeState[] = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
]

/** 내용 of a notice or a 기록, up to 2,000 characters (08-4 "78 / 2,000자"). */
export const NOTICE_MAX = 2000

export interface AdminNotice {
  id: number
  title: string
  state: NoticeState
  createdAt: string
  resolvedAt: string | null
  incidentId: number | null
  /** 영향받는 서비스: monitor ids. */
  affected: number[]
  /** Newest first. */
  updates: { id: number; state: NoticeState; body: string; createdAt: string }[]
}

/** A service of the page, for 영향받는 서비스 (the name the page shows). */
export interface PageService {
  monitorId: number
  name: string
}

/** The page's services under their shown names, in the page's order. */
async function pageServices(id: number) {
  const api = await serverApi()
  const [page, monitors] = await Promise.all([
    api.get('/api/status-pages/{id}', { params: { id } }),
    api.get('/api/monitors', { query: {} }),
  ])
  if (!page.data) return null
  const names = new Map((monitors.data ?? []).map((m) => [m.id, m.name]))
  const services: PageService[] = page.data.monitors.map((m) => ({
    monitorId: m.monitorId,
    name: m.displayName ?? names.get(m.monitorId) ?? '',
  }))
  return { page: page.data, services }
}

/** What the 08-2 장애 공지 tab and the notice screens share: who, which page, the notices. */
export async function loadNotices(id: number) {
  const api = await serverApi()
  const [me, base, notices, settings, customers, origin] = await Promise.all([
    api.get('/api/auth/me'),
    pageServices(id),
    api.get('/api/status-pages/{id}/notices', { params: { id } }),
    api.get('/api/settings'),
    api.get('/api/customers'),
    requestOrigin(),
  ])
  if (!base) return null
  return {
    notices: (notices.data ?? null) as AdminNotice[] | null,
    origin,
    page: base.page,
    services: base.services,
    // The page's own, its customer's, then the install's (FR-044), as the public page shows it.
    timezone:
      base.page.timezone ??
      zoneOf(
        customers.data ?? [],
        base.page.customerId,
        settings.data?.timezone ?? 'Asia/Seoul',
      ),
    username: me.data?.username ?? '',
  }
}

/**
 * 08-4 새 장애 공지 opened for an outage (06-2, 04-2 [공지 올리기]): its service is ticked and
 * the title starts as that service's name on the page (감시 대상 이름으로 미리 채웠습니다).
 */
export async function incidentStart(
  incidentId: number | null,
  services: PageService[],
): Promise<{ title: string; affected: number[] } | null> {
  if (!incidentId) return null
  const api = await serverApi()
  const found = await api.get('/api/incidents/{id}', {
    params: { id: incidentId },
  })
  if (!found.data) return null
  const shown = services.find(
    (s) => s.monitorId === found.data.incident.monitorId,
  )
  return {
    affected: shown ? [shown.monitorId] : [],
    title: `${shown?.name ?? found.data.incident.monitorName} 응답 오류`,
  }
}

/** The notice as the public page shows it, for the 미리보기 beside the form. */
export function previewNotice(
  notice: Pick<AdminNotice, 'title' | 'affected' | 'updates'>,
  services: PageService[],
): PublicNotice {
  const names = new Map(services.map((s) => [s.monitorId, s.name]))
  return {
    affected: notice.affected.flatMap((id) => names.get(id) ?? []),
    createdAt: notice.updates.at(-1)?.createdAt ?? new Date(0).toISOString(),
    id: 0,
    resolvedAt: null,
    state: notice.updates[0]?.state ?? 'investigating',
    title: notice.title,
    updates: notice.updates,
  }
}
