import { zonedParts } from '@/lib/timezone'

const pad = (n: number) => String(n).padStart(2, '0')

/** "14:00:12" today, "11/05 14:00:12" on another day (최근 확인 기록 시각). */
export function checkTime(iso: string, timeZone: string, now: Date): string {
  const at = zonedParts(timeZone, new Date(iso))
  const today = zonedParts(timeZone, now)
  const clock = `${pad(at.hour)}:${pad(at.minute)}:${pad(at.second)}`
  const sameDay =
    at.year === today.year && at.month === today.month && at.day === today.day
  return sameDay ? clock : `${pad(at.month)}/${pad(at.day)} ${clock}`
}

/**
 * A day's outage time: "3분 (09:12~09:15)", "12분째 (14:10~진행 중)"; null on a quiet day.
 * 04 하루 막대 풍선 and 09 날짜별 표 both read it, so one day never reads two ways.
 */
export function dayOutage(
  day: {
    incidentSeconds: number
    incidents: { startedAt: string; resolvedAt: string | null }[]
  },
  timeZone: string,
): string | null {
  const first = day.incidents[0]
  if (day.incidentSeconds <= 0 || !first) return null
  // An outage still going on reads like 장애 띠 and 최근 장애: "3시간 20분째".
  const ongoing = day.incidents.some((i) => i.resolvedAt === null)
  const lasted = ongoing
    ? outageAge(day.incidentSeconds)
    : duration(day.incidentSeconds)
  const end = first.resolvedAt ? clock(first.resolvedAt, timeZone) : '진행 중'
  return `${lasted} (${clock(first.startedAt, timeZone)}~${end})`
}

/** "11/03 09:12" (최근 장애 시작·끝). */
export function dayTime(iso: string, timeZone: string): string {
  const at = zonedParts(timeZone, new Date(iso))
  return `${pad(at.month)}/${pad(at.day)} ${pad(at.hour)}:${pad(at.minute)}`
}

/** "09:12" in the install's time zone. */
export function clock(iso: string, timeZone: string): string {
  const at = zonedParts(timeZone, new Date(iso))
  return `${pad(at.hour)}:${pad(at.minute)}`
}

/** "2026-11-20" in the install's time zone. */
export function isoDate(iso: string, timeZone: string): string {
  const at = zonedParts(timeZone, new Date(iso))
  return `${at.year}-${pad(at.month)}-${pad(at.day)}`
}

function minutesText(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${minutes}분`
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`
}

/** "3분", "1시간 20분", "1분 미만" (지속 시간 of an outage that ended). */
export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return minutes < 1 ? '1분 미만' : minutesText(minutes)
}

/**
 * Time that still includes an ongoing outage, counting the minute in progress ("3시간 21분"):
 * the same number as 장애 N분째, e.g. for 합계 (명세 11:11609).
 */
export function soFar(seconds: number): string {
  return minutesText(Math.max(1, Math.ceil(seconds / 60)))
}

/** "12분째", "2시간 39분째": the outage is in its Nth minute, so the first minute is 1분째. */
export function outageAge(seconds: number): string {
  return `${soFar(seconds)}째`
}

/** How long an ongoing outage has lasted, the one wording of 장애 띠 and 최근 장애 (명세 11:11604). */
export function ongoingFor(startedAt: string, now: Date): string {
  return outageAge((now.getTime() - new Date(startedAt).getTime()) / 1000)
}

/** "오늘 03:12", "내일 04:12", "어제 23:50", else "11/04 03:12" (배치 작업 cards, 04-3). */
export function dayClock(iso: string, timeZone: string, now: Date): string {
  const at = zonedParts(timeZone, new Date(iso))
  const time = `${pad(at.hour)}:${pad(at.minute)}`
  const day = (d: Date) => {
    const p = zonedParts(timeZone, d)
    return Date.UTC(p.year, p.month - 1, p.day)
  }
  const diff = Math.round((day(new Date(iso)) - day(now)) / 86_400_000)
  const word = { '-1': '어제', '0': '오늘', '1': '내일' }[String(diff)]
  return word ? `${word} ${time}` : `${pad(at.month)}/${pad(at.day)} ${time}`
}

/** "하루", "2일", "1시간", "10분", "30초": a batch job's interval and grace (04-3). */
export function span(seconds: number): string {
  if (seconds > 0 && seconds % 86_400 === 0) {
    const days = seconds / 86_400
    return days === 1 ? '하루' : `${days}일`
  }
  if (seconds > 0 && seconds % 3600 === 0) return `${seconds / 3600}시간`
  if (seconds > 0 && seconds % 60 === 0) return `${seconds / 60}분`
  return `${seconds}초`
}

/** "11월 3일" from "2026-11-03". */
export function monthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number)
  return `${month}월 ${day}일`
}

/** "11/3" from "2026-11-03" (axis). */
export function shortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number)
  return `${month}/${day}`
}

/** Whole days until the certificate expires; negative once expired. */
export function daysLeft(iso: string, now: Date): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000)
}

const STEPS = [
  25, 50, 100, 150, 200, 250, 500, 1000, 1500, 2000, 2500, 5000, 10_000,
]

/**
 * Top of the response-time axis: `parts` round steps (100ms, 200ms…) above the highest
 * value — four on PC, two on Mobile 360 (300ms over 150ms, 04-M).
 */
export function axisTop(values: number[], parts = 4): number {
  const max = Math.max(0, ...values)
  const step =
    STEPS.find((s) => s * parts > max) ??
    Math.ceil(max / (parts * 10_000)) * 10_000
  return step * parts
}
