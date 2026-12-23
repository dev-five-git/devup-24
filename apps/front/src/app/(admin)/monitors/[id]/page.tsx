import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { CopyField } from '@/components/common/CopyField'
import { FlashToast } from '@/components/common/FlashToast'
import { ThreeLines } from '@/components/common/ThreeLines'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { ChartPanel } from '@/components/pages/monitors/[id]/ChartPanel'
import { CheckHistory } from '@/components/pages/monitors/[id]/CheckHistory'
import { MobileRecentChecks } from '@/components/pages/monitors/[id]/MobileRecentChecks'
import { MonitorHeading } from '@/components/pages/monitors/[id]/MonitorHeading'
import { MonitorSheet } from '@/components/pages/monitors/[id]/MonitorSheet'
import { MonitorStats } from '@/components/pages/monitors/[id]/MonitorStats'
import { RecentIncidents } from '@/components/pages/monitors/[id]/RecentIncidents'
import { ResponseChart } from '@/components/pages/monitors/[id]/ResponseChart'
import { ResponseSwitch } from '@/components/pages/monitors/[id]/ResponseSwitch'
import { RotateToken } from '@/components/pages/monitors/[id]/RotateToken'
import { StatCard } from '@/components/pages/monitors/[id]/StatCard'
import { dayClock, daysLeft, duration, ongoingFor } from '@/lib/format'
import { uptimeLabel } from '@/lib/labels'
import { lostWords } from '@/lib/lost'
import { getMonitor, loadMonitor, type MonitorQuery } from '@/lib/monitor'
import { requestOrigin } from '@/lib/origin'
import { currentLatency, latencyLabel } from '@/lib/rowText'
import { eventTime } from '@/lib/timezone'

