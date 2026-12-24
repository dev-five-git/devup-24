import { serverApi } from '@/lib/api'
import { ofCustomer, zoneOf } from '@/lib/customer'
import { loadScope, newFor } from '@/lib/customer-data'
import type { PageVisibility } from '@/lib/domain-text'
import { requestOrigin } from '@/lib/origin'
import { offsetMinutes } from '@/lib/timezone'

/** "monitor.devfive.kr/status/devfive": the public address without its scheme. */
export function publicAddress(origin: string, slug: string): string {
  return `${origin.replace(/^https?:\/\//, '')}/status/${slug}`
}

/** 주소 이름: 영문 소문자·숫자·하이픈 3~40자, not starting or ending with a hyphen (08-1). */
export function slugError(slug: string): string | null {
  if (!slug) return '주소 이름을 넣어 주세요'
  if (
    !/^[a-z0-9-]{3,40}$/.test(slug) ||
    slug.startsWith('-') ||
    slug.endsWith('-')
  )
    return '영문 소문자·숫자·하이픈 3~40자로 써 주세요'
  return null
}

/** Everything SCR-08 상태 페이지 목록 needs. */
export async function loadStatusPages(asked?: string) {
  const [api, scope] = await Promise.all([serverApi(), loadScope()])
  const [me, pages, origin] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/status-pages', { query: ofCustomer(scope.current) }),
    requestOrigin(),
  ])
  return {
    ...newFor(scope, asked),
    origin,
    /** null: the list could not be loaded. */
    pages: pages.data ?? null,
    username: me.data?.username ?? '',
  }
}

/** Where [공개 화면 열기] goes: the 자체 도메인 once connected (08-7), else the first address. */
export function openPath(page: {
  connectedDomain?: string | null
  path: string
}): string {
  return page.connectedDomain ? `https://${page.connectedDomain}` : page.path
}

/** Everything 08-6 공개 설정 needs; null when the page is not there. */
export async function loadVisibility(id: number) {
  const api = await serverApi()
  const [me, page, visibility, settings, customers] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/status-pages/{id}', { params: { id } }),
    api.get('/api/status-pages/{id}/visibility', { params: { id } }),
    api.get('/api/settings'),
    api.get('/api/customers'),
  ])
  if (!page.data || !visibility.data) return null
  const external = settings.data?.externalUrl
  return {
    /** "monitor.devfive.kr/status/devfive"; null without a 외부 접속 주소. */
    address: external ? publicAddress(external, page.data.slug) : null,
    page: page.data,
    timezone: zoneOf(
      customers.data ?? [],
      page.data.customerId,
      settings.data?.timezone ?? 'Asia/Seoul',
    ),
    username: me.data?.username ?? '',
    visibility: visibility.data as PageVisibility,
  }
}

/** Everything 08-X1 정적 내보내기 needs; null when the page is not there. */
export async function loadStaticExport(id: number) {
  const api = await serverApi()
  const [me, page, visibility] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/status-pages/{id}', { params: { id } }),
    api.get('/api/status-pages/{id}/visibility', { params: { id } }),
  ])
  if (!page.data || !visibility.data) return null
  return {
    isPrivate: visibility.data.isPrivate,
    page: page.data,
    username: me.data?.username ?? '',
  }
}

/** Everything 08-2 상태 페이지 편집 needs; null when the page is not there. */
export async function loadEditor(id: number, now = new Date()) {
  const api = await serverApi()
  const [me, page, monitors, settings, customers, origin] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/status-pages/{id}', { params: { id } }),
    api.get('/api/monitors', { query: {} }),
    api.get('/api/settings'),
    api.get('/api/customers'),
    requestOrigin(),
  ])
  if (!page.data) return null
  // Without its own zone the page shows its customer's, then the install's (FR-044).
  const installZone = zoneOf(
    customers.data ?? [],
    page.data.customerId,
    settings.data?.timezone ?? 'Asia/Seoul',
  )
  const zone = page.data.timezone ?? installZone
  const preview = await api.get('/api/status-pages/{id}/preview', {
    params: { id },
    query: { offsetMinutes: offsetMinutes(zone, now) },
  })
  return {
    installZone,
    monitors: (monitors.data ?? [])
      .filter((m) => m.customerId === page.data.customerId)
      .map((m) => ({ id: m.id, name: m.name })),
    origin,
    page: page.data,
    /** null: the preview could not be loaded; the editor still works without it. */
    preview: preview.data ?? null,
    username: me.data?.username ?? '',
  }
}
