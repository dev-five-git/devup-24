/** 확인 기록 보관 기간: 7~730 days (명세 11:23952, API garde range). */
export const RETENTION_MIN = 7
export const RETENTION_MAX = 730
/** The API's default (services/settings.rs Retention). */
export const RETENTION_DEFAULT = 90

/** The field's error, or null when `value` is a whole number of days in range. */
export function retentionError(value: string): string | null {
  const days = Number(value.trim())
  if (
    /^\d+$/.test(value.trim()) &&
    days >= RETENTION_MIN &&
    days <= RETENTION_MAX
  )
    return null
  return `${RETENTION_MIN}~${RETENTION_MAX} 사이의 숫자로 넣어 주세요`
}
