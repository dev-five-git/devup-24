import { Center, Flex, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'

import { Icon } from '@/components/common/Icon'
import { MOBILE_MORE, MOBILE_ROWS } from '@/lib/monitor'
import { eventTime } from '@/lib/timezone'

import type { HistoryData } from './CheckHistory'
import { duration } from './format'

export interface MobileRecentChecksProps {
  monitorId: number
  items: HistoryData['items']
  /** 더 보기 pressed this many times (?more=N): 4 rows and 10 more a press. */
  more: number
  /** Checks there are in all. */
  total: number
  timezone: string
  now: Date
  /** A batch job lists 신호 기록. */
  job?: boolean
}

/**
 * The words after 성공·실패: 응답 시간 of a check; a batch job's msg, or with none how long it
 * ran ('소요 1분', 04-M 검수 17:28); 실패 이유 of a failure.
 */
export function mobileDetail(
  item: HistoryData['items'][number],
  job: boolean,
): string {
  if (!job)
    return item.ok && item.latencyMs !== null
      ? `${item.latencyMs}ms`
      : item.text
  if (item.ok && item.text === '-')
    return item.durationSeconds == null
      ? '-'
      : `소요 ${duration(item.durationSeconds)}`
  return item.text
}

/**
 * 최근 확인 on Mobile 360 (04-M 11:11364): the latest checks as rows — time, result and
 * 실패 이유 or 응답 시간 — with 확인 기록 더 보기 adding ten more under them each press.
 */
export function MobileRecentChecks({
  monitorId,
  items,
  more,
  total,
  timezone,
  now,
  job = false,
}: MobileRecentChecksProps) {
  const rows = items.slice(0, MOBILE_ROWS + MOBILE_MORE * more)
  // Each 확인 기록 더 보기 adds its ten rows as one block that opens downward over 200ms
  // (움직임 명세 32:26392); the blocks already there stay put.
  const added = Array.from({ length: more }, (_, page) =>
    rows.slice(
      MOBILE_ROWS + MOBILE_MORE * page,
      MOBILE_ROWS + MOBILE_MORE * (page + 1),
    ),
  ).filter((batch) => batch.length > 0)
  function row(item: HistoryData['items'][number]) {
    return (
      <Flex
        key={item.checkedAt}
        alignItems="center"
        borderTop="solid 1px $borderDefault"
        gap="8px"
        h="48px"
        px="16px"
      >
        <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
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
          {mobileDetail(item, job)}
        </Text>
      </Flex>
    )
  }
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
      {rows.slice(0, MOBILE_ROWS).map(row)}
      {added.map((batch, page) => (
        <VStack key={page} data-motion="grow">
          {batch.map(row)}
        </VStack>
      ))}
      {total > rows.length && (
        <Center
          _active={{ bg: '$pressed' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
          _hover={{ bg: '$subtle' }}
          as={Link}
          borderTop="solid 1px $borderDefault"
          gap="4px"
          h="48px"
          props={{
            href: `/monitors/${monitorId}?more=${more + 1}`,
            scroll: false,
          }}
          px="16px"
          textDecoration="none"
        >
          <Text color="$link" typography="devup24Body14SemiBold">
            {job ? '신호 기록 더 보기' : '확인 기록 더 보기'}
          </Text>
          <Icon bg="$link" name="caret-down" size="16px" />
        </Center>
      )}
    </VStack>
  )
}
