import { Grid } from '@devup-ui/react'

import { uptimeLabel } from '@/components/dashboard/labels'
import { latencyLabel } from '@/components/dashboard/rowText'

import { daysLeft } from './format'
import { StatCard } from './StatCard'

export interface MobileMonitorStatsProps {
  uptime24h: number | null
  uptime30d: number | null
  avgLatency24h: number | null
  lastLatencyMs: number | null
  down: boolean
  /** HTTPS targets: 인증서 takes the fourth card (null before a check read it); undefined for others. */
  certExpiresAt?: string | null
  now: Date
}

/**
 * 감시 상세 numbers on Mobile 360 (04-M 11:11364): two by two, 가용률 first. The fourth is
 * 인증서 for HTTPS targets and 지금 응답 시간 for the rest.
 */
export function MobileMonitorStats({
  uptime24h,
  uptime30d,
  avgLatency24h,
  lastLatencyMs,
  down,
  certExpiresAt,
  now,
}: MobileMonitorStatsProps) {
  const left = certExpiresAt ? daysLeft(certExpiresAt, now) : 0
  return (
    <Grid gap="8px" gridTemplateColumns="1fr 1fr">
      <StatCard
        danger={down && uptime24h !== null}
        label="24시간 가용률"
        value={uptimeLabel(uptime24h)}
      />
      <StatCard label="30일 가용률" value={uptimeLabel(uptime30d)} />
      <StatCard label="24시간 평균" value={latencyLabel(avgLatency24h)} />
      {certExpiresAt === undefined ? (
        <StatCard label="지금 응답 시간" value={latencyLabel(lastLatencyMs)} />
      ) : (
        <StatCard
          label="인증서"
          value={
            certExpiresAt === null
              ? '-'
              : left < 0
                ? `${-left}일 지남`
                : `${left}일 남음`
          }
        />
      )}
    </Grid>
  )
}
