import { nameOf, type Scope } from './customer'
import { clock, soFar } from './format'
import { particle } from './particle'
import { gmtLabel, offsetMinutes, zonedParts } from './timezone'

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

/** 요일마다: 1 (월) to 7 (일), at a time of day, for this long. */
export interface Repeat {
  days: number[]
  at: string
  lengthMinutes: number
  until?: string | null
  skipped: string[]
}

interface Listed {
  id: number
  customerId: number
  title: string
  timezone: string
  startsAt: string
  endsAt: string
  repeat?: Repeat | null
  targets: string[]
  tags: string[]
  pages: string[]
}

/** One of 예정. */
export interface Planned extends Listed {
  runningUntil?: string | null
}

/** One of 진행 중 or 끝남. */
export interface Turn extends Listed {
  maintenanceId: number
  plannedEnd: string
  endedAt?: string | null
  nextAt?: string | null
  still?: { title: string; endsAt: string; targets: string[] } | null
}

/** A line of the three lists, in words. */
export interface MaintenanceRow {
  key: number
  title: string
  /** 전체 보기: whose it is. */
  owner?: string
  when: string
  /** Under it: '다음 12/27(일)', '예정 15:00까지'. */
  note?: string
  /** 반복 of 예정 and 진행 중, 결과 of 끝남. */
  kind: string
  targets: string
  pages: string | null
  /** [수정]. */
  edit?: string
  /** [취소] and what its window says (SCR-10-7). */
  cancel?: { id: number; title: string; when: string; body: string }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "12/27(일)" */
export function dayText(iso: string, timeZone: string): string {
  const p = zonedParts(timeZone, new Date(iso))
  const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
  return `${p.month}/${p.day}(${WEEKDAYS[(weekday + 6) % 7]})`
}

/** "오늘", else "12/27(일)". */
function dayWord(iso: string, timeZone: string, now: Date): string {
  const day = dayText(iso, timeZone)
  return day === dayText(now.toISOString(), timeZone) ? '오늘' : day
}

/** "12/27(일) 03:00~04:00", "오늘 14:00~15:00", "12/27(일) 23:00~12/28(월) 01:00". */
export function spanText(
  from: string,
  to: string,
  timeZone: string,
  now: Date,
): string {
  const [first, last] = [from, to].map((t) => dayWord(t, timeZone, now))
  const end = clock(to, timeZone)
  return `${first} ${clock(from, timeZone)}~${first === last ? end : `${last} ${end}`}`
}

/** "12월 27일(일)" */
export function longDay(iso: string, timeZone: string): string {
  const { month, day } = zonedParts(timeZone, new Date(iso))
  return `${month}월 ${day}일${dayText(iso, timeZone).replace(/^[^(]*/, '')}`
}

/** "12월 27일(일) 03:00~04:00", for a public page and 앞으로 5번. */
export function longSpan(from: string, to: string, timeZone: string): string {
  const [first, last] = [from, to].map((t) => longDay(t, timeZone))
  const end = clock(to, timeZone)
  return `${first} ${clock(from, timeZone)}~${first === last ? end : `${last} ${end}`}`
}

/** "15:30", or "12/28(월) 01:00" when that is another day. */
export function untilText(iso: string, timeZone: string, now: Date): string {
  const day = dayWord(iso, timeZone, now)
  const time = clock(iso, timeZone)
  return day === '오늘' ? time : `${day} ${time}`
}

/** "매주 일", "매주 월·화", "매주 월~금·일", "매일" (반복 column): three in a row or more are cut short. */
export function repeatDays(days: number[]): string {
  if (days.length === 7) return '매일'
  const rows: number[][] = []
  for (const day of days.toSorted((a, b) => a - b)) {
    const row = rows.at(-1)
    if (row?.at(-1) === day - 1) row.push(day)
    else rows.push([day])
  }
  const words = rows.flatMap((row) => {
    const names = row.map((d) => WEEKDAYS[d - 1])
    return row.length > 2 ? [`${names[0]}~${names.at(-1)}`] : names
  })
  return `매주 ${words.join('·')}`
}

/** "매주 일요일 03:00~04:00", "매일 23:00~다음 날 01:00". */
export function repeatText({ days, at, lengthMinutes }: Repeat): string {
  const [hour, minute] = at.split(':').map(Number)
  const end = hour * 60 + minute + lengthMinutes
  const time = `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`
  const every = repeatDays(days)
  return `${days.length === 7 ? every : `${every}요일`} ${at}~${end >= 24 * 60 ? '다음 날 ' : ''}${time}`
}

/** "사내 위키", "사내 위키 외 2개"; null for none. */
export function firstOf(names: string[], unit: '개' | '곳'): string | null {
  if (names.length === 0) return null
  return names.length === 1
    ? names[0]
    : `${names[0]} 외 ${names.length - 1}${unit}`
}

/** "사내 위키 외 2개", or by tag "태그 운영 · 7개". */
export function targetsText(targets: string[], tags: string[]): string {
  return tags.length
    ? `태그 ${tags.join(', ')} · ${targets.length}개`
    : (firstOf(targets, '개') ?? '-')
}

/** 결과 of 끝남, by the minute. */
export function outcome(
  endedAt: string,
  plannedEnd: string,
): '끝남' | '일찍 끝냄' | '늘려서 끝남' {
  const minute = (iso: string) => Math.floor(new Date(iso).getTime() / 60_000)
  const late = minute(endedAt) - minute(plannedEnd)
  return late === 0 ? '끝남' : late < 0 ? '일찍 끝냄' : '늘려서 끝남'
}

/** "GMT+9" of a time. */
export function zoneText(iso: string, timeZone: string): string {
  return gmtLabel(offsetMinutes(timeZone, new Date(iso)))
}

/** The zone all of them are in, for the head of 시간; null when each line has to say its own. */
export function commonZone(
  items: { startsAt: string; timezone: string }[],
): string | null {
  const zones = new Set(items.map((i) => zoneText(i.startsAt, i.timezone)))
  return zones.size === 1 ? [...zones][0] : null
}

/** What the lines of one list have in common. */
interface Sheet {
  now: Date
  scope: Scope
  /** commonZone. */
  zone: string | null
}

function line(item: Listed, when: string, { scope, zone }: Sheet) {
  return {
    key: item.id,
    owner: scope.current
      ? undefined
      : nameOf(scope.customers, item.customerId) || undefined,
    pages: firstOf(item.pages, '곳'),
    targets: targetsText(item.targets, item.tags),
    title: item.title,
    when: zone ? when : `${when} (${zoneText(item.startsAt, item.timezone)})`,
  }
}

/** 예정 (SCR-10): a repeating one by its days, with the next one under it. */
export function plannedRow(m: Planned, sheet: Sheet): MaintenanceRow {
  const when = m.repeat
    ? repeatText(m.repeat)
    : spanText(m.startsAt, m.endsAt, m.timezone, sheet.now)
  return {
    ...line(m, when, sheet),
    cancel: {
      ...cancelWords(m, sheet.now),
      id: m.id,
      when: `${when} (${zoneText(m.startsAt, m.timezone)})`,
    },
    edit: `/maintenances/${m.id}`,
    kind: m.repeat ? repeatDays(m.repeat.days) : '한 번',
    note: m.repeat ? `다음 ${dayText(m.startsAt, m.timezone)}` : undefined,
  }
}

/** The windows of [취소] (SCR-10-7, 10-7-2): 요일마다 goes as a whole, the turn going on stays. */
function cancelWords(m: Planned, now: Date): { title: string; body: string } {
  if (!m.repeat)
    return {
      body: '상태 페이지의 예정 표시도 바로 지웁니다. 취소한 점검은 되돌릴 수 없습니다.',
      title: '점검을 취소할까요?',
    }
  const going = m.runningUntil
    ? ` 지금 진행 중인 점검은 ${untilText(m.runningUntil, m.timezone, now)}까지 이어집니다.`
    : ''
  return {
    body: `앞으로의 점검이 모두 사라지고 되돌릴 수 없습니다. 한 번만 빼려면 [수정]에서 ‘이번만 건너뛰기’를 눌러 주세요.${going}`,
    title: '반복 점검을 모두 취소할까요?',
  }
}

/**
 * The window of [지금 끝내기] (SCR-10-7-3 ~ 10-7-5): another turn may keep some targets 점검 중,
 * and a repeating one comes again.
 */
export function endWords(t: Turn, now: Date): string {
  const next = t.nextAt
    ? ` 다음 점검은 ${dayText(t.nextAt, t.timezone)} ${clock(t.nextAt, t.timezone)}에 그대로 합니다.`
    : ''
  if (!t.still)
    return `장애 알림이 바로 다시 켜지고, 상태 페이지의 ‘점검 중’ 표시도 사라집니다.${next}`
  const { title, endsAt, targets } = t.still
  const kept = firstOf(targets, '개') ?? '대상'
  return `‘${title}’${particle(title, '이', '가')} ${untilText(endsAt, t.timezone, now)}까지 남아 있어 ${kept}${particle(kept, '은', '는')} 계속 점검 중입니다. 장애 알림은 그 점검이 끝나면 켜집니다.${next}`
}

/** 진행 중 (SCR-10-4). */
export function runningRow(t: Turn, sheet: Sheet): MaintenanceRow {
  return {
    ...line(t, spanText(t.startsAt, t.endsAt, t.timezone, sheet.now), sheet),
    edit: `/maintenances/${t.maintenanceId}`,
    kind: t.repeat ? repeatDays(t.repeat.days) : '한 번',
  }
}

/** 끝남 (SCR-10-6): when it really ended, and the end it was meant to have when that differs. */
export function endedRow(t: Turn, sheet: Sheet): MaintenanceRow {
  const end = t.endedAt ?? t.endsAt
  const kind = outcome(end, t.plannedEnd)
  return {
    ...line(t, spanText(t.startsAt, end, t.timezone, sheet.now), sheet),
    kind,
    note:
      kind === '끝남'
        ? undefined
        : `예정 ${endOf(t.plannedEnd, t.startsAt, t.timezone)}까지`,
  }
}

/** "15:00", with its day when it is not the day it began. */
function endOf(end: string, start: string, timeZone: string): string {
  const day = dayText(end, timeZone)
  const time = clock(end, timeZone)
  return day === dayText(start, timeZone) ? time : `${day} ${time}`
}

/** "38분", "1시간 20분": the minute going on counts. */
export function leftText(ms: number): string {
  return soFar(ms / 1000)
}
