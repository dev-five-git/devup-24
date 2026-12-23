import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'

import { ReceivedBelow } from '@/components/checks/ReceivedBelow'
import { Added, AddedFocus } from '@/components/common/AddedFocus'
import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { ListCard } from '@/components/common/ListCard'
import { ResultMark } from '@/components/common/ResultMark'
import { ToneBadge } from '@/components/common/ToneBadge'
import { duration } from '@/lib/format'
import { checkedText } from '@/lib/incident-text'
import { MOBILE_MAX, MOBILE_MORE, MOBILE_ROWS } from '@/lib/monitor'
import { latencyLabel } from '@/lib/rowText'
import { eventTime } from '@/lib/timezone'

import { KEPT, monitorHref } from './address'
import type { HistoryData } from './CheckHistory'
import type { Period } from './periods'

export interface MobileRecentChecksProps {
  monitorId: number
  items: HistoryData['items']
  /** 더 보기 pressed this many times (?more=N): 4 rows and 10 more a press. */
  more: number
  /** Checks there are in all. */
  total: number
  /** The graph's 기간, kept in the link. */
  period?: Period
  timezone: string
  now: Date
  /** A batch job lists 신호 기록. */
  job?: boolean
}

/**
 * The words after 성공·실패: 응답 시간 of a check, or the values of a DNS answer that changed; a
 * batch job's msg, or with none how long it ran ('소요 1분', 04-M 검수 17:28); 실패 이유 of a failure.
 */
export function mobileDetail(
  item: HistoryData['items'][number],
  job: boolean,
): string {
  if (!job)
    return item.ok && item.latencyMs !== null && !item.valueChange
      ? latencyLabel(item.latencyMs)
      : checkedText(item)
  if (item.ok && item.text === '-')
    return item.durationSeconds == null
      ? '-'
      : `소요 ${duration(item.durationSeconds)}`
  return item.text
}

/**
 * 최근 확인 on Mobile 360 (04-M 11:11364): the latest checks as rows — time, result and
 * 실패 이유 or 응답 시간 — with 확인 기록 더 보기 adding ten more under them each press. A row is 48
 * high; a long 실패 이유 takes a second line, so what is added at its end (본문 앞 1MB만 검사) shows
 * (검수 16:23).
 */
