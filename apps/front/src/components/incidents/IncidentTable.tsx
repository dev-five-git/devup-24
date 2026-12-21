import { Box, Flex, Text } from '@devup-ui/react'
import Link from 'next/link'

import { Icon } from '@/components/common/Icon'
import { TableScroll } from '@/components/common/TableScroll'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { dayTime, duration, ongoingFor } from '@/components/monitor/format'

import { IncidentBadge } from './IncidentBadge'
import { NoIncidents } from './NoIncidents'

export interface IncidentListRow {
  id: number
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
  timezone,
  now,
}: {
  incidents: IncidentListRow[]
  timezone: string
  now: Date
}) {
  return (
    <Box
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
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
            {incidents.length === 0 && (
              <Box as="tr" borderTop="solid 1px $borderDefault">
                <Box as="td" colSpan={COLUMNS.length} p="0">
                  <NoIncidents />
                </Box>
              </Box>
            )}
            {incidents.map((i) => {
              const open = !i.resolvedAt
              return (
                <Box
                  key={i.id}
                  _hover={{ bg: open ? undefined : '$subtle' }}
                  as="tr"
                  bg={open ? '$statusDownBg' : undefined}
                  borderTop="solid 1px $borderDefault"
                  h="52px"
                  pos="relative"
                  selectors={{
                    '&:focus-within': {
                      outline: '2px solid $ring',
                      outlineOffset: '-2px',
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
                        // The name is the row's link; its box covers the whole row.
                        '&::after': {
                          content: '""',
                          inset: '0',
                          pos: 'absolute',
                        },
                      }}
                      textDecoration="none"
                      textOverflow="ellipsis"
                      typography="devup24Body14SemiBold"
                      whiteSpace="nowrap"
                    >
                      {i.monitorName}
                    </Text>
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
                  </Box>
                  <Box as="td" p="0" pl="12px">
                    <Text
                      color={open ? '$statusDownFg' : '$textDefault'}
                      typography={
                        open ? 'devup24Body14SemiBold' : 'devup24Body14Regular'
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
  )
}
