import { zonedParts } from '@/lib/timezone'

/** The daily check for a new version, as the API tells it. */
export interface UpdateStatus {
  enabled: boolean
  /** latest is newer than this build. */
  available: boolean
  latest: { version: string } | null
  checkedAt: string | null
  /** Why the last check failed. */
  error: string | null
}

/**
 * The line under 새 버전 확인 (명세 31:38945). The check runs once a day, so after one that failed
 * yesterday the next is still today.
 */
export function updateLine(
  update: UpdateStatus,
  timezone: string,
  now: Date,
): string {
  if (!update.enabled)
    return '꺼져 있습니다. 새 버전이 나와도 알려 드리지 않습니다.'
  if (!update.checkedAt) return '아직 확인하지 않았습니다 · 곧 확인합니다'
  const at = zonedParts(timezone, new Date(update.checkedAt))
  const today = zonedParts(timezone, now)
  const pad = (n: number) => String(n).padStart(2, '0')
  const same =
    at.year === today.year && at.month === today.month && at.day === today.day
  const day = same ? '오늘' : `${pad(at.month)}/${pad(at.day)}`
  const when = `${day} ${pad(at.hour)}:${pad(at.minute)}`
  if (update.error)
    return `${when} 확인 실패 · ${same ? '내일' : '오늘'} 다시 확인합니다`
  return update.available && update.latest
    ? `마지막 확인 ${when} · v${update.latest.version} 있음`
    : `마지막 확인 ${when} · 최신 버전입니다`
}
