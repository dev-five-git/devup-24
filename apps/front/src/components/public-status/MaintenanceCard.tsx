import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { clock } from '@/lib/format'
import { longDay, longSpan, zoneText } from '@/lib/maintenance-text'
import type { PublicMaintenance } from '@/lib/public-status'

/** 예정된 점검 · 점검 중 on a public page (SCR-09-3 31:47197, 09 4:2825), and its preview (10-2). */
export function MaintenanceCard({
  maintenance: m,
  timeZone,
  now,
}: {
  maintenance: PublicMaintenance
  /** The page's. */
  timeZone: string
  now: Date
}) {
  const zone = `(${zoneText(m.startsAt, timeZone)})`
  const lastDay = longDay(m.endsAt, timeZone)
  const today = longDay(now.toISOString(), timeZone)
  const end = `${lastDay === today ? '' : `${lastDay} `}${clock(m.endsAt, timeZone)}`
  return (
    <Flex
      bg="$statusMaintenanceBg"
      borderRadius={['12px', null, '16px']}
      gap="12px"
      p={['16px', null, '20px']}
    >
      <Icon bg="$statusMaintenanceFg" name="wrench-fill" size="20px" />
      <VStack flex="1" gap="4px" minW="0">
        <Text
          color="$statusMaintenanceFg"
          overflowWrap="break-word"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          {m.goingOn
            ? `점검 중 · ${end} ${zone}에 끝날 예정`
            : `예정된 점검 · ${longSpan(m.startsAt, m.endsAt, timeZone)} ${zone}`}
        </Text>
        <Text
          as="h3"
          color="$title"
          m="0"
          overflowWrap="anywhere"
          typography="devup24Body16Medium"
          wordBreak="keep-all"
        >
          {m.title}
        </Text>
        {m.description && (
          <Text
            color="$textDefault"
            overflowWrap="anywhere"
            typography="devup24Body14Regular"
            whiteSpace="pre-wrap"
            wordBreak="keep-all"
          >
            {m.description}
          </Text>
        )}
        {m.targets.length > 0 && (
          <Text
            color="$sub"
            overflowWrap="anywhere"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {`대상: ${m.targets.join(', ')}`}
          </Text>
        )}
      </VStack>
    </Flex>
  )
}
