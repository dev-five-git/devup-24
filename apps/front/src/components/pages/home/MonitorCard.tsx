import { Flex, Text, VStack } from '@devup-ui/react'

import { Link } from '@/components/common/Link'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Owner } from '@/components/customers/Owner'
import { uptimeLabel } from '@/lib/labels'
import {
  currentLatency,
  latencyLabel,
  shortAddress,
  subtitle,
} from '@/lib/rowText'

import type { MonitorRow } from './MonitorTable'
import { RecentBars } from './RecentBars'

export interface MonitorCardProps {
  monitor: MonitorRow
  timezone: string
  now: Date
  /** 전체 보기: whose it is, ahead of the address. */
  customer?: string
}

/**
 * 감시 대상 카드 of Mobile 360 (11:8143): the whole card opens the monitor (04-M). States from
 * 명세 11:11591: hover bg/subtle, pressed bg/muted, focus ring on the card edge with its 12 corners.
 */
export function MonitorCard({
  monitor: m,
  timezone,
  now,
  customer,
}: MonitorCardProps) {
  return (
    <VStack
      _active={{ bg: '$muted' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '0' }}
      _hover={{ bg: '$subtle' }}
      as={Link}
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="12px"
      p="16px"
      props={{ href: `/monitors/${m.id}` }}
      textDecoration="none"
    >
      <Flex alignItems="center" gap="8px">
        <VStack flex="1" gap="2px" minW="0">
          <Text
            color="$title"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Body14SemiBold"
            whiteSpace="nowrap"
          >
            {m.name}
          </Text>
          {customer ? (
            <Owner address={shortAddress(m, timezone, now)} name={customer} />
          ) : (
            <Text
              color="$sub"
              overflow="hidden"
              textOverflow="ellipsis"
              typography="devup24Caption12Regular"
              whiteSpace="nowrap"
            >
              {subtitle(m, timezone, now)}
            </Text>
          )}
        </VStack>
        <StatusBadge status={m.status} />
      </Flex>
      <RecentBars recent={m.recent} wide />
      <Flex alignItems="center" gap="4px">
        <Text
          color="$sub"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
        >
          24시간 가용률
        </Text>
        <Text
          color={m.status === 'down' ? '$statusDownFg' : '$title'}
          typography="devup24Caption12SemiBold"
          whiteSpace="pre"
        >
          {uptimeLabel(m.uptime24h)}
        </Text>
        <Flex flex="1" />
        {currentLatency(m) !== null && (
          <>
            <Text
              color="$sub"
              typography="devup24Caption12Regular"
              whiteSpace="pre"
            >
              응답
            </Text>
            <Text
              color="$title"
              typography="devup24Caption12SemiBold"
              whiteSpace="pre"
            >
              {latencyLabel(currentLatency(m))}
            </Text>
          </>
        )}
      </Flex>
    </VStack>
  )
}
