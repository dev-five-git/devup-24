import { Flex, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'

import { Button } from '@/components/common/Button'
import { Icon, type IconName } from '@/components/common/Icon'
import { TextLink } from '@/components/common/TextLink'
import { incidentLength, incidentSpan } from '@/lib/incident-text'

import { IncidentBadge } from './IncidentBadge'

/**
 * Top of 장애 상세 (SCR-06-2 11:14187): back to 장애 이력, the monitor (its name opens 감시
 * 상세), 진행 중 / 끝남, [상태 페이지 공지 보기] when a status page shows it, then when,
 * how long and why.
 */
export function IncidentHeading({
  incident,
  statusPageId,
  timezone,
  now,
}: {
  incident: {
    monitorId: number
    monitorName: string
    startedAt: string
    resolvedAt?: string | null
    durationSeconds: number
    cause?: string | null
  }
  statusPageId?: number | null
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
      <Flex alignItems="center" gap="12px">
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
          <Icon bg="$link" name="arrow-up-right" size="20px" />
        </Flex>
        <IncidentBadge open={!incident.resolvedAt} />
        <Flex flex="1" />
        {statusPageId != null && (
          <Button
            href={`/status-pages/${statusPageId}/notices`}
            icon="broadcast"
            variant="secondary"
          >
            상태 페이지 공지 보기
          </Button>
        )}
      </Flex>
      <Flex alignItems="center" gap="16px">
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
