import { Box, Center, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { dayTime, duration, ongoingFor } from '@/lib/format'
import { type Closing, endText } from '@/lib/incident-text'

export interface IncidentRow extends Closing {
  id: number
  startedAt: string
  resolvedAt: string | null
  durationSeconds: number
  cause: string | null
}

const COLUMNS: { label: string; w?: string }[] = [
  { label: '시작', w: '120px' },
  // Room for '11/06 14:15 · 감시 중지로 종료' (04-7 49:48133), as 시작 needs less.
  { label: '끝', w: '216px' },
  { label: '지속 시간', w: '140px' },
  { label: '첫 실패 이유' },
  { label: '', w: '52px' },
]

/** 최근 장애 (SCR-04 4:3905): the monitor's outages of the last 90 days; a row opens 06-2. */
export function RecentIncidents({
  incidents,
  timezone,
  now,
  waiting = false,
}: {
  incidents: IncidentRow[]
  timezone: string
  /** The page's time: an ongoing outage reads like the banner, "2시간 55분째". */
  now: Date
  /** No check has finished yet (SCR-04-4 11:9624). */
  waiting?: boolean
}) {
  return (
    <VStack
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      overflow="hidden"
    >
      <Box px="20px" py="16px">
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
        >
          최근 장애
        </Text>
      </Box>
      <Box as="table" borderCollapse="collapse" tableLayout="fixed" w="100%">
        <VisuallyHidden as="caption">최근 장애</VisuallyHidden>
        <Box as="thead" bg="$subtle">
          <Box as="tr" borderBottom="solid 1px $borderDefault" h="40px">
            {COLUMNS.map((c, i) => (
              <Box
                key={c.label || 'open'}
                as="th"
                p="0"
                pl={i === 0 ? '20px' : '0'}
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
            <Box as="tr">
              <Box
                as="td"
                colSpan={COLUMNS.length}
                px="20px"
                py="20px"
                textAlign="center"
              >
                <Text color="$sub" typography="devup24Body14Regular">
                  {waiting
                    ? '아직 장애가 없습니다.'
                    : '지난 90일 동안 장애가 없었습니다.'}
                </Text>
              </Box>
            </Box>
          )}
          {incidents.map((i) => (
            <Box
              key={i.id}
              as="tr"
              borderBottom="solid 1px $borderDefault"
              h="44px"
              selectors={{ '&:last-child': { borderBottom: 'none' } }}
            >
              <Box as="td" p="0" pl="20px">
                <Text
                  color="$title"
                  typography="devup24Body14Medium"
                  whiteSpace="pre"
                >
                  {dayTime(i.startedAt, timezone)}
                </Text>
              </Box>
              <Box as="td" p="0">
                <Text
                  color={i.resolvedAt ? '$textDefault' : '$statusDownFg'}
                  typography="devup24Body14Regular"
                  whiteSpace="pre"
                >
                  {i.resolvedAt
                    ? endText(i.resolvedAt, i, timezone)
                    : '진행 중'}
                </Text>
              </Box>
              <Box as="td" p="0">
                <Text
                  color="$textDefault"
                  typography="devup24Body14Regular"
                  whiteSpace="pre"
                >
                  {i.resolvedAt
                    ? duration(i.durationSeconds)
                    : ongoingFor(i.startedAt, now)}
                </Text>
              </Box>
              {/* One line with … , as in 장애 이력: it went on under the button. */}
              <Box as="td" p="0" pr="12px">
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
              <Box as="td" p="0" pr="12px">
                <Center
                  _active={{ bg: '$pressed' }}
                  _focusVisible={{
                    outline: '2px solid $ring',
                    outlineOffset: '2px',
                  }}
                  _hover={{ bg: '$muted' }}
                  aria-label={`${dayTime(i.startedAt, timezone)} 장애 자세히`}
                  as={Link}
                  borderRadius="6px"
                  boxSize="32px"
                  props={{ href: `/incidents/${i.id}` }}
                >
                  <Icon bg="$sub" name="caret-right" size="16px" />
                </Center>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </VStack>
  )
}
