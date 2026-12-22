import { Flex, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon, type IconName } from '@/components/common/Icon'
import { IncidentBadge } from '@/components/common/IncidentBadge'
import { Link } from '@/components/common/Link'
import { TextLink } from '@/components/common/TextLink'
import { clock } from '@/lib/format'
import { incidentLength, incidentSpan } from '@/lib/incident-text'

/**
 * Top of 장애 상세 (SCR-06-2 11:14187): back to 장애 이력, the monitor (its name opens 감시
 * 상세), 진행 중 / 끝남 / 감시 중지로 종료, [상태 페이지 공지 보기] to the notice posted for it — or [공지 올리기]
 * on the status page that shows the monitor (명세 11:14793) — then when, how long and why.
 */
export function IncidentHeading({
  incident,
  statusPageId,
  notice,
  timezone,
  now,
}: {
  incident: {
    id: number
    monitorId: number
    monitorName: string
    startedAt: string
    resolvedAt?: string | null
    closedByPause: boolean
    durationSeconds: number
    cause?: string | null
  }
  statusPageId?: number | null
  notice?: { statusPageId: number; noticeId: number } | null
  timezone: string
  now: Date
}) {
  const facts: { icon: IconName; text: string }[] = [
    {
      icon: 'calendar-blank',
      text: incidentSpan(incident.startedAt, incident.resolvedAt, timezone),
    },
    { icon: 'clock', text: incidentLength(incident, now) },
    {
      icon: 'warning-circle',
      text: `첫 실패 이유: ${incident.cause ?? '접속 실패'}`,
    },
    // 06-5 49:47690.
    ...(incident.closedByPause && incident.resolvedAt
      ? [
          {
            icon: 'pause' as const,
            text: `${clock(incident.resolvedAt, timezone)}에 일시 정지하면서 닫힘`,
          },
        ]
      : []),
  ]
  return (
    <VStack gap="12px">
      <Flex alignItems="center" h="32px">
        <TextLink
          href="/incidents"
          icon="caret-left"
          iconPosition="start"
          size="md"
        >
          장애 이력
        </TextLink>
      </Flex>
      {/* Narrow screens: the button and the facts go to the next line, not past the edge (대표 02:03). */}
      <Flex alignItems="center" flexWrap="wrap" gap="12px">
        <Flex
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ textDecoration: 'underline' }}
          alignItems="center"
          as={Link}
          borderRadius="4px"
          color="$title"
          gap="6px"
          props={{ href: `/monitors/${incident.monitorId}` }}
          textDecoration="none"
          textUnderlineOffset="4px"
        >
          <Text as="h2" m="0" typography="devup24Heading24Bold">
            {incident.monitorName}
          </Text>
          <Icon bg="$link" name="caret-right" size="20px" />
        </Flex>
        <IncidentBadge
          byPause={incident.closedByPause}
          open={!incident.resolvedAt}
        />
        <Flex flex="1" />
        {notice ? (
          <Button
            href={`/status-pages/${notice.statusPageId}/notices/${notice.noticeId}`}
            icon="broadcast"
            variant="secondary"
          >
            상태 페이지 공지 보기
          </Button>
        ) : (
          statusPageId != null && (
            <Button
              href={`/status-pages/${statusPageId}/notices/new?incident=${incident.id}`}
              icon="broadcast"
              variant="secondary"
            >
              공지 올리기
            </Button>
          )
        )}
      </Flex>
      <Flex alignItems="center" columnGap="16px" flexWrap="wrap" rowGap="6px">
        {facts.map((f) => (
          <Flex key={f.icon} alignItems="center" gap="6px">
            <Icon bg="$sub" name={f.icon} size="16px" />
            <Text
              color="$textDefault"
              typography="devup24Body14Regular"
              whiteSpace="pre"
            >
              {f.text}
            </Text>
          </Flex>
        ))}
      </Flex>
    </VStack>
  )
}
