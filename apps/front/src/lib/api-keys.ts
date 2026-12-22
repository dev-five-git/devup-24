import type { SecurityTone } from '@/components/pages/settings/security/SecurityBadge'

import { dayClock, isoDate } from './format'

export type KeyRole = 'edit' | 'read'

/** An API 키 as the list has it (SCR-12): the key itself is not kept anywhere. */
export interface ApiKey {
  id: number
  customerId: number
  name: string
  /** 앞 8자리: 'd24_7Fa2'. */
  startsWith: string
  role: KeyRole
  /** The last day it works, '2027-12-22'. null: 만료 없음. */
  expiresOn?: string | null
  /** 0 on that day. */
  daysLeft?: number | null
  lastUsedAt?: string | null
  state: 'on' | 'off' | 'expired'
}

/** Keys that expire within 7 days, of every customer (SCR-03-K1). */
export interface KeysWarning {
  count: number
  /** The one that expires first. */
  name: string
  customerName: string
  daysLeft: number
  customerIds: number[]
}

export const KEY_NAME_MAX = 50
/** 만료 7일 전부터 (FR-040). */
const SOON_DAYS = 7

export const ROLE: Record<KeyRole, string> = { edit: '편집', read: '읽기 전용' }

/** 상태 of the list: 사용 중, 만료 6일 전, 내일 만료, 오늘 만료, 꺼짐, 만료됨. */
export function keyState({ daysLeft, state }: ApiKey): {
  label: string
  tone: SecurityTone
} {
  if (state === 'expired') return { label: '만료됨', tone: 'down' }
  if (state === 'off') return { label: '꺼짐', tone: 'plain' }
  if (typeof daysLeft !== 'number' || daysLeft > SOON_DAYS)
    return { label: '사용 중', tone: 'up' }
  const label = ['오늘 만료', '내일 만료'][daysLeft] ?? `만료 ${daysLeft}일 전`
  return { label, tone: 'warning' }
}

export function lastUsed(
  { lastUsedAt }: ApiKey,
  timezone: string,
  now: Date,
): string {
  return lastUsedAt ? dayClock(lastUsedAt, timezone, now) : '아직 없음'
}

/** 30일 뒤 · 90일 뒤 · 1년 뒤 · 만료 없음, with the day each ends on in the customer's zone. */
export function expiries(
  timezone: string,
  now: Date,
): { value: string; label: string }[] {
  const [year, month, day] = isoDate(now.toISOString(), timezone)
    .split('-')
    .map(Number)
  const date = (at: number) => new Date(at).toISOString().slice(0, 10)
  const after = (days: number) => date(Date.UTC(year, month - 1, day + days))
  // A year from 2/29 is 2/28: the day after it would be a day more than a year.
  const last = new Date(Date.UTC(year + 1, month, 0)).getUTCDate()
  const inAYear = date(Date.UTC(year + 1, month - 1, Math.min(day, last)))
  return [
    { label: `30일 뒤 (${after(30)})`, value: after(30) },
    { label: `90일 뒤 (${after(90)})`, value: after(90) },
    { label: `1년 뒤 (${inAYear})`, value: inAYear },
    { label: '만료 없음', value: '' },
  ]
}

/** The orange band over the dashboard (SCR-03-K1, K1-2). */
export function keysLine(w: KeysWarning): { title: string; text: string } {
  const when =
    ['오늘 만료됩니다', '내일 만료됩니다'][w.daysLeft] ??
    `${w.daysLeft}일 뒤 만료됩니다`
  if (w.count === 1)
    return {
      text: `${w.customerName}의 키입니다. 만료되면 이 키를 쓰는 프로그램이 멈춥니다. 새 키로 바꾼 뒤 이 키를 꺼 주세요.`,
      title: `‘${w.name}’ API 키가 ${when}`,
    }
  const first = w.daysLeft > 1 ? `${w.daysLeft}일 뒤입니다` : when
  return {
    text: `가장 빠른 것은 ‘${w.name}’(${w.customerName})이고 ${first}. 새 키로 바꾼 뒤 예전 키를 꺼 주세요.`,
    title: `API 키 ${w.count}개가 곧 만료됩니다`,
  }
}
