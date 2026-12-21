import { Flex, Text, VStack } from '@devup-ui/react'

import { togglePause } from '@/app/(admin)/monitors/[id]/actions'
import { Button } from '@/components/common/Button'
import { Icon, type IconName } from '@/components/common/Icon'
import {
  type MonitorStatus,
  StatusBadge,
} from '@/components/common/StatusBadge'
import { TextLink } from '@/components/common/TextLink'
import { KIND_LABEL, type MonitorKind } from '@/components/dashboard/labels'
import { subtitle } from '@/components/dashboard/rowText'
import { BackToList } from '@/components/layout/BackToList'

import { DeleteMonitor } from './DeleteMonitor'
import { span } from './format'

const KIND_ICON: Record<MonitorKind, IconName> = {
  dns: 'globe-simple',
  heartbeat: 'clock-countdown',
  http: 'globe-simple',
  json: 'code',
  ping: 'broadcast',
  port: 'plugs-connected',
}

export interface MonitorHeadingProps {
  monitor: {
    id: number
    name: string
    kind: MonitorKind
    status: MonitorStatus
    target: string | null
    port?: number | null
    dnsRecordType?: 'a' | 'aaaa' | 'cname' | 'mx' | 'ns' | 'txt' | null
    intervalSeconds: number
    /** Batch jobs: the grace after each interval (유예). */
    timeoutSeconds: number
    /** Batch jobs: the latest push (마지막 신호). */
    lastSignalAt?: string | null
    tags: string[]
  }
  impact: { checks: number; incidents: number; statusPages: number }
  timezone: string
  now: Date
}

/**
 * 감시 상세 heading (SCR-04 4:3905): back to 대시보드, name and status, the actions
 * (일시 정지 or 다시 켜기, 수정, 복제, 삭제) and what is watched.
 */
export function MonitorHeading({
  monitor: m,
  impact,
  timezone,
  now,
}: MonitorHeadingProps) {
  const paused = m.status === 'paused'
  const job = m.kind === 'heartbeat'
  const meta: { icon: IconName; text: string }[] = [
    { icon: KIND_ICON[m.kind], text: KIND_LABEL[m.kind] },
    // 04-3: 마지막 신호 03:12 · 확인 주기 하루 · 유예 1시간.
    {
      icon: job ? 'lightning' : 'link-simple',
      text: subtitle(m, timezone, now),
    },
    {
      icon: 'clock',
      text: job
        ? `확인 주기 ${span(m.intervalSeconds)} · 유예 ${span(m.timeoutSeconds)}`
        : `확인 주기 ${m.intervalSeconds}초`,
    },
    ...(m.tags.length
      ? [{ icon: 'tag' as const, text: `태그 ${m.tags.join(', ')}` }]
      : []),
  ]
  // 04-M: "JSON 값 · api.golden5.kr/health · 60초마다".
  const mobileLine = [
    KIND_LABEL[m.kind],
    subtitle(m, timezone, now).replace(/^https?:\/\//, ''),
    job ? `${span(m.intervalSeconds)}마다` : `${m.intervalSeconds}초마다`,
  ].join(' · ')
  return (
    <VStack gap={['6px', null, null, null, '8px']}>
      {/* Mobile 360 goes back from the header's ‹ (04-M 11:11364). */}
      <Flex
        alignItems="center"
        display={['none', null, null, null, 'flex']}
        h="32px"
      >
        <BackToList>
          <TextLink href="/" icon="caret-left" iconPosition="start" size="md">
            대시보드
          </TextLink>
        </BackToList>
      </Flex>
      <Flex
        alignItems="center"
        flexWrap="wrap"
        gap={['8px', null, null, null, '12px']}
      >
        <Text
          as="h2"
          color="$title"
          m="0"
          typography="devup24DetailTitle"
          wordBreak="keep-all"
        >
          {m.name}
        </Text>
        <StatusBadge status={m.status} />
        <Flex flex="1" />
        {/* On Mobile 360 these sit in the ⋯ sheet (04-M2 11:11470). */}
        <Flex display={['none', null, null, null, 'flex']} gap="12px">
          <form action={togglePause}>
            <input name="id" type="hidden" value={m.id} />
            <input name="paused" type="hidden" value={String(paused)} />
            <Button
              icon={paused ? 'play' : 'pause'}
              type="submit"
              variant="secondary"
            >
              {paused ? '다시 켜기' : '일시 정지'}
            </Button>
          </form>
          <Button
            href={`/monitors/${m.id}/edit`}
            icon="pencil-simple"
            variant="secondary"
          >
            수정
          </Button>
          <Button
            href={`/monitors/new?copy=${m.id}`}
            icon="copy"
            variant="secondary"
          >
            복제
          </Button>
        </Flex>
        <DeleteMonitor id={m.id} impact={impact} name={m.name} />
      </Flex>
      <Text
        color="$sub"
        display={['block', null, null, null, 'none']}
        typography="devup24Caption12Regular"
      >
        {mobileLine}
      </Text>
      <Flex
        alignItems="center"
        display={['none', null, null, null, 'flex']}
        flexWrap="wrap"
        gap="16px"
      >
        {meta.map((item) => (
          <Flex key={item.icon} alignItems="center" gap="6px">
            <Icon bg="$sub" name={item.icon} size="16px" />
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {item.text}
            </Text>
          </Flex>
        ))}
      </Flex>
    </VStack>
  )
}
