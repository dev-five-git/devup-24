import { Box, Flex, Grid, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { dismissAddressNotice } from '@/actions/settings'
import { dismissUpdate } from '@/actions/update'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { FlashToast } from '@/components/common/FlashToast'
import { Icon, type IconName } from '@/components/common/Icon'
import { IconButton } from '@/components/common/IconButton'
import type { MonitorStatus } from '@/components/common/StatusBadge'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { DashboardList } from '@/components/pages/home/DashboardList'
import { GettingStarted } from '@/components/pages/home/GettingStarted'
import { KeysButton } from '@/components/pages/home/KeysButton'
import { ListMemory } from '@/components/pages/home/ListMemory'
import { MonitorCard } from '@/components/pages/home/MonitorCard'
import { ProbeDetails } from '@/components/pages/home/ProbeDetails'
import { RecentEvents } from '@/components/pages/home/RecentEvents'
import { SecretsWindow } from '@/components/pages/home/SecretsWindow'
import { type Counts, StatusCounts } from '@/components/pages/home/StatusCounts'
import { keysLine } from '@/lib/api-keys'
import { cleanupWarning } from '@/lib/cleanup'
import { nameOf } from '@/lib/customer'
import { loadDashboard } from '@/lib/dashboard'
import type { MonitorFilter } from '@/lib/filter'
import {
  emptyLine,
  emptyTitle,
  onlyEmpty,
  onlyTwoFactor,
  secretsLine,
} from '@/lib/lost'
import { versionSubject } from '@/lib/particle'
import { eventTime } from '@/lib/timezone'

export const metadata: Metadata = { title: '대시보드' }

/** 업데이트 방법: the update section of the install guide (starts with backing up). */
const UPDATE_DOC = 'https://github.com/dev-five-git/devup-24#업데이트'

/** Mobile 360 order (03-S1-M 66:59380): what is wrong first, 정상 last. */
const PHONE_COUNTS: {
  key: keyof Counts
  label: string
  icon: IconName
  color: string
}[] = [
  { color: '$statusDownFg', icon: 'x-circle-fill', key: 'down', label: '장애' },
  {
    color: '$statusPendingFg',
    icon: 'clock-countdown-fill',
    key: 'pending',
    label: '확인 중',
  },
  {
    color: '$statusMaintenanceFg',
    icon: 'wrench-fill',
    key: 'maintenance',
    label: '점검 중',
  },
  {
    color: '$statusPausedFg',
    icon: 'warning-circle-fill',
    key: 'unchecked',
    label: '확인 멈춤',
  },
  {
    color: '$statusPausedFg',
    icon: 'pause-circle-fill',
    key: 'paused',
    label: '일시 정지',
  },
  { color: '$statusUpFg', icon: 'check-circle-fill', key: 'up', label: '정상' },
]

/** 장애 → 확인 멈춤 → 확인 중 → 점검 중 → 정상 → 일시 정지 (명세 30:18821), as the API has them. */
const WORST_FIRST: Record<MonitorStatus, number> = {
  down: 0,
  maintenance: 3,
  paused: 5,
  pending: 2,
  unchecked: 1,
  up: 4,
}

interface DashboardProps {
  /** deleted=1: back from 04-6 감시 대상 삭제. */
  searchParams?: Promise<MonitorFilter & { deleted?: string }>
}

/**
 * SCR-03 대시보드 (Figma 4:1983). Mobile 360 (11:8097) shows the four-card summary and monitor
 * cards; search, filters, selection and 최근 이벤트 are PC only (명세 11:11591).
 */
export default async function DashboardPage({ searchParams }: DashboardProps) {
  const [data, filter] = await Promise.all([loadDashboard(), searchParams])
  const { deleted, ...active } = filter ?? {}
  const { counts, customers, servedAt: now, timezone } = data
  const { cleanup, delivery, keys, probe, secrets } = data.warnings
  const soon = keys && keysLine(keys)
  const release = data.update.show ? data.update.latest : null
  const stopped = counts.unchecked > 0
  return (
    <>
      <AdminHeader title="대시보드" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '32px']}
        px={['16px', null, '32px']}
      >
        {/* SCR-03-8 (11:7094) */}
        {probe && (
          <Banner
            action={
              <ProbeDetails
                rows={probe.monitors.map((m) => ({
                  ...m,
                  failedAt: eventTime(m.failedAt, timezone, now),
                }))}
              />
            }
            icon="warning-circle-fill"
            title="감시 서버의 인터넷 연결을 확인해 주세요"
            tone="danger"
          >
            {`${eventTime(probe.since, timezone, now)}부터 외부 대상 ${probe.total}개 중 ${probe.failed}개가 함께 실패했습니다. 대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.`}
          </Banner>
        )}
        {/* SCR-03-D3 (55:50684): of every customer, whoever is chosen, since their alerts are cut
            off too. No ✕: it goes when all are typed again. With only 2단계 인증 left it says to
            turn that off and on before logging out (03-D3-3), and with only what a 설정 파일 came
            without it speaks of that (03-D4). */}
        {secrets &&
          (onlyTwoFactor(secrets) ? (
            <Banner
              action={
                <Button
                  href="/settings/security"
                  size="sm"
                  touch
                  variant="secondary"
                >
                  보안 설정 열기
                </Button>
              }
              icon="warning-fill"
              title="2단계 인증 번호를 확인할 수 없습니다"
              tone="warning"
            >
              열쇠 파일(secret.key)이 바뀌었습니다. 로그아웃하면 복구 코드로만
              들어올 수 있으니 지금 껐다가 다시 켜 주세요.
            </Banner>
          ) : (
            <Banner
              action={<SecretsWindow warning={secrets} />}
              icon="warning-fill"
              title={
                onlyEmpty(secrets)
                  ? emptyTitle(secrets)
                  : '저장한 토큰·비밀번호·웹훅 주소를 읽지 못합니다'
              }
              tone="warning"
            >
              {onlyEmpty(secrets) ? emptyLine(secrets) : secretsLine(secrets)}
            </Banner>
          ))}
        {/* SCR-03-8 (11:7081): alerts that failed three times. It clears itself once the channel
            delivers again, so it has no ✕ (명세 11:11591). */}
        {delivery && (
          <Banner
            action={
              <Button href="/channels" size="sm" touch variant="secondary">
                알림 채널 확인
              </Button>
            }
            icon="warning-fill"
            title={`알림 ${delivery.count}건을 보내지 못했습니다`}
            tone="warning"
          >
            {`${delivery.channelName}${delivery.otherChannels > 0 ? ` 외 ${delivery.otherChannels}곳` : ''} · ${eventTime(delivery.alertAt, timezone, now)} · 1분 뒤, 5분 뒤 다시 보냈지만 모두 실패했습니다.`}
          </Banner>
        )}
        {/* SCR-03-K1 (79:30541): API 키 of every customer that expire within 7 days. No ✕: it goes
            when they are turned off, deleted or expired. */}
        {keys && soon && (
          <Banner
            action={
              <KeysButton
                everyone={
                  data.chosen !== null &&
                  keys.customerIds.some((id) => id !== data.chosen)
                }
              />
            }
            icon="warning-fill"
            title={soon.title}
            tone="warning"
          >
            {soon.text}
          </Banner>
        )}
        {/* SCR-03-D1 (42:40273): 오래된 기록 정리 was not done for 24 hours. No ✕: it goes with the
            next one that is. */}
        {cleanup && (
          <Banner
            action={
              <Button href="/settings/data" size="sm" touch variant="secondary">
                확인하기
              </Button>
            }
            icon="warning-fill"
            title="오래된 기록을 24시간 넘게 정리하지 못했습니다"
            tone="warning"
          >
            {cleanupWarning(cleanup, timezone, now)}
          </Banner>
        )}
        <ConnectionBanner />
        {/* 새 버전 안내 (SCR-03-10 11:7173). ✕ is 이 버전 다시 안 보기; a security release comes
            back at the next login (the API decides). */}
        {release && (
          <Banner
            action={
              <Flex gap="8px">
                <VStack flex={['1', null, 'initial']}>
                  <Button
                    external
                    href={release.notesUrl}
                    icon="arrow-up-right"
                    size="sm"
                    touch
                    variant="ghost"
                  >
                    바뀐 점 보기
                  </Button>
                </VStack>
                <VStack flex={['1', null, 'initial']}>
                  <Button
                    external
                    href={UPDATE_DOC}
                    icon="arrow-up-right"
                    size="sm"
                    touch
                    variant="secondary"
                  >
                    업데이트 방법
                  </Button>
                </VStack>
              </Flex>
            }
            close={
              <form action={dismissUpdate}>
                <input name="version" type="hidden" value={release.version} />
                <IconButton
                  icon="x"
                  iconColor="$sub"
                  label="이 버전 다시 안 보기"
                  size="sm"
                  type="submit"
                />
              </form>
            }
            icon="warning-fill"
            title={`${release.security ? '보안 수정이 들어간 새 버전' : '새 버전'} ${versionSubject(release.version)} 나왔습니다`}
            tone="warning"
          >
            {`지금 쓰는 버전은 v${data.update.current}입니다. 업데이트하기 전에 백업해 주세요.`}
          </Banner>
        )}
        {/* SCR-03-D2 (48:45883): the last of the banners, under the amber ones. ✕ closes it for
            good; it comes back once an address was saved and taken away. */}
        {data.addressNotice && (
          <Banner
            action={
              <Button href="/settings" size="sm" touch variant="secondary">
                설정으로 가기
              </Button>
            }
            close={
              <form action={dismissAddressNotice}>
                <IconButton
                  icon="x"
                  iconColor="$sub"
                  label="외부 접속 주소 안내 닫기"
                  size="sm"
                  type="submit"
                />
              </form>
            }
            icon="info-fill"
            title="외부 접속 주소가 비어 있습니다"
            tone="info"
          >
            알림에 ‘상세 보기’ 링크가 들어가지 않습니다. 주소를 넣으면
            메일·Slack·잔디·네이버웍스 알림에서 바로 열 수 있습니다.
          </Banner>
        )}
        <StatusCounts counts={counts} filter={active} />
        {/* Mobile 360 (03-S1-M 66:59380): two in a row; 장애 is outlined while anything is down.
            확인 멈춤 is there only while some are; without it 정상 takes the last row. */}
        <Box display={['block', null, 'none']}>
          <Grid
            aria-label="상태별 개수"
            as="section"
            gap="8px"
            gridTemplateColumns="repeat(2, minmax(0, 1fr))"
          >
            {PHONE_COUNTS.filter(
              (card) => card.key !== 'unchecked' || stopped,
            ).map((card) => {
              const alert = card.key === 'down' && counts.down > 0
              return (
                <VStack
                  key={card.key}
                  bg="$surface"
                  border={
                    alert
                      ? 'solid 2px $statusDownFg'
                      : 'solid 1px $borderDefault'
                  }
                  borderRadius="12px"
                  gap="4px"
                  gridColumn={
                    !stopped && card.key === 'up' ? '1 / -1' : undefined
                  }
                  px={alert ? '13px' : '14px'}
                  py={alert ? '11px' : '12px'}
                >
                  <Flex alignItems="center" gap="6px">
                    <Icon bg={card.color} name={card.icon} size="16px" />
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Medium"
                      whiteSpace="pre"
                    >
                      {card.label}
                    </Text>
                  </Flex>
                  <Text
                    color={alert ? '$statusDownFg' : '$title'}
                    typography="devup24Number20Bold"
                    whiteSpace="pre"
                  >
                    {counts[card.key]}
                  </Text>
                </VStack>
              )
            })}
          </Grid>
        </Box>
        {data.monitors.length === 0 ? (
          <GettingStarted customers={customers} />
        ) : (
          <>
            <VStack display={['none', null, 'flex']} gap="24px">
              <DashboardList
                key={JSON.stringify(active)}
                customers={customers}
                filter={active}
                monitors={data.monitors}
                now={now}
                timezone={timezone}
              />
              <RecentEvents
                events={data.events}
                now={now}
                owners={data.owners}
                timezone={timezone}
              />
            </VStack>
            {/* Mobile 360 (11:8139, 11:8142): cards instead of the table, worst first. In 전체
                보기 each says whose it is. */}
            <Box display={['block', null, 'none']}>
              <VStack
                aria-labelledby="monitor-cards-title"
                as="section"
                gap="16px"
              >
                <Flex alignItems="center" gap="6px" pt="8px">
                  <Text
                    as="h2"
                    color="$title"
                    id="monitor-cards-title"
                    m="0"
                    typography="devup24Heading16SemiBold"
                    whiteSpace="pre"
                  >
                    감시 대상
                  </Text>
                  <Text
                    color="$sub"
                    typography="devup24Body14Medium"
                    whiteSpace="pre"
                  >
                    {data.monitors.length}
                  </Text>
                </Flex>
                <VStack as="ul" gap="8px" listStyle="none" m="0" p="0">
                  {data.monitors
                    .toSorted(
                      (a, b) => WORST_FIRST[a.status] - WORST_FIRST[b.status],
                    )
                    .map((m) => (
                      <VStack key={m.id} as="li">
                        <MonitorCard
                          customer={
                            customers
                              ? nameOf(customers, m.customerId)
                              : undefined
                          }
                          monitor={m}
                          now={now}
                          timezone={timezone}
                        />
                      </VStack>
                    ))}
                </VStack>
              </VStack>
            </Box>
          </>
        )}
      </VStack>
      {deleted === '1' && <FlashToast param="deleted" text="삭제했습니다" />}
      <ListMemory />
    </>
  )
}
