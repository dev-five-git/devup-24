import { uptimeLabel } from '@/components/dashboard/labels'
import { duration, isoDate, monthDay } from '@/components/monitor/format'
import { API_ORIGIN } from '@/lib/api-origin'
import type { PageState } from '@/lib/status-pages'
import { offsetMinutes } from '@/lib/timezone'

export type NoticeState =
  'investigating' | 'identified' | 'monitoring' | 'resolved'

/** 단계 of a notice and its updates (08-4 11:20143): 확인 중 → 원인 파악 → 조치 중 → 해결. */
export const NOTICE_STATE: Record<NoticeState, string> = {
  identified: '원인 파악',
  investigating: '확인 중',
  monitoring: '조치 중',
  resolved: '해결',
}

export interface Outage {
  startedAt: string
  resolvedAt: string | null
}

export interface PublicDay {
  date: string
  uptime: number | null
  maintenance: boolean
  incidentSeconds: number
  incidents: Outage[]
}

export interface PublicService {
  name: string
  groupName: string | null
  state: PageState
  uptime90d: number | null
  /** Oldest first, 90 days ending today. */
  days: PublicDay[]
}

export interface PublicNotice {
  id: number
  title: string
  state: NoticeState
  createdAt: string
  resolvedAt: string | null
  affected: string[]
  /** Newest first. */
  updates: { id: number; state: NoticeState; body: string; createdAt: string }[]
}

export interface PublicPage {
  title: string
  description: string | null
  logoUrl: string | null
  logoAlt: string | null
  footer: string | null
  language: string
  timezone: string
  offsetMinutes: number
  overall: PageState
  updatedAt: string
  monitors: PublicService[]
  activeNotices: PublicNotice[]
  pastNotices: PublicNotice[]
}

/** 지금 상태 headline (SCR-09 4:2825, 09-2 11:20677). */
export const OVERALL_TEXT: Record<PageState, string> = {
  degraded: '일부 서비스에 장애가 있습니다',
  maintenance: '일부 서비스가 점검 중입니다',
  operational: '모든 서비스가 정상입니다',
  outage: '모든 서비스에 장애가 있습니다',
}

/** The page's address in the API for a visitor's browser (through the /api proxy). */
export function publicPath(slug: string, offset?: number): string {
  const query = offset === undefined ? '' : `?offsetMinutes=${offset}`
  return `/api/public/status/${encodeURIComponent(slug)}${query}`
}

/**
 * The published page, its days cut in the page's own time zone. The API cuts in GMT+9 unless
 * told; a page elsewhere is asked again with its zone's offset. null: no such published page.
 */
export async function loadPublicPage(
  slug: string,
  now = new Date(),
): Promise<PublicPage | null> {
  const get = async (offset?: number) => {
    const res = await fetch(new URL(publicPath(slug, offset), API_ORIGIN), {
      cache: 'no-store',
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`public status page: ${res.status}`)
    return (await res.json()) as PublicPage
  }
  const page = await get()
  if (!page) return null
  const offset = offsetMinutes(page.timezone, now)
  return offset === page.offsetMinutes ? page : get(offset)
}

/** Services in their 묶음, in the page's order; services without one form a nameless group. */
export function groupServices(
  services: PublicService[],
): { name: string | null; services: PublicService[] }[] {
  const groups: { name: string | null; services: PublicService[] }[] = []
  for (const s of services) {
    const last = groups.at(-1)
    if (last && last.name === s.groupName) last.services.push(s)
    else groups.push({ name: s.groupName, services: [s] })
  }
  return groups
}

export type DayTone = 'up' | 'incident' | 'down' | 'maintenance' | 'empty'

/**
 * Colour of a day bar: red while an outage is still going on, orange on a day that had one
 * (as 04 하루 막대), 점검 on a day with a maintenance window, grey without checks.
 */
export function dayTone(day: PublicDay): DayTone {
  if (day.incidents.some((i) => i.resolvedAt === null)) return 'down'
  if (day.incidentSeconds > 0) return 'incident'
  if (day.maintenance) return 'maintenance'
  return day.uptime === null ? 'empty' : 'up'
}

/**
 * What the bars say before the bars (명세 11:22858 09-4): "90일 가용률 99.98%, 장애 있던 날 2일".
 * Screen readers read it first; [날짜별 표로 보기] has the same values day by day.
 */
export function barsSummary(service: PublicService): string {
  const outageDays = service.days.filter((d) => d.incidentSeconds > 0).length
  const uptime =
    service.uptime90d === null
      ? '90일 기록 없음'
      : `90일 가용률 ${uptimeLabel(service.uptime90d)}`
  return `${uptime}, ${outageDays ? `장애 있던 날 ${outageDays}일` : '장애 없음'}`
}

/** "해결 · 9분": how long a resolved notice was open. */
export function resolvedIn(notice: PublicNotice): string {
  const end = notice.resolvedAt ?? notice.createdAt
  const seconds =
    (new Date(end).getTime() - new Date(notice.createdAt).getTime()) / 1000
  return `해결 · ${duration(seconds)}`
}

/** "11월 6일": the day a past notice was posted, in the page's time zone. */
export function noticeDay(iso: string, timeZone: string): string {
  return monthDay(isoDate(iso, timeZone))
}

/**
 * The toast for a service whose state changed between two refreshes (09-4):
 * "‘Golden5 API’ 서비스가 정상으로 돌아왔습니다". Several changes read as one line.
 */
export function changeText(
  before: PublicService[],
  after: PublicService[],
): string | null {
  const was = new Map(before.map((s) => [s.name, s.state]))
  const changed = after.filter(
    (s) => was.has(s.name) && was.get(s.name) !== s.state,
  )
  if (changed.length === 0) return null
  if (changed.length > 1)
    return `서비스 ${changed.length}개의 상태가 바뀌었습니다`
  const [s] = changed
  const now = {
    degraded: '일부 장애',
    maintenance: '점검 중',
    operational: '정상',
    outage: '장애',
  }[s.state]
  return s.state === 'operational'
    ? `‘${s.name}’ 서비스가 정상으로 돌아왔습니다`
    : `‘${s.name}’ 서비스가 ${now} 상태로 바뀌었습니다`
}