export function MobileRecentChecks({
  monitorId,
  items,
  more,
  total,
  period,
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
  const button = total > rows.length && rows.length < MOBILE_MAX
  // The button's 48, gone with the press that brought the last of them.
  const gone = (page: number, room: string) =>
    page === more - 1 && total <= rows.length ? room : undefined
  const first = MOBILE_ROWS + MOBILE_MORE * (more - 1)
  function row(item: HistoryData['items'][number]) {
    return (
      <VStack
        key={item.checkedAt}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        borderTop="solid 1px $borderDefault"
        data-line
        gap="8px"
        pb="14px"
        pt="13px"
        px="16px"
      >
        <Flex alignItems="flex-start" gap="8px">
          <Text
            color="$title"
            typography="devup24Body14Medium"
            whiteSpace="pre"
          >
            {eventTime(item.checkedAt, timezone, now)}
          </Text>
          <Center h="20px">
            <Icon
              bg={item.ok ? '$statusUpFg' : '$statusDownFg'}
              name={item.ok ? 'check-circle-fill' : 'x-circle-fill'}
              size="16px"
            />
          </Center>
          <Text
            color={item.ok ? '$statusUpFg' : '$statusDownFg'}
            typography="devup24Body14SemiBold"
            whiteSpace="pre"
          >
            {item.ok ? '성공' : '실패'}
          </Text>
          <Text
            color="$sub"
            display="-webkit-box"
            flex="1"
            fontVariantLigatures="none"
            minW="0"
            overflow="hidden"
            overflowWrap="anywhere"
            typography="devup24Body14Regular"
            WebkitBoxOrient="vertical"
            // All of a changed value: the new one is at the end.
            WebkitLineClamp={item.valueChange ? 'none' : '2'}
            wordBreak="keep-all"
          >
            {mobileDetail(item, job)}
          </Text>
        </Flex>
        {item.valueChange && <ToneBadge tone="warning">값 바뀜</ToneBadge>}
        {typeof item.received === 'string' && (
          <ReceivedBelow received={item.received} />
        )}
      </VStack>
    )
  }
  // 확인 기록 더 보기 / 신호 기록 더 보기: ten more each press, the page keeping its place. At the
  // most the list shows, a line in its place says so (명세 82:33677).
  const moreLink = (alone: boolean) => {
    if (total <= rows.length) return null
    if (!button)
      return (
        <Center
          borderTop={alone ? undefined : 'solid 1px $borderDefault'}
          h="48px"
          px="16px"
        >
          <Text color="$sub" typography="devup24Caption12Regular">
            최근 기록 {MOBILE_MAX}건까지 보입니다.
          </Text>
        </Center>
      )
    return (
      <Center
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        _hover={{ bg: '$subtle' }}
        as={Link}
        bg={alone ? '$surface' : undefined}
        border={alone ? 'solid 1px $borderDefault' : undefined}
        borderRadius={alone ? '12px' : undefined}
        borderTop="solid 1px $borderDefault"
        gap="4px"
        h="48px"
        props={{
          href: monitorHref(monitorId, { more: more + 1, period }),
          keep: KEPT.more,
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
    )
  }
  // 04-3 on the phone had no design: 신호 기록 as the list cards (명세 32:26393, 검수 02:23) —
  // 1줄 시각 and 결과, 2줄 소요 시간, 3줄 내용; no line without a value (검수 03:19).
  function card(item: HistoryData['items'][number]) {
    return (
      <Box
        key={item.checkedAt}
        // Inside: the block that grows cuts what is past it.
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '-2px' }}
        as="li"
        borderRadius="12px"
        data-line
      >
        <ListCard
          badge={<ResultMark ok={item.ok} />}
          note={item.text === '-' ? undefined : item.text}
          sub={
            item.durationSeconds == null
              ? undefined
              : `소요 ${duration(item.durationSeconds)}`
          }
          title={eventTime(item.checkedAt, timezone, now)}
        />
      </Box>
    )
  }
  if (job)
    return (
      <AddedFocus button={button} first={first} presses={more}>
        <VStack gap="12px">
          <Text
            as="h3"
            color="$title"
            m="0"
            typography="devup24Heading16SemiBold"
          >
            신호 기록
          </Text>
          {rows.length === 0 ? (
            <Text
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
              color="$sub"
              px="16px"
              py="16px"
              textAlign="center"
              typography="devup24Body14Regular"
            >
              아직 신호 기록이 없습니다.
            </Text>
          ) : (
            <VStack
              aria-label="신호 기록"
              as="ul"
              gap="8px"
              listStyle="none"
              m="0"
              p="0"
            >
              {rows.slice(0, MOBILE_ROWS).map(card)}
              {added.map((batch, page) => (
                // With the 12 above the button, less the 8 above the block.
                <Added key={page} as="li" from={gone(page, '52px')}>
                  <VStack as="ul" gap="8px" listStyle="none" m="0" p="0">
                    {batch.map(card)}
                  </VStack>
                </Added>
              ))}
            </VStack>
          )}
          {moreLink(true)}
        </VStack>
      </AddedFocus>
    )
  return (
    <AddedFocus button={button} first={first} presses={more}>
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
          최근 확인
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
            아직 확인 기록이 없습니다.
          </Text>
        )}
        {rows.slice(0, MOBILE_ROWS).map(row)}
        {added.map((batch, page) => (
          <Added key={page} from={gone(page, '48px')}>
            {batch.map(row)}
          </Added>
        ))}
        {moreLink(false)}
      </VStack>
    </AddedFocus>
  )
}
