import { Box, Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { IncidentBadge } from '@/components/common/IncidentBadge'
import { Link } from '@/components/common/Link'
import { ListCard } from '@/components/common/ListCard'
import { TableScroll } from '@/components/common/TableScroll'
import { ThreeLines } from '@/components/common/ThreeLines'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { Owner } from '@/components/customers/Owner'
import { dayTime, duration, ongoingFor } from '@/lib/format'
import { CLOSED, closerOf, type Closing, endText } from '@/lib/incident-text'

import { NoIncidents } from './NoIncidents'

export interface IncidentListRow extends Closing {
  id: number
  monitorId: number
  monitorName: string
  startedAt: string
  resolvedAt?: string | null
  durationSeconds: number
  cause?: string | null
  alertsSent: number
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '상태', w: '96px' },
  { label: '감시 대상' },
  { label: '시작', w: '120px' },
  { label: '끝', w: '120px' },
  { label: '지속 시간', w: '96px' },
  { label: '첫 실패 이유', w: '220px' },
  { label: '보낸 알림', w: '72px' },
  { label: '', w: '16px' },
]

/**
 * 장애 이력 표 (SCR-06 11:13639): newest first; an ongoing outage is tinted red and counts its
 * minutes like the banner (12분째). The whole row opens 장애 상세 (06-2).
 */
