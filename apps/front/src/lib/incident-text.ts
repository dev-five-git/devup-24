import { zonedParts } from '@/lib/timezone'

import { checkTime, clock, dayTime, duration, ongoingFor, span } from './format'

/** What closed an outage that did not recover: its monitor was paused, or a 점검 began. */
export type Closer = 'pause' | 'maintenance'

/** The flags of an outage as the API has them. */
export interface Closing {
  closedByPause: boolean
  closedByMaintenance: boolean
}

export function closerOf(i: Closing): Closer | null {
  if (i.closedByPause) return 'pause'
  return i.closedByMaintenance ? 'maintenance' : null
}

/** How the screens say it (FR-018 06-5, FR-037 06-6). */
export const CLOSED: Record<
  Closer,
  {
    /** In place of 끝남, or after the time it ended. */
    label: string
    icon: 'pause' | 'wrench'
    /** '14:15' + this, under the heading of 장애 상세. */
    at: string
    /** Its row in 확인 기록. */
    mark: string
    note: string
  }
> = {
  maintenance: {
    at: '에 점검을 시작하면서 닫힘',
    icon: 'wrench',
    label: '점검 시작으로 종료',
    mark: '점검 시작',
    note: '점검을 시작해서 장애를 닫았습니다',
  },
  pause: {
    at: '에 일시 정지하면서 닫힘',
    icon: 'pause',
    label: '감시 중지로 종료',
    mark: '일시 정지',
    note: '감시를 일시 정지해서 장애를 닫았습니다',
  },
}

/** "11/06 14:15", and what closed it when it did not recover: "11/06 14:15 · 점검 시작으로 종료". */
export function endText(
  resolvedAt: string,
  closing: Closing,
  timeZone: string,
): string {
  const closer = closerOf(closing)
  const end = dayTime(resolvedAt, timeZone)
  return closer ? `${end} · ${CLOSED[closer].label}` : end
}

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
  /** DNS: '203.0.113.7 → 203.0.113.10' when the answer is not the one before. */
  valueChange?: string | null
}

/** 내용 of a check: the values of a DNS answer that changed, after the reason of a failure. */
export function checkedText({
  ok,
  text,
  valueChange,
}: Pick<CheckLine, 'ok' | 'text' | 'valueChange'>): string {
  if (!valueChange) return text
  return ok ? valueChange : `${text} · ${valueChange}`
}

/**
 * 확인 기록 내용 (11:14187): "시간 초과 30초 (확인 중 1/3)", "… → 장애 시작", "회복 확인 1/2",
 * "회복 확인 2/2 → 회복". What a failure did to the outage comes apart, as `after`: only the reason
 * before it may be cut (명세 31:57640). With a DNS value that changed nothing is, and it is all text.
 */
export function checkText(c: CheckLine): { text: string; after?: string } {
  const after = {
    confirming: `(확인 중 ${c.step}/${c.of})`,
    recovered: undefined,
    recovering: undefined,
    started: '→ 장애 시작',
  }[c.phase ?? 'recovered']
  if (after)
    // The values come last: an arrow after them would read as a third (검수 12/23 01:25).
    return c.valueChange
      ? { text: `${c.text} ${after} · ${c.valueChange}` }
      : { after, text: c.text }
  if (!c.phase) return { text: checkedText(c) }
  const done = c.phase === 'recovered' ? ' → 회복' : ''
  const change = c.valueChange ? ` · ${c.valueChange}` : ''
  return { text: `회복 확인 ${c.step}/${c.of}${done}${change}` }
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
