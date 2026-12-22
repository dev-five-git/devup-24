import { Box, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { FlashToast } from '@/components/common/FlashToast'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { CheckHistory } from '@/components/pages/monitors/[id]/CheckHistory'
import { HeartbeatStats } from '@/components/pages/monitors/[id]/HeartbeatStats'
import { MobileMonitorStats } from '@/components/pages/monitors/[id]/MobileMonitorStats'
import { MobileRecentChecks } from '@/components/pages/monitors/[id]/MobileRecentChecks'
import { MonitorHeading } from '@/components/pages/monitors/[id]/MonitorHeading'
import { MonitorSheet } from '@/components/pages/monitors/[id]/MonitorSheet'
import { MonitorStats } from '@/components/pages/monitors/[id]/MonitorStats'
import { OutageBanner } from '@/components/pages/monitors/[id]/OutageBanner'
import { RecentIncidents } from '@/components/pages/monitors/[id]/RecentIncidents'
import { ResponseCard } from '@/components/pages/monitors/[id]/ResponseCard'
import { SignalAddress } from '@/components/pages/monitors/[id]/SignalAddress'
import { StoppedBanner } from '@/components/pages/monitors/[id]/StoppedBanner'
import { getMonitor, loadMonitor, type MonitorQuery } from '@/lib/monitor'
import { requestOrigin } from '@/lib/origin'
import { currentLatency } from '@/lib/rowText'

/** Several open tabs are told apart by the monitor's name. */
export async function generateMetadata({
  params,
}: MonitorPageProps): Promise<Metadata> {
  const { data } = await getMonitor(Number((await params).id))
  return { title: data?.name ?? '감시 상세' }
}

interface MonitorPageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<MonitorQuery>
}

/**
 * SCR-04 감시 상세 (Figma 4:3905, 명세 11:11605) with its states: 장애 진행 중 (04-2 11:9205),
 * 첫 확인 기다림 (04-4 11:9624), 90일 보기 (04-5 11:10875) and 삭제 확인 (04-6 11:10009).
 */
export default async function MonitorPage({
  params,
  searchParams,
}: MonitorPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const monitorId = Number(id)
  const data = Number.isInteger(monitorId)
    ? await loadMonitor(monitorId, query ?? {})
    : null
  if (!data) notFound()
  const m = data.detail
  const https =
    (m.kind === 'http' || m.kind === 'json') &&
    (m.target ?? '').startsWith('https://')
  const waiting = !m.lastCheckedAt
  const job = m.kind === 'heartbeat'
  const pushUrl =
    job && m.heartbeatPath
      ? (data.externalUrl ?? (await requestOrigin())) + m.heartbeatPath
      : null
  return (
    <>
      <AdminHeader
        back={{ href: '/', label: '대시보드' }}
        live={false}
        mobileAction={
          <MonitorSheet
            id={m.id}
            name={m.name}
            paused={m.status === 'paused'}
          />
        }
        title="감시 상세"
        username={data.username}
      />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        {data.whose?.other && (
          <ChosenCustomer
            name={data.whose.name}
            note="지금 고른 고객과 다른 고객의 감시 대상입니다."
          />
        )}
        <MonitorHeading
          customer={data.whose?.other ? undefined : data.whose?.name}
          impact={data.impact}
          monitor={{ ...m, lastSignalAt: m.lastSignal?.at ?? null }}
          now={data.now}
          timezone={data.timezone}
        />
        <ConnectionBanner />
        {m.checksStopped && m.lost && (
          <StoppedBanner
            id={m.id}
            lastCheckedAt={m.lastCheckedAt}
            lost={m.lost}
            now={data.now}
            timezone={data.timezone}
          />
        )}
        {m.openIncident && (
          <OutageBanner
            incident={m.openIncident}
            now={data.now}
            statusPageId={data.impact.statusPageId}
            timezone={data.timezone}
          />
        )}
        {job ? (
          <>
            <HeartbeatStats
              createdAt={m.createdAt}
              graceSeconds={m.timeoutSeconds}
              intervalSeconds={m.intervalSeconds}
              lastSignal={
                m.lastSignal
                  ? {
                      at: m.lastSignal.at,
                      durationSeconds: m.lastSignal.durationSeconds ?? null,
                      note: m.lastSignal.note ?? null,
                      ok: m.lastSignal.ok,
                    }
                  : null
              }
              now={data.now}
              timezone={data.timezone}
              uptime30d={m.uptime.d30 ?? null}
            />
            {pushUrl && <SignalAddress monitorId={m.id} url={pushUrl} />}
          </>
        ) : (
          <>
            <Box display={['block', null, 'none']}>
              <MobileMonitorStats
                avgLatency24h={m.uptime.avgLatency24h ?? null}
                certExpiresAt={https ? (m.certExpiresAt ?? null) : undefined}
                down={m.status === 'down'}
                lastLatencyMs={currentLatency(m)}
                now={data.now}
                uptime24h={m.uptime.h24 ?? null}
                uptime30d={m.uptime.d30 ?? null}
              />
            </Box>
            <Box display={['none', null, 'block']}>
              <MonitorStats
                avgLatency24h={m.uptime.avgLatency24h ?? null}
                cert={
                  https
                    ? {
                        alertDays: m.certExpiryAlertDays,
                        expiresAt: m.certExpiresAt ?? null,
                        issuer: m.certIssuer ?? null,
                      }
                    : null
                }
                down={m.status === 'down'}
                lastLatencyMs={currentLatency(m)}
                now={data.now}
                timezone={data.timezone}
                uptime24h={m.uptime.h24 ?? null}
                uptime30d={m.uptime.d30 ?? null}
              />
            </Box>
            <ResponseCard
              daily={data.daily}
              monitorId={m.id}
              now={data.now}
              period={data.period}
              raw={data.raw}
              timezone={data.timezone}
              waiting={waiting}
            />
          </>
        )}
        <Box display={['block', null, 'none']}>
          <MobileRecentChecks
            items={data.mobileHistory.items}
            job={job}
            monitorId={m.id}
            more={data.more}
            now={data.now}
            timezone={data.timezone}
            total={data.mobileHistory.total}
          />
        </Box>
        <Box display={['none', null, 'block']}>
          <CheckHistory
            failedOnly={data.failedOnly}
            history={data.history}
            job={job}
            monitorId={m.id}
            now={data.now}
            period={data.period === '24h' ? undefined : data.period}
            timezone={data.timezone}
          />
        </Box>
        {/* 04-M draws no 최근 장애 on Mobile 360. */}
        <Box display={['none', null, 'block']}>
          <RecentIncidents
            incidents={data.incidents}
            now={data.now}
            timezone={data.timezone}
            waiting={waiting}
          />
        </Box>
      </VStack>
      {data.created && (
        <FlashToast
          param="created"
          text="저장했습니다. 첫 확인을 하고 있습니다."
        />
      )}
      {data.saved && <FlashToast param="saved" text="저장했습니다" />}
    </>
  )
}
