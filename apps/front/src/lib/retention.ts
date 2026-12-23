import type { ConfirmOptions } from '@/components/common/ConfirmDialog'

/** 확인 기록 보관 기간: 7~730 days (명세 31:38957, API garde range). */
export const RETENTION_MIN = 7
export const RETENTION_MAX = 730
/** The API's defaults (services/settings.rs Retention). */
export const RETENTION_DEFAULT = 90
export const SUMMARY_DEFAULT = 730

/** 요약 보관 기간, a year being 365 days: with 확인 기록 of 730 days 2년 can be chosen. */
export const SUMMARY_OPTIONS = [1, 2, 3, 5].map((years) => ({
  label: `${years}년`,
  value: String(years * 365),
}))

export interface Periods {
  checkDays: number
  summaryDays: number
}

/** '90일', as the box shows it, or '90': whole days in range. null: not one. */
export function retentionDays(value: string): number | null {
  const typed = /^(\d+)\s*일?$/.exec(value.trim())
  const days = Number(typed?.[1])
  return typed && days >= RETENTION_MIN && days <= RETENTION_MAX ? days : null
}

export const RETENTION_WRONG = `${RETENTION_MIN}~${RETENTION_MAX} 사이의 숫자로 넣어 주세요`
export const SUMMARY_SHORT = '확인 기록 보관 기간보다 짧게 정할 수 없습니다'

const years = (days: number) => `${days / 365}년`

/** '2년 → 1년', in one piece where the line is cut. */
const change = (from: string, to: string) => `${from}\u00a0→\u00a0${to}`

/** Asked before a period gets shorter (13-4-4, 13-4-5, 13-4-6); null when none does. */
export function shorterQuestion(
  saved: Periods,
  next: Periods,
): ConfirmOptions | null {
  const checks = next.checkDays < saved.checkDays
  const summaries = next.summaryDays < saved.summaryDays
  if (!checks && !summaries) return null
  const asked = (title: string, goes: string, lines?: string[]) => ({
    body: `${goes} 한 시간 안에 지워지고 되돌릴 수 없습니다.\n지운 자리는 새 기록이 다시 씁니다. 데이터 용량이 바로 줄지는 않습니다.`,
    cancelLabel: '취소',
    confirmLabel: '줄이기',
    danger: true,
    lines,
    title,
  })
  const [from, to] = [years(saved.summaryDays), years(next.summaryDays)]
  if (checks && summaries)
    return asked('보관 기간을 줄일까요?', '새 기간보다 오래된 기록은', [
      `확인 기록: ${change(`${saved.checkDays}일`, `${next.checkDays}일`)}`,
      `요약, 장애 이력, 알림 발송 기록: ${change(from, to)}`,
    ])
  return checks
    ? asked(
        `확인 기록 보관 기간을 ${saved.checkDays}일에서 ${next.checkDays}일로 줄일까요?`,
        `${next.checkDays}일보다 오래된 확인 기록은`,
      )
    : asked(
        `요약 보관 기간을 ${from}에서 ${to}으로 줄일까요?`,
        `${to}보다 오래된 요약, 장애 이력, 알림 발송 기록은`,
      )
}
