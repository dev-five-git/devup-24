import type { PublicMaintenance } from '@/lib/public-status'

import { monthDay } from './format'
import { firstOf, type Repeat } from './maintenance-text'
import { particle } from './particle'
import { wallClock, wallInstant } from './timezone'

/** What the form of a 점검 holds (SCR-10-2). Both kinds of time stay when 반복 is changed. */
export interface Draft {
  title: string
  description: string
  /** 요일마다, not 한 번. */
  weekly: boolean
  /** "2026-12-27T03:00" on the clocks of timezone. */
  starts: string
  ends: string
  /** The end was set by hand: until then it follows the start. */
  endsSet: boolean
  /** 1 (월) to 7 (일). */
  days: number[]
  at: string
  lengthMinutes: number
  /** 반복 끝: '' for 정하지 않음. */
  until: string
  untilOn: boolean
  /** 이번만 건너뛰기. */
  skipped: string[]
  timezone: string
  /** 태그로 고르기. */
  byTag: boolean
  monitorIds: number[]
  tagNames: string[]
  /** null until changed by hand: the pages that show a target are picked by themselves. */
  pageIds: number[] | null
  noticeDays: number
}

export interface FormTarget {
  id: number
  name: string
  address: string
  tags: string[]
}

export interface FormPage {
  id: number
  title: string
  /** One that is not can be picked all the same: it tells of the 점검 once it is. */
  isPublished: boolean
  /** Of the page, or of its customer. */
  timezone: string
  /** In the page's order, by their names on it. */
  services: { monitorId: number; name: string }[]
}

/** A saved one, as the API has it. */
export interface Saved {
  id: number
  customerId: number
  title: string
  description?: string | null
  timezone: string
  starts?: string | null
  ends?: string | null
  repeat?: Repeat | null
  byTag: boolean
  monitorIds: number[]
  tagNames: string[]
  pageIds: number[]
  noticeDays: number
  runningUntil?: string | null
}

export type DraftErrors = Partial<
  Record<
    'title' | 'starts' | 'ends' | 'days' | 'at' | 'until' | 'targets',
    string
  >
>

const HOUR = 60

/** 진행 시간, in minutes. */
export const LENGTHS = [10, 30, 60, 90, 120, 180, 240, 360, 480, 720, 1440]

/** "30분", "1시간 30분", "24시간". */
export function lengthLabel(minutes: number): string {
  const hours = Math.floor(minutes / HOUR)
  const rest = minutes % HOUR
  return [hours && `${hours}시간`, rest && `${rest}분`]
    .filter(Boolean)
    .join(' ')
}

/** A reading of a clock this many minutes on. */
export function laterOn(wall: string, minutes: number): string {
  const at = new Date(`${wall}Z`).getTime() + minutes * 60_000
  return new Date(at).toISOString().slice(0, 16)
}

/** A new one: an hour from the next full one on, so that the preview has a time to show. */
export function blankDraft(timezone: string, now: Date): Draft {
  const starts = laterOn(`${wallClock(timezone, now).slice(0, 13)}:00`, HOUR)
  return {
    at: '03:00',
    byTag: false,
    days: [],
    description: '',
    ends: laterOn(starts, HOUR),
    endsSet: false,
    lengthMinutes: HOUR,
    monitorIds: [],
    noticeDays: 7,
    pageIds: null,
    skipped: [],
    starts,
    tagNames: [],
    timezone,
    title: '',
    until: '',
    untilOn: false,
    weekly: false,
  }
}

/** A saved one to change (SCR-10-8). */
export function draftOf(saved: Saved, now: Date): Draft {
  const blank = blankDraft(saved.timezone, now)
  const { repeat } = saved
  return {
    ...blank,
    at: repeat?.at ?? blank.at,
    byTag: saved.byTag,
    days: repeat?.days ?? blank.days,
    description: saved.description ?? '',
    ends: saved.ends ?? blank.ends,
    endsSet: !repeat,
    lengthMinutes: repeat?.lengthMinutes ?? blank.lengthMinutes,
    monitorIds: saved.monitorIds,
    noticeDays: saved.noticeDays,
    pageIds: saved.pageIds,
    skipped: repeat?.skipped ?? blank.skipped,
    starts: saved.starts ?? blank.starts,
    tagNames: saved.tagNames,
    title: saved.title,
    until: repeat?.until ?? '',
    untilOn: Boolean(repeat?.until),
    weekly: Boolean(repeat),
  }
}

/** The monitors it is for now: 태그로 고르기 takes those with any of the tags. */
export function targetsOf(draft: Draft, targets: FormTarget[]): FormTarget[] {
  return targets.filter((t) =>
    draft.byTag
      ? t.tags.some((tag) => draft.tagNames.includes(tag))
      : draft.monitorIds.includes(t.id),
  )
}