/** The example a job adds as its last line; a space in msg would make curl refuse the URL. */
const PUSH_EXAMPLE = '?status=up&msg=백업%20완료&ping=720'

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
  const { now, timezone } = data
  const waiting = !m.lastCheckedAt
  const down = m.status === 'down'
  const paused = m.status === 'paused'
  // Paused, only one that a 설정 파일 came without is told of: it has to be there before [다시 켜기].
  const lost =
    m.lost && (m.checksStopped || (paused && m.lost.empty))
      ? lostWords(m.lost)
      : null
  const certDays = m.certExpiresAt ? daysLeft(m.certExpiresAt, now) : null
  const job = m.kind === 'heartbeat'
  const pushUrl =
    job && m.heartbeatPath
      ? (data.externalUrl ?? (await requestOrigin())) + m.heartbeatPath
      : null
  const signal = m.lastSignal
  // Without a push yet, the windows run from when the job was added.
  const afterSignal = (seconds: number) =>
    dayClock(
      new Date(
        new Date(signal?.at ?? m.createdAt).getTime() + seconds * 1000,
      ).toISOString(),
      timezone,
      now,
    )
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
          now={now}
          timezone={timezone}
        />
        <ConnectionBanner />
        {/* 확인 멈춤 (SCR-04-8 56:54212): the key file changed, so the token cannot be read and
            nothing is checked. The outage going on keeps its own banner under this one. */}
        {lost && (
          <Banner
            action={
              <Button
                href={`/monitors/${m.id}/edit?focus=secret`}
                size="sm"
                touch
                variant="secondary"
              >
                {lost.again}
              </Button>
            }
            icon="warning-fill"
            title={
              m.lost?.empty
                ? paused
                  ? `${lost.is} 비어 있습니다`
                  : `${lost.is} 비어 있어 확인을 멈췄습니다`
                : `저장한 ${lost.it} 읽지 못해 확인을 멈췄습니다`
            }
            tone="warning"
          >
            {m.lost?.empty
              ? paused
                ? `${lost.it} 넣고 [다시 켜기]를 누르면 확인을 시작합니다.`
                : `가져온 설정에 값이 없습니다. ${lost.it} 넣으면 바로 확인합니다.`
              : `열쇠 파일(secret.key)이 바뀌었습니다. ${lost.it} 다시 넣으면 바로 확인합니다.${m.lastCheckedAt ? ` 마지막 확인 ${eventTime(m.lastCheckedAt, timezone, now)}` : ''}`}
          </Banner>
        )}
        {/* 장애 띠 (SCR-04-2 11:9205): how long it has lasted, since when and the first reason. */}
        {m.openIncident && (
          <Banner
            action={
              <Flex
                alignItems={['stretch', null, 'center']}
                flexDirection={['column', null, 'row']}
                gap={['8px', null, '12px']}
              >
                {/* Under 768 both go across the banner, this one first: the whole reason is
                    there (명세 31:57640). */}
                <Box display={['block', null, 'none']}>
                  <Button
                    href={`/incidents/${m.openIncident.id}`}
                    size="sm"
                    touch
                    variant="secondary"
                  >
                    이 장애 보기
                  </Button>
                </Box>
                <Box display={['none', null, 'block']}>
                  <Button
                    href={`/incidents/${m.openIncident.id}`}
                    size="sm"
                    variant="ghost"
                  >
                    이 장애 보기
                  </Button>
                </Box>
                {/* 08-4 with this outage filled in, on the first status page showing the monitor;
                    without one there is nowhere to post. */}
                {data.impact.statusPageId != null && (
                  <Button
                    href={`/status-pages/${data.impact.statusPageId}/notices/new?incident=${m.openIncident.id}`}
                    icon="broadcast"
                    size="sm"
                    touch
                    variant="secondary"
                  >
                    상태 페이지에 공지 올리기
                  </Button>
                )}
              </Flex>
            }
            icon="warning-circle-fill"
            title={`장애 ${ongoingFor(m.openIncident.startedAt, now)} · ${eventTime(m.openIncident.startedAt, timezone, now)}부터`}
            tone="danger"
          >
            <ThreeLines>
              <Box as="span" display={['none', null, 'inline']}>
                첫 실패 이유:{' '}
              </Box>
              {m.openIncident.cause ?? '접속 실패'}
            </ThreeLines>
          </Banner>
        )}
        {job ? (
          <>
            {/* SCR-04-3 (11:10435): late once 유예 끝 passes without a push (명세 1:8876). Four
                across from 1280, two by two under it (명세 37:30813: three left 30일 가용률
                alone); one height per row. */}
            <Grid
              gap={['8px', null, '16px']}
              gridTemplateColumns={[
                '1fr 1fr',
                null,
                null,
                null,
                'repeat(4, 1fr)',
              ]}
            >
              <StatCard
                label="마지막 신호"
                sub={
                  signal
                    ? [
                        !signal.ok && '실패 신호 받음',
                        signal.durationSeconds != null &&
                          `소요 ${duration(signal.durationSeconds)}`,
                        signal.note && `“${signal.note}”`,
                      ]
                        .filter(Boolean)
                        .join(' · ') || undefined
                    : '아직 신호 없음'
                }
                value={signal ? dayClock(signal.at, timezone, now) : '-'}
              />
              <StatCard
                label="다음 신호 예상"
                value={afterSignal(m.intervalSeconds)}
              />
              <StatCard
                label="유예 끝"
                sub="이때까지 신호가 없으면 실패"
                subWraps
                value={afterSignal(m.intervalSeconds + m.timeoutSeconds)}
              />
              <StatCard
                label="30일 가용률"
                value={uptimeLabel(m.uptime.d30 ?? null)}
              />
            </Grid>
            {/* 신호 주소 (11:10435): at the 외부 접속 주소, or where this screen was opened (FR-077). */}
            {pushUrl && (
              <VStack
                bg="$surface"
                border="solid 1px $borderDefault"
                borderRadius="12px"
                gap="20px"
                pb="24px"
                pt="20px"
                px="24px"
              >
                <VStack gap="4px">
                  <Text
                    as="h3"
                    color="$title"
                    m="0"
                    typography="devup24Heading16SemiBold"
                  >
                    신호 주소
                  </Text>
                  <Text
                    color="$sub"
                    typography="devup24Body14Regular"
                    wordBreak="keep-all"
                  >
                    작업이 끝날 때 이 주소를 부르게 하면, 유예 시간이 끝날
                    때까지 신호가 없을 때 장애로 기록합니다.
                  </Text>
                </VStack>
                <Flex alignItems="flex-start" flexWrap="wrap" gap="8px">
                  <Box flex="1" minW={['100%', null, '0']}>
                    <CopyField command={pushUrl} />
                  </Box>
                  <RotateToken id={m.id} />
                </Flex>
                <VStack gap="8px">
                  <Text color="$title" typography="devup24Body14SemiBold">
                    명령 예시 (작업 마지막 줄에 넣기)
                  </Text>
                  {/* "…/api/push/4f9c…2a4b" for reading; copying takes the whole. */}
                  <CopyField
                    command={`curl -fsS "${pushUrl}${PUSH_EXAMPLE}"`}
                    shown={`curl -fsS "${pushUrl.replace(/([0-9a-f]{4})[0-9a-f]{56}([0-9a-f]{4})$/, '$1…$2')}${PUSH_EXAMPLE}"`}
                  />
                  <Text
                    color="$sub"
                    typography="devup24Caption12Regular"
                    wordBreak="keep-all"
                  >
                    실패를 알릴 때는 status=down으로 보내면 바로 장애로
                    기록합니다.
                  </Text>
                </VStack>
              </VStack>
            )}
          </>
        ) : (
          <>
            {/* Mobile 360 (04-M 11:11364): two by two, 가용률 first. The fourth is 인증서 for
                HTTPS targets and 지금 응답 시간 for the rest. */}
            <Box display={['block', null, 'none']}>
              <Grid gap="8px" gridTemplateColumns="1fr 1fr">
                <StatCard
                  danger={down && m.uptime.h24 != null}
                  label="24시간 가용률"
                  value={uptimeLabel(m.uptime.h24 ?? null)}
                />
                <StatCard
                  label="30일 가용률"
                  value={uptimeLabel(m.uptime.d30 ?? null)}
                />
                <StatCard
                  label="24시간 평균"
                  value={latencyLabel(m.uptime.avgLatency24h ?? null)}
                />
                {https ? (
                  <StatCard
                    label="인증서"
                    value={
                      certDays === null
                        ? '-'
                        : certDays < 0
                          ? `${-certDays}일 지남`
                          : `${certDays}일 남음`
                    }
                  />
                ) : (
                  <StatCard
                    label="지금 응답 시간"
                    value={latencyLabel(currentLatency(m))}
                  />
                )}
              </Grid>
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
                down={down}
                lastLatencyMs={currentLatency(m)}
                now={now}
                timezone={timezone}
                uptime24h={m.uptime.h24 ?? null}
                uptime30d={m.uptime.d30 ?? null}
              />
            </Box>
            {/* 응답 시간 (4:3905): the period tabs and the graph; a grey face stands in while
                another period loads (명세 11:11605), and before the first check it says so (04-4). */}
            <VStack
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
              gap={['12px', null, '16px']}
              pb={['16px', null, '24px']}
              pt={['16px', null, '20px']}
              px={['16px', null, '24px']}
            >
              <ResponseSwitch
                list={{
                  failedOnly: data.failedOnly,
                  more: data.more,
                  page: data.history.page,
                }}
                monitorId={m.id}
                period={data.period}
              >
                {waiting ? (
                  <ChartPanel waiting />
                ) : (
                  <ResponseChart
                    daily={data.daily}
                    now={now}
                    period={data.period}
                    raw={data.raw}
                    timezone={timezone}
                  />
                )}
              </ResponseSwitch>
            </VStack>
          </>
        )}
        <Box display={['block', null, 'none']}>
          <MobileRecentChecks
            items={data.mobileHistory.items}
            job={job}
            monitorId={m.id}
            more={data.more}
            now={now}
            period={data.period}
            timezone={timezone}
            total={data.mobileHistory.total}
          />
        </Box>
        <Box display={['none', null, 'block']}>
          <CheckHistory
            failedOnly={data.failedOnly}
            history={data.history}
            job={job}
            monitorId={m.id}
            now={now}
            period={data.period === '24h' ? undefined : data.period}
            timezone={timezone}
          />
        </Box>
        {/* 04-M draws no 최근 장애 on Mobile 360. */}
        <Box display={['none', null, 'block']}>
          <RecentIncidents
            incidents={data.incidents}
            now={now}
            timezone={timezone}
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
