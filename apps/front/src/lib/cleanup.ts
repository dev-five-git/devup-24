import { clock, dayClock } from './format'

/** 오래된 기록 정리 (FR-045), as the API tells of it. */
export type CleanupReason =
  'noPermission' | 'diskFull' | 'serverDiskFull' | 'noConnection' | 'other'

export interface Cleanup {
  /** 데이터 용량; null when it cannot be told. */
  bytes?: number | null
  /** The last time it was done; null: never yet. */
  cleanedAt?: string | null
  checksDeleted: number
  /** The last turn failed. */
  failure?: {
    at: string
    nextAt: string
    reason: CleanupReason
    overdue: boolean
  } | null
}

export interface CleanupLine {
  tone: 'plain' | 'warning' | 'danger'
  text: string
}

const REASON: Record<CleanupReason, string> = {
  diskFull: '디스크 공간 부족',
  noConnection: '데이터베이스 연결 실패',
  noPermission: '디스크 쓰기 권한 없음',
  other: '서버 로그를 확인해 주세요',
  serverDiskFull: '데이터베이스 서버의 디스크 공간 부족',
}

/** "0.4MB", "412MB", "1.2GB". */
export function dataSize(bytes: number): string {
  const mb = bytes / 1024 / 1024
  if (mb >= 1000) return `${(mb / 1024).toFixed(1)}GB`
  return `${mb < 10 ? Math.max(mb, 0.1).toFixed(1) : Math.round(mb)}MB`
}

const joined = (parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(' · ')

const lastDone = (at: string | null | undefined, timezone: string, now: Date) =>
  at && `마지막 성공 ${dayClock(at, timezone, now)}`

/** 정리 결과 (13-4 42:40256): one line, or why it failed and the size under it. */
export function cleanupLines(
  { bytes, cleanedAt, checksDeleted, failure }: Cleanup,
  timezone: string,
  now: Date,
): CleanupLine[] {
  const size = typeof bytes === 'number' && `데이터 용량 ${dataSize(bytes)}`
  if (!failure)
    return [
      {
        text: joined([
          size,
          cleanedAt
            ? `지난 정리 ${dayClock(cleanedAt, timezone, now)}`
            : '아직 정리한 적이 없습니다',
          cleanedAt &&
            (checksDeleted
              ? `확인 기록 ${checksDeleted.toLocaleString('ko-KR')}건 지움`
              : '지울 기록 없음'),
        ]),
        tone: 'plain',
      },
    ]
  const why = `이유: ${REASON[failure.reason]}`
  return [
    failure.overdue
      ? {
          text: joined([
            '24시간 넘게 정리하지 못했습니다',
            lastDone(cleanedAt, timezone, now),
            why,
          ]),
          tone: 'danger',
        }
      : {
          text: joined([
            `${dayClock(failure.at, timezone, now)} 정리에 실패했습니다`,
            `${clock(failure.nextAt, timezone)}에 다시 합니다`,
            why,
          ]),
          tone: 'warning',
        },
    ...(size ? [{ text: size, tone: 'plain' as const }] : []),
  ]
}

/** The second line of its 띠 on the dashboard (03-D1 42:40273). */
export function cleanupWarning(
  { cleanedAt, reason }: { cleanedAt?: string | null; reason: CleanupReason },
  timezone: string,
  now: Date,
): string {
  return `${joined([lastDone(cleanedAt, timezone, now), `이유: ${REASON[reason]}`])}. 그대로 두면 디스크가 가득 찰 수 있습니다.`
}
