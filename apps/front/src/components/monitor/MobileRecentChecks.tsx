import { Center, Flex, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'

import { Icon } from '@/components/common/Icon'
import { eventTime } from '@/lib/timezone'

import type { HistoryData } from './CheckHistory'

export interface MobileRecentChecksProps {
  monitorId: number
  items: HistoryData['items']
  /** ?more=1: the whole page of ten instead of the latest four. */
  more: boolean
  timezone: string
  now: Date
  /** A batch job lists 신호 기록. */
  job?: boolean
}

/** Rows shown before 확인 기록 더 보기 (04-M 11:11364). */
export const MOBILE_ROWS = 4

/**
 * 최근 확인 on Mobile 360 (04-M 11:11364): the latest checks as rows — time, result and
 * 실패 이유 or 응답 시간 — with 확인 기록 더 보기 for the rest of the page.
 */
export function MobileRecentChecks({
  monitorId,
  items,
  more,
  timezone,
  now,
  job = false,
}: MobileRecentChecksProps) {
  const rows = more ? items : items.slice(0, MOBILE_ROWS)
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
      <Text
        as="h3"
        color="$title"
        m="0"
        px="16px"
        py="14px"
        typography="devup24Heading16SemiBold"
      >
        {job ? '신호 기록' : '최근 확인'}
      </Text>
      {rows.length === 0 && (
        <Text
          borderTop="solid 1px $borderDefault"
          color="$sub"
          px="16px"
          py="16px"
          textAlign="center"
          typography="devup24Body14Regular"
        >
          {job ? '아직 신호 기록이 없습니다.' : '아직 확인 기록이 없습니다.'}
        </Text>
      )}
      {rows.map((item) => (
        <Flex
          key={item.checkedAt}
          alignItems="center"
          borderTop="solid 1px $borderDefault"
          gap="8px"
          h="48px"
          px="16px"
        >
          <Text
            color="$title"
            typography="devup24Body14Medium"
            whiteSpace="pre"
          >
            {eventTime(item.checkedAt, timezone, now)}
          </Text>
          <Icon
            bg={item.ok ? '$statusUpFg' : '$statusDownFg'}
            name={item.ok ? 'check-circle-fill' : 'x-circle-fill'}
            size="16px"
          />
          <Text
            color={item.ok ? '$statusUpFg' : '$statusDownFg'}
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
          >
            {item.ok ? '성공' : '실패'}
          </Text>
          <Text
            color="$sub"
            flex="1"
            minW="0"
            overflow="hidden"
            textOverflow="ellipsis"
            typography="devup24Body14Regular"
            whiteSpace="nowrap"
          >
            {item.ok && !job && item.latencyMs !== null
              ? `${item.latencyMs}ms`
              : item.text}
          </Text>
        </Flex>
      ))}
      {!more && items.length > MOBILE_ROWS && (
        <Center
          _active={{ bg: '$pressed' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
          _hover={{ bg: '$subtle' }}
          as={Link}
          borderTop="solid 1px $borderDefault"
          gap="4px"
          h="48px"
          props={{ href: `/monitors/${monitorId}?more=1`, scroll: false }}
          px="16px"
          textDecoration="none"
        >
          <Text color="$link" typography="devup24Body14SemiBold">
            {job ? '신호 기록 더 보기' : '확인 기록 더 보기'}
          </Text>
          <Icon bg="$link" name="caret-right" size="16px" />
        </Center>
      )}
    </VStack>
  )
}
