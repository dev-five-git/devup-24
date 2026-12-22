import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { PAGE_STATE, type PageState } from '@/lib/page-state'

/**
 * 지금 상태 (SCR-08 11:17361): 정상 · 일부 장애 · 장애 · 점검 중. The colours are written in
 * place: devup-ui turns `$token` into its colour only in literals, not through a variable.
 */
export function PageStateBadge({ state }: { state: PageState }) {
  const { label, tone } = PAGE_STATE[state]
  const fg = {
    down: '$statusDownFg',
    maintenance: '$statusMaintenanceFg',
    paused: '$statusPausedFg',
    up: '$statusUpFg',
  }[tone]
  return (
    <Flex
      alignItems="center"
      bg={
        {
          down: '$statusDownBg',
          maintenance: '$statusMaintenanceBg',
          paused: '$statusPausedBg',
          up: '$statusUpBg',
        }[tone]
      }
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl="6px"
      pr="10px"
      py="2px"
      w="fit-content"
    >
      <Icon
        bg={fg}
        name={
          (
            {
              down: 'x-circle-fill',
              maintenance: 'wrench-fill',
              paused: 'pause-circle-fill',
              up: 'check-circle-fill',
            } as const
          )[tone]
        }
        size="16px"
      />
      <Text
        color={
          {
            down: '$statusDownFg',
            maintenance: '$statusMaintenanceFg',
            paused: '$statusPausedFg',
            up: '$statusUpFg',
          }[tone]
        }
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {label}
      </Text>
    </Flex>
  )
}
