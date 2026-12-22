import { Grid } from '@devup-ui/react'

import { uptimeLabel } from '@/components/dashboard/labels'

import { dayClock, duration } from './format'
import { StatCard } from './StatCard'

export interface HeartbeatStatsProps {
  /** The latest push, if any. */
  lastSignal: {
    at: string
    ok: boolean
    durationSeconds: number | null
    note: string | null
  } | null
  /** Without a push yet, the windows run from when the job was added. */
  createdAt: string
  intervalSeconds: number
  /** 유예 after each interval. */
  graceSeconds: number
  uptime30d: number | null
  timezone: string
  now: Date
}

function lastLine(signal: NonNullable<HeartbeatStatsProps['lastSignal']>) {
  const parts = [
    !signal.ok && '실패 신호 받음',
    signal.durationSeconds !== null &&
      `소요 ${duration(signal.durationSeconds)}`,
    signal.note && `“${signal.note}”`,
  ].filter((part) => typeof part === 'string')
  return parts.length ? parts.join(' · ') : undefined
}

/**
 * 배치 작업 numbers (SCR-04-3 11:10435): 마지막 신호, 다음 신호 예상, 유예 끝 and 30일 가용률.
 * A job is late once 유예 끝 passes without a push (명세 1:8876).
 */
export function HeartbeatStats({
  lastSignal,
  createdAt,
  intervalSeconds,
  graceSeconds,
  uptime30d,
  timezone,
  now,
}: HeartbeatStatsProps) {
  const from = new Date(lastSignal?.at ?? createdAt).getTime()
  const next = new Date(from + intervalSeconds * 1000).toISOString()
  const graceEnd = new Date(
    from + (intervalSeconds + graceSeconds) * 1000,
  ).toISOString()
  return (
    // Four across from 1280, three at 768~1279 (명세 37:30813), two by two on Mobile 360; one
    // height per row.
    <Grid
      gap={['8px', null, '16px']}
      gridTemplateColumns={[
        '1fr 1fr',
        null,
        'repeat(3, minmax(0, 1fr))',
        null,
        'repeat(4, 1fr)',
      ]}
    >
      <StatCard
        label="마지막 신호"
        sub={lastSignal ? lastLine(lastSignal) : '아직 신호 없음'}
        value={lastSignal ? dayClock(lastSignal.at, timezone, now) : '-'}
      />
      <StatCard label="다음 신호 예상" value={dayClock(next, timezone, now)} />
      <StatCard
        label="유예 끝"
        sub="이때까지 신호가 없으면 실패"
        subWraps
        value={dayClock(graceEnd, timezone, now)}
      />
      <StatCard label="30일 가용률" value={uptimeLabel(uptime30d)} />
    </Grid>
  )
}