/** Whether a page shows one of the targets ('· 대상이 들어 있음'). */
export function showsAny(page: FormPage, targets: FormTarget[]): boolean {
  return page.services.some((s) => targets.some((t) => t.id === s.monitorId))
}

/** The pages picked: by hand, or those that show a target. */
export function pagesOf(
  draft: Draft,
  pages: FormPage[],
  targets: FormTarget[],
): number[] {
  return (
    draft.pageIds ?? pages.filter((p) => showsAny(p, targets)).map((p) => p.id)
  )
}

/** What the API is sent. */
export function draftBody(draft: Draft, customerId: number, pageIds: number[]) {
  return {
    byTag: draft.byTag,
    customerId,
    description: draft.description.trim() || null,
    ends: draft.weekly ? null : draft.ends,
    monitorIds: draft.byTag ? [] : draft.monitorIds,
    noticeDays: draft.noticeDays,
    pageIds,
    repeat: draft.weekly
      ? {
          at: draft.at,
          days: draft.days,
          lengthMinutes: draft.lengthMinutes,
          skipped: draft.skipped,
          until: draft.untilOn && draft.until ? draft.until : null,
        }
      : undefined,
    starts: draft.weekly ? null : draft.starts,
    tagNames: draft.byTag ? draft.tagNames : [],
    timezone: draft.timezone,
    title: draft.title.trim(),
  }
}

export type DraftBody = ReturnType<typeof draftBody>

/** What is wrong with it, all at once (SCR-10-2-2, 10-2-6). `going`: it began already (10-8). */
export function draftErrors(
  draft: Draft,
  now: Date,
  going: boolean,
): DraftErrors {
  const errors: DraftErrors = {}
  const clock = wallClock(draft.timezone, now)
  if (!draft.title.trim()) errors.title = '제목을 넣어 주세요'
  if (draft.weekly) {
    if (!draft.days.length) errors.days = '요일을 하나 이상 골라 주세요'
    if (!draft.at) errors.at = '시작 시각을 넣어 주세요'
    if (draft.untilOn && !draft.until) errors.until = '날짜를 넣어 주세요'
    else if (draft.untilOn && draft.until < clock.slice(0, 10))
      errors.until = '오늘이거나 그 뒤여야 합니다.'
  } else {
    if (!draft.starts) errors.starts = '시작을 넣어 주세요'
    if (!draft.ends) errors.ends = '끝을 넣어 주세요'
    else if (going && draft.ends <= clock)
      errors.ends = '끝은 지금보다 뒤여야 합니다.'
    else if (draft.ends <= draft.starts)
      errors.ends = '끝은 시작보다 뒤여야 합니다.'
    else if (draft.ends <= clock) errors.ends = '이미 지난 시간입니다.'
  }
  if (draft.byTag && !draft.tagNames.length)
    errors.targets = '태그를 하나 이상 골라 주세요'
  if (!draft.byTag && !draft.monitorIds.length)
    errors.targets = '감시 대상을 하나 이상 골라 주세요'
  return errors
}

/** 앞으로 5번 (SCR-10-3), and the first 점검 it meets for some of the same monitors. */
export interface Plan {
  turns: { day: string; startsAt: string; endsAt: string; skipped: boolean }[]
  overlap?: { day: string; title: string; targets: string[] } | null
}

/** The two lines of 겹침 안내 (SCR-10-3 31:41545). */
export function overlapText({
  day,
  title,
  targets,
}: NonNullable<Plan['overlap']>): [string, string] {
  const both = firstOf(targets, '개') ?? '같은 대상'
  return [
    `${monthDay(day)}에 ‘${title}’${particle(title, '과', '와')} 겹칩니다`,
    `${both}${particle(both, '이', '가')} 두 점검에 모두 들어 있습니다. 그래도 저장하면 둘 다 끝날 때까지 점검 중입니다.`,
  ]
}

/**
 * 상태 페이지에 보일 모습: as the first picked page will show it. null while it has no time to
 * show, or no page.
 */
export function previewOf(
  draft: Draft,
  plan: Plan | null,
  page: FormPage | undefined,
  targets: FormTarget[],
  going: boolean,
): PublicMaintenance | null {
  if (!page) return null
  const next = plan?.turns.find((t) => !draft.skipped.includes(t.day))
  const time = draft.weekly
    ? next
    : draft.starts &&
      draft.ends > draft.starts && {
        endsAt: wallInstant(draft.ends, draft.timezone).toISOString(),
        startsAt: wallInstant(draft.starts, draft.timezone).toISOString(),
      }
  if (!time) return null
  return {
    description: draft.description.trim() || null,
    endsAt: time.endsAt,
    // 요일마다 going on is changed from its next turn.
    goingOn: going && !draft.weekly,
    startsAt: time.startsAt,
    targets: page.services
      .filter((s) => targets.some((t) => t.id === s.monitorId))
      .map((s) => s.name),
    title: draft.title.trim() || '제목',
  }
}
