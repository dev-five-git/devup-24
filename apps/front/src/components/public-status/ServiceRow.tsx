'use client'

import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import { useId, useState } from 'react'

import { Icon } from '@/components/common/Icon'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'
import { uptimeLabel } from '@/components/dashboard/labels'
import { DailyBars, type DayBar } from '@/components/monitor/DailyBars'
import { dayOutage, monthDay } from '@/components/monitor/format'
import { barsSummary, dayTone, type PublicService } from '@/lib/public-status'

import { DayTable } from './DayTable'
import { PublicStateBadge } from './PublicStateBadge'

/** Days a phone shows (09-M 4:3571): the last 30 of the 90. */
const PHONE_DAYS = 30

/**
 * One service (4:2825): name, state, 90 day bars (30 on a phone) and 가용률. Screen readers
 * hear the summary first; [날짜별 표로 보기], shown when focused, opens the same values as a
 * table (09-4 11:21411).
 */
export function ServiceRow({
  service,
  timeZone,
}: {
  service: PublicService
  timeZone: string
}) {
  const [table, setTable] = useState(false)
  const tableId = useId()
  const bars: DayBar[] = service.days.map((d) => {
    const outage = dayOutage(d, timeZone)
    return {
      date: d.date,
      detail: outage ? `장애 ${outage}` : d.maintenance ? '점검 있음' : null,
      title:
        d.uptime === null
          ? `${monthDay(d.date)} · 기록 없음`
          : `${monthDay(d.date)} · 가용률 ${uptimeLabel(d.uptime)}`,
      tone: dayTone(d),
    }
  })
  const uptime =
    service.uptime90d === null
      ? '기록 없음'
      : `가용률 ${uptimeLabel(service.uptime90d)}`
  const summary = `${service.name} ${barsSummary(service)}`
  return (
    <VStack borderTop="solid 1px $borderDefault">
      <VStack
        gap="10px"
        px={['16px', null, '24px']}
        py={['16px', null, '20px']}
      >
        <Flex alignItems="center" gap="8px">
          <Text
            as="h3"
            color="$title"
            flex="1"
            m="0"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body16Medium"
            wordBreak="keep-all"
          >
            {service.name}
          </Text>
          <PublicStateBadge state={service.state} />
        </Flex>
        <VisuallyHidden>{barsSummary(service)}</VisuallyHidden>
        <Box display={['none', null, 'block']}>
          <DailyBars
            axis={false}
            bars={bars}
            first="90일 전"
            height="32px"
            label={summary}
          />
        </Box>
        <Box display={['block', null, 'none']}>
          <DailyBars
            axis={false}
            bars={bars.slice(-PHONE_DAYS)}
            first="30일 전"
            height="32px"
            label={summary}
          />
        </Box>
        <Flex alignItems="center" aria-hidden>
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
          >
            <Box as="span" display={['none', null, 'inline']}>
              90일 전
            </Box>
            <Box as="span" display={['inline', null, 'none']}>
              30일 전
            </Box>
          </Text>
          <Box flex="1" h="1px" />
          <Text
            color="$textDefault"
            typography="devup24Caption12Medium"
            whiteSpace="pre"
          >
            <Box as="span" display={['none', null, 'inline']}>
              오늘{'  '}·{'  '}
            </Box>
            {uptime}
          </Text>
        </Flex>
      </VStack>
      <VStack gap="12px" pb={table ? '20px' : '0'} px={['16px', null, '24px']}>
        <Center
          _focus={{
            clipPath: 'none',
            h: '32px',
            overflow: 'visible',
            pos: 'static',
            px: '16px',
            w: 'auto',
          }}
          _focusVisible={{ outline: 'solid 2px $ring' }}
          alignSelf="flex-start"
          appearance="none"
          aria-controls={tableId}
          aria-expanded={table}
          as="button"
          bg="transparent"
          border="none"
          borderRadius="8px"
          clipPath={table ? 'none' : 'inset(50%)'}
          color="$textDefault"
          cursor="pointer"
          gap="6px"
          h={table ? '32px' : '1px'}
          onClick={() => setTable(!table)}
          overflow={table ? 'visible' : 'hidden'}
          pos={table ? 'static' : 'absolute'}
          px={table ? '16px' : '0'}
          type="button"
          w={table ? 'auto' : '1px'}
          whiteSpace="nowrap"
        >
          <Icon
            bg="$sub"
            name={table ? 'caret-up' : 'caret-down'}
            size="16px"
          />
          <Text typography="devup24Caption12SemiBold">
            {table ? '날짜별 표 접기' : '날짜별 표로 보기'}
          </Text>
        </Center>
        <Box
          data-motion="expand"
          data-state={table ? 'open' : 'closed'}
          display={table ? 'block' : 'none'}
          id={tableId}
        >
          {table && (
            <DayTable
              days={service.days}
              name={service.name}
              timeZone={timeZone}
            />
          )}
        </Box>
      </VStack>
    </VStack>
  )
}
