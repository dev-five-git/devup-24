import { serverApi } from '@/lib/api'
import { requestOrigin } from '@/lib/origin'

export type PageState = 'operational' | 'degraded' | 'outage' | 'maintenance'

/** 지금 상태 (SCR-08 11:17361): the public page's top line in one word. */
export const PAGE_STATE: Record<
  PageState,
  { label: string; tone: 'up' | 'down' | 'maintenance' }
> = {
  degraded: { label: '일부 장애', tone: 'down' },
  maintenance: { label: '점검 중', tone: 'maintenance' },
  operational: { label: '정상', tone: 'up' },
  outage: { label: '장애', tone: 'down' },
}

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
export async function loadStatusPages() {
  const api = await serverApi()
  const [me, customers, pages, origin] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/customers'),
    api.get('/api/status-pages', { query: {} }),
    requestOrigin(),
  ])
  return {
    customerId: customers.data?.[0]?.id ?? 1,
    origin,
    /** null: the list could not be loaded. */
    pages: pages.data ?? null,
    username: me.data?.username ?? '',
  }
}
