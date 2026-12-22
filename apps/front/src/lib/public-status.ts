import { API_ORIGIN } from '@/lib/api-origin'
import { PAGE_STATE, type PageState } from '@/lib/page-state'
import { offsetMinutes } from '@/lib/timezone'

import { clock, duration, isoDate, monthDay } from './format'
import { uptimeLabel } from './labels'
import { longDay, outcome, zoneText } from './maintenance-text'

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

/** 예정된 점검 or 점검 중 (SCR-09-3 31:47137). */
export interface PublicMaintenance {
  title: string
  description?: string | null
  startsAt: string
  endsAt: string
  /** 점검 중, not 예정. */
  goingOn: boolean
  /** Services of this page only. */
  targets: string[]
}

/** 지난 점검 (SCR-09-8 66:59464), of the last 30 days. */
export interface PastMaintenance {
  title: string
  description?: string | null
  startsAt: string
  plannedEnd: string
  /** When it really ended. */
  endedAt: string
  targets: string[]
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
  /** 점검 중 first, then 예정. */
  maintenances: PublicMaintenance[]
  /** The latest first. */
  pastMaintenances: PastMaintenance[]
}

/**
 * 지금 상태 headline (SCR-09 4:2825, 09-2 11:20677). With a service in 감시 중지 it speaks of the
 * watched ones only (09-7 56:55087, 유진 2026-12-22).
 */
export function overallText(
  overall: PageState,
  services: { state: PageState }[],
): string {
  const states = services.map((s) => s.state)
  const watched = states.includes('unwatched') ? '감시 중인 ' : ''
  const whole = states.every((s) => s === 'maintenance' || s === 'unwatched')
  return {
    degraded: '일부 서비스에 장애가 있습니다',
    maintenance: whole
      ? `${watched}모든 서비스가 점검 중입니다`
      : '일부 서비스가 점검 중입니다',
    operational: `${watched}모든 서비스가 정상입니다`,
    outage: `${watched}모든 서비스에 장애가 있습니다`,
    unwatched: '모든 서비스의 감시가 중지되었습니다',
  }[overall]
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

export { type DayTone, dayTone } from '@/lib/day-tone'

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

/** "14:00~14:32 (GMT+9) · 예정보다 일찍 끝났습니다" (09-8): the time it took, by the clock. */
export function maintenanceTime(m: PastMaintenance, timeZone: string): string {
  const [first, last] = [m.startsAt, m.endedAt].map((t) => longDay(t, timeZone))
  const end = clock(m.endedAt, timeZone)
  const span = `${clock(m.startsAt, timeZone)}~${first === last ? end : `${last} ${end}`}`
  const how = {
    끝남: '',
    '늘려서 끝남': ' · 예정보다 늦게 끝났습니다',
    '일찍 끝냄': ' · 예정보다 일찍 끝났습니다',
  }[outcome(m.endedAt, m.plannedEnd)]
  return `${span} (${zoneText(m.startsAt, timeZone)})${how}`
}

/** "끝남 · 32분": how long it really took. */
export function endedIn(m: PastMaintenance): string {
  const ms = new Date(m.endedAt).getTime() - new Date(m.startsAt).getTime()
  return `끝남 · ${duration(ms / 1000)}`
}

/**
 * The toast for a service whose state changed between two refreshes (09-4):
 * "‘Golden5 API’ 서비스가 정상으로 돌아왔습니다". Several changes read as one line. After 감시 중지
 * nothing is said to be back to normal: it may never have been down (09-7).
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
  if (s.state === 'unwatched')
    return `‘${s.name}’ 서비스의 감시가 중지되었습니다`
  if (s.state === 'operational')
    return was.get(s.name) === 'unwatched'
      ? `‘${s.name}’ 서비스의 감시를 다시 시작했습니다`
      : `‘${s.name}’ 서비스가 정상으로 돌아왔습니다`
  return `‘${s.name}’ 서비스가 ${PAGE_STATE[s.state].label} 상태로 바뀌었습니다`
}
