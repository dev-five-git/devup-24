import { zonedParts } from '@/lib/timezone'

import { checkTime, clock, dayTime, duration, ongoingFor, span } from './format'

/** An outage closed because its monitor was paused, not because it recovered (FR-018). */
export const CLOSED_BY_PAUSE = '감시 중지로 종료'

/** "11/06 11:16 ~ 11:20", "11/05 23:50 ~ 11/06 00:10", "11/06 14:02 ~" (SCR-06-2 기간). */
export function incidentSpan(
  startedAt: string,
  resolvedAt: string | null | undefined,
  timeZone: string,
): string {
  const start = dayTime(startedAt, timeZone)
  if (!resolvedAt) return `${start} ~`
  const a = zonedParts(timeZone, new Date(startedAt))
  const b = zonedParts(timeZone, new Date(resolvedAt))
  const sameDay = a.year === b.year && a.month === b.month && a.day === b.day
  return `${start} ~ ${sameDay ? clock(resolvedAt, timeZone) : dayTime(resolvedAt, timeZone)}`
}

/** "지속 4분", or "지속 12분째" while it lasts — the same numbers as 장애 이력 and 감시 상세. */
export function incidentLength(
  i: { startedAt: string; resolvedAt?: string | null; durationSeconds: number },
  now: Date,
): string {
  return `지속 ${i.resolvedAt ? duration(i.durationSeconds) : ongoingFor(i.startedAt, now)}`
}

/** A row's time: "11:15:40" on the outage's first day, "11/07 00:02:10" after it. */
export function rowTime(
  iso: string,
  startedAt: string,
  timeZone: string,
): string {
  return checkTime(iso, timeZone, new Date(startedAt))
}

export interface CheckLine {
  ok: boolean
  text: string
  phase?: 'confirming' | 'started' | 'recovering' | 'recovered' | null
  step?: number | null
  of?: number | null
}

/**
 * 확인 기록 내용 (11:14187): "시간 초과 30초 (확인 중 1/3)", "… → 장애 시작", "회복 확인 1/2",
 * "회복 확인 2/2 → 회복".
 */
export function checkText(c: CheckLine): string {
  switch (c.phase) {
    case 'confirming':
      return `${c.text} (확인 중 ${c.step}/${c.of})`
    case 'started':
      return `${c.text} → 장애 시작`
    case 'recovering':
      return `회복 확인 ${c.step}/${c.of}`
    case 'recovered':
      return `회복 확인 ${c.step}/${c.of} → 회복`
    default:
      return c.text
  }
}

export interface DeliveryLine {
  event: string
  success: boolean
  attempt: number
  reason?: string | null
  /** The wait the sender really uses before the next try (60 → 1분 뒤). */
  retryInSeconds?: number | null
  /** The last try failed too. */
  gaveUp?: boolean
}

const TITLES: Record<string, string> = {
  certExpiring: '[인증서 만료 예정]',
  down: '[장애]',
  renotify: '[장애 계속]',
  up: '[회복]',
}

/**
 * 보낸 알림 내용 (11:14187): what was sent ("[장애] 고객 문의 폼 API", "[회복] … (지속 4분)"),
 * "다시 보내기 1번째에 성공", or why it failed and when it goes again (1분 뒤, 5분 뒤), or that
 * both tries failed (명세 11:14797).
 */
export function deliveryText(
  d: DeliveryLine,
  monitorName: string,
  length: string,
): string {
  if (!d.success) {
    const reason = d.reason ?? '보내지 못함'
    if (d.retryInSeconds)
      return `${reason} · ${span(d.retryInSeconds)} 뒤 다시 보냄`
    return d.gaveUp ? `${reason} · 다시 보내기 2번 모두 실패` : reason
  }
  if (d.attempt > 1) return `다시 보내기 ${d.attempt - 1}번째에 성공`
  const title = `${TITLES[d.event] ?? '[알림]'} ${monitorName}`
  return d.event === 'up' ? `${title} (${length})` : title
}

/** "38 / 1,000자": thousands written out, not left to the runtime's locale data. */
export function charCount(used: number, max: number): string {
  const commas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${commas(used)} / ${commas(max)}자`
}
