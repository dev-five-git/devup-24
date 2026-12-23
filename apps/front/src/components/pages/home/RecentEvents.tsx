import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { TableScroll } from '@/components/common/TableScroll'
import { TextLink } from '@/components/common/TextLink'
import { Owner } from '@/components/customers/Owner'
import { EVENT, type EventKind } from '@/lib/labels'
import { eventTime } from '@/lib/timezone'

export interface EventRow {
  id: number
  kind: EventKind
  /** null: the monitoring server itself. */
  monitorId: number | null
  monitorName: string
  message: string | null
  occurredAt: string
}

export interface RecentEventsProps {
  events: EventRow[]
  /** 전체 보기: whose each monitor is. */
  owners: Map<number, string> | null
  timezone: string
  now: Date
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '시각', w: '140px' },
  { label: '이벤트', w: '180px' },
  { label: '감시 대상', w: '240px' },
  { label: '내용' },
]

/** 최근 이벤트 (Figma 4:2698). None yet (SCR-03-E1 82:33678): two lines, no table and no [모두 보기]. */
export function RecentEvents({
  events,
  owners,
  timezone,
  now,
}: RecentEventsProps) {
  return (
    <Box
      aria-labelledby="recent-events"
      as="section"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
      w="100%"
    >
      <Flex alignItems="center" px="20px" py="16px">
        <Text
          as="h2"
          color="$title"
          id="recent-events"
          m="0"
          typography="devup24Heading16SemiBold"
          whiteSpace="pre"
        >
          최근 이벤트
        </Text>
        <Box flex="1" />
        {events.length > 0 && (
          <TextLink href="/incidents" icon="caret-right">
            모두 보기
          </TextLink>
        )}
      </Flex>
      {events.length === 0 && (
        <VStack
          alignItems="center"
          borderTop="solid 1px $borderDefault"
          gap="4px"
          pb="28px"
          pt="24px"
          px="20px"
          textAlign="center"
        >
          <Text color="$title" typography="devup24Body14SemiBold">
            아직 이벤트가 없습니다
          </Text>
          <Text
            color="$sub"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            장애, 회복, 일시 정지 같은 일이 생기면 여기에 나옵니다.
          </Text>
        </VStack>
      )}
      {events.length > 0 && (
        <TableScroll>
          <Box
            as="table"
            borderCollapse="collapse"
            minW="800px"
            tableLayout="fixed"
            w="100%"
          >
            <Box as="thead" bg="$subtle">
              <Box as="tr" h="36px">
                {COLUMNS.map((c, i) => (
                  <Box
                    key={c.label}
                    as="th"
                    p="0"
                    pl={i === 0 ? '20px' : '0'}
                    pr={i === COLUMNS.length - 1 ? '20px' : '0'}
                    scope="col"
                    textAlign="left"
                    w={c.w}
                  >
                    <Text
                      color="$sub"
                      typography="devup24Caption12SemiBold"
                      whiteSpace="pre"
                    >
                      {c.label}
                    </Text>
                  </Box>
                ))}
              </Box>
            </Box>
            <Box as="tbody">
              {events.map((e) => (
                <Box
                  key={e.id}
                  as="tr"
                  borderTop="solid 1px $borderDefault"
                  h={owners ? '56px' : '44px'}
                >
                  <Box as="td" p="0" pl="20px">
                    <Text
                      color="$textDefault"
                      typography="devup24Body14Medium"
                      whiteSpace="pre"
                    >
                      {eventTime(e.occurredAt, timezone, now)}
                    </Text>
                  </Box>
                  <Box as="td" p="0">
                    <Flex alignItems="center" gap="6px">
                      <Icon
                        bg={EVENT[e.kind].color}
                        name={EVENT[e.kind].icon}
                        size="16px"
                      />
                      <Text
                        color="$title"
                        typography="devup24Body14SemiBold"
                        whiteSpace="pre"
                      >
                        {EVENT[e.kind].label}
                      </Text>
                    </Flex>
                  </Box>
                  <Box as="td" p="0">
                    <Text
                      color="$textDefault"
                      display="block"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      typography="devup24Body14Regular"
                      whiteSpace="nowrap"
                    >
                      {e.monitorName}
                    </Text>
                    <Owner name={owners?.get(e.monitorId ?? 0)} />
                  </Box>
                  <Box as="td" p="0" pr="20px">
                    <Text
                      color="$sub"
                      display="block"
                      fontVariantLigatures="none"
                      overflow="hidden"
                      textOverflow="ellipsis"
                      typography="devup24Body14Regular"
                      whiteSpace="nowrap"
                    >
                      {e.message ?? ''}
                    </Text>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </TableScroll>
      )}
    </Box>
  )
}