export function IncidentTable({
  incidents,
  owners,
  timezone,
  now,
}: {
  incidents: IncidentListRow[]
  /** 전체 보기: whose each monitor is (49:49641). */
  owners: Map<number, string> | null
  timezone: string
  now: Date
}) {
  const empty = incidents.length === 0
  return (
    <>
      <Box
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="12px"
        display={empty ? 'block' : ['none', null, 'block']}
        overflow="hidden"
      >
        <Box display={['none', null, 'block']}>
          <TableScroll second="96">
            <Box
              as="table"
              borderCollapse="collapse"
              minW="900px"
              tableLayout="fixed"
              w="100%"
            >
              <VisuallyHidden as="caption">장애 이력</VisuallyHidden>
              <Box as="thead" bg="$subtle">
                <Box as="tr" h="36px">
                  {COLUMNS.map((c, i) => (
                    <Box
                      key={c.label || 'open'}
                      as="th"
                      p="0"
                      pl={i === 0 ? '24px' : '12px'}
                      pr={i === COLUMNS.length - 1 ? '24px' : '0'}
                      scope="col"
                      textAlign="left"
                      w={c.w}
                    >
                      {c.label ? (
                        <Text
                          color="$sub"
                          typography="devup24Caption12SemiBold"
                          whiteSpace="pre"
                        >
                          {c.label}
                        </Text>
                      ) : (
                        <VisuallyHidden>자세히</VisuallyHidden>
                      )}
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box as="tbody">
                {incidents.map((i, index) => {
                  const open = !i.resolvedAt
                  const closer = closerOf(i)
                  const last = index === incidents.length - 1
                  return (
                    <Box
                      key={i.id}
                      _hover={{ bg: open ? '$statusDownBgHover' : '$subtle' }}
                      as="tr"
                      bg={open ? '$statusDownBg' : undefined}
                      borderTop="solid 1px $borderDefault"
                      data-line
                      h={owners ? '56px' : '52px'}
                      pos="relative"
                      selectors={{
                        // Pressed; the red row of an ongoing outage stays red (명세 44:44576).
                        '&:has(a:active)': {
                          bg: open ? '$statusDownBgPressed' : '$muted',
                        },
                      }}
                    >
                      <Box as="td" p="0" pl="24px">
                        <IncidentBadge open={open} />
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          as={Link}
                          color="$title"
                          display="block"
                          outline="none"
                          overflow="hidden"
                          props={{ href: `/incidents/${i.id}` }}
                          selectors={{
                            // The name is the row's link; its box covers the whole row in view.
                            // Its cell is kept 96 from the left (TableScroll), so it is measured
                            // from there and not from the row.
                            '&::after': {
                              bottom: '0',
                              content: '""',
                              left: '-96px',
                              pos: 'absolute',
                              top: '0',
                              w: '100cqw',
                            },
                            // Here and not on the row, whose kept cells would cover it; for the
                            // keyboard alone, not a mouse press. The last row's follows the card's
                            // corners, 12 less its border.
                            '&:focus-visible::after': {
                              borderRadius: last ? '0 0 11px 11px' : '0',
                              outline: '2px solid $ring',
                              outlineOffset: '-2px',
                            },
                          }}
                          textDecoration="none"
                          textOverflow="ellipsis"
                          typography="devup24Body14SemiBold"
                          whiteSpace="nowrap"
                        >
                          {i.monitorName}
                        </Text>
                        <Owner name={owners?.get(i.monitorId)} />
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          color="$textDefault"
                          typography="devup24Body14Regular"
                          whiteSpace="pre"
                        >
                          {dayTime(i.startedAt, timezone)}
                        </Text>
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          color="$textDefault"
                          typography="devup24Body14Regular"
                          whiteSpace="pre"
                        >
                          {i.resolvedAt ? dayTime(i.resolvedAt, timezone) : '-'}
                        </Text>
                        {/* 49:47892 */}
                        {closer && (
                          <Text
                            color="$sub"
                            display="block"
                            mt="2px"
                            typography="devup24Caption12Regular"
                            whiteSpace="pre"
                          >
                            {CLOSED[closer].label}
                          </Text>
                        )}
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          color={open ? '$statusDownFg' : '$textDefault'}
                          typography={
                            open
                              ? 'devup24Body14SemiBold'
                              : 'devup24Body14Regular'
                          }
                          whiteSpace="pre"
                        >
                          {open
                            ? ongoingFor(i.startedAt, now)
                            : duration(i.durationSeconds)}
                        </Text>
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        {/* One line with … ; the whole reason on hover (06 검수 19:01). */}
                        <Text
                          color="$textDefault"
                          display="block"
                          fontVariantLigatures="none"
                          overflow="hidden"
                          textOverflow="ellipsis"
                          title={i.cause ?? '접속 실패'}
                          typography="devup24Body14Regular"
                          whiteSpace="nowrap"
                        >
                          {i.cause ?? '접속 실패'}
                        </Text>
                      </Box>
                      <Box as="td" p="0" pl="12px">
                        <Text
                          color="$textDefault"
                          typography="devup24Body14Regular"
                          whiteSpace="pre"
                        >
                          {`${i.alertsSent}건`}
                        </Text>
                      </Box>
                      <Box as="td" p="0" pl="12px" pr="24px">
                        <Flex>
                          <Icon bg="$sub" name="caret-right" size="16px" />
                        </Flex>
                      </Box>
                    </Box>
                  )
                })}
              </Box>
            </Box>
          </TableScroll>
        </Box>
        {empty && (
          <Box borderTop={['none', null, 'solid 1px $borderDefault']}>
            <NoIncidents />
          </Box>
        )}
      </Box>
      {/* 768 미만 (명세 32:26393): a card an outage; the whole card opens 장애 상세. */}
      {!empty && (
        <VStack
          aria-label="장애 이력"
          as="ul"
          display={['flex', null, 'none']}
          gap="8px"
          listStyle="none"
          m="0"
          p="0"
        >
          {incidents.map((i) => {
            const open = !i.resolvedAt
            return (
              <Box key={i.id} as="li" data-line>
                <ListCard
                  badge={<IncidentBadge open={open} />}
                  facts={[
                    [
                      '지속 시간',
                      open ? (
                        // Red as in the table (명세 49:50520).
                        <Box key="for" as="span" color="$statusDownFg">
                          {ongoingFor(i.startedAt, now)}
                        </Box>
                      ) : (
                        duration(i.durationSeconds)
                      ),
                    ],
                    ['보낸 알림', `${i.alertsSent}건`],
                    [
                      '첫 실패 이유',
                      <ThreeLines key="why">
                        {i.cause ?? '접속 실패'}
                      </ThreeLines>,
                    ],
                  ]}
                  href={`/incidents/${i.id}`}
                  lastFactAlone
                  owner={owners?.get(i.monitorId)}
                  // An ongoing one says when it began, as the 장애 띠 does (00:28부터).
                  sub={
                    i.resolvedAt
                      ? `${dayTime(i.startedAt, timezone)} ~ ${endText(i.resolvedAt, i, timezone)}`
                      : `${dayTime(i.startedAt, timezone)}부터`
                  }
                  title={i.monitorName}
                />
              </Box>
            )
          })}
        </VStack>
      )}
    </>
  )
}
