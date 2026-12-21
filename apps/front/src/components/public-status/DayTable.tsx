import { Box, Text } from '@devup-ui/react'

import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { uptimeLabel } from '@/components/dashboard/labels'
import { dayOutage, monthDay } from '@/components/monitor/format'
import type { PublicDay } from '@/lib/public-status'

/**
 * 날짜별 표 (09-4 11:21411): the bars' values as a table, newest day first, all 90 days.
 * 장애 시간 is the 04 하루 막대 wording ("2분 (14:10~14:12)").
 */
export function DayTable({
  days,
  name,
  timeZone,
}: {
  days: PublicDay[]
  name: string
  timeZone: string
}) {
  return (
    <Box border="solid 1px $borderDefault" borderRadius="8px" overflow="hidden">
      <Box as="table" borderCollapse="collapse" tableLayout="fixed" w="100%">
        <VisuallyHidden as="caption">{`${name} 날짜별 가용률과 장애 시간`}</VisuallyHidden>
        <Box as="thead" bg="$subtle">
          <Box as="tr" h="36px">
            <Box
              as="th"
              color="$sub"
              px="16px"
              scope="col"
              textAlign="left"
              typography="devup24Caption12SemiBold"
              w={['96px', null, '200px']}
            >
              날짜
            </Box>
            <Box
              as="th"
              color="$sub"
              px="16px"
              scope="col"
              textAlign="left"
              typography="devup24Caption12SemiBold"
              w={['88px', null, '160px']}
            >
              가용률
            </Box>
            <Box
              as="th"
              color="$sub"
              px="16px"
              scope="col"
              textAlign="left"
              typography="devup24Caption12SemiBold"
            >
              장애 시간
            </Box>
          </Box>
        </Box>
        <Box as="tbody">
          {[...days].reverse().map((d) => (
            <Box
              key={d.date}
              as="tr"
              borderTop="solid 1px $borderDefault"
              h="40px"
            >
              <Box
                as="th"
                fontWeight="inherit"
                px="16px"
                scope="row"
                textAlign="left"
              >
                <Text color="$textDefault" typography="devup24Body14Regular">
                  {monthDay(d.date)}
                </Text>
              </Box>
              <Box as="td" px="16px">
                <Text color="$textDefault" typography="devup24Body14Regular">
                  {d.uptime === null ? '기록 없음' : uptimeLabel(d.uptime)}
                </Text>
              </Box>
              <Box as="td" px="16px" py="10px">
                <Text color="$textDefault" typography="devup24Body14Regular">
                  {dayOutage(d, timeZone) ?? '없음'}
                </Text>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
