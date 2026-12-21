import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { PAGE_STATE, type PageState } from '@/lib/status-pages'

const TONE = {
  down: { bg: '$statusDownBg', fg: '$statusDownFg', icon: 'x-circle-fill' },
  maintenance: {
    bg: '$statusMaintenanceBg',
    fg: '$statusMaintenanceFg',
    icon: 'wrench-fill',
  },
  up: { bg: '$statusUpBg', fg: '$statusUpFg', icon: 'check-circle-fill' },
} as const

/** 지금 상태 (SCR-08 11:17361): 정상 · 일부 장애 · 장애 · 점검 중. */
export function PageStateBadge({ state }: { state: PageState }) {
  const { label, tone } = PAGE_STATE[state]
  const t = TONE[tone]
  return (
    <Flex
      alignItems="center"
      bg={t.bg}
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl="6px"
      pr="10px"
      py="2px"
      w="fit-content"
    >
      <Icon bg={t.fg} name={t.icon} size="16px" />
      <Text color={t.fg} typography="devup24Caption12SemiBold" whiteSpace="pre">
        {label}
      </Text>
    </Flex>
  )
}
