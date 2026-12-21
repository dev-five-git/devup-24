import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { PAGE_STATE, type PageState } from '@/lib/status-pages'

/** A service's state on the public page (4:2825): 정상 · 장애 · 점검 중, colour + icon + words. */
export function PublicStateBadge({ state }: { state: PageState }) {
  const t = PAGE_STATE[state].tone
  return (
    <Flex
      alignItems="center"
      bg={
        {
          down: '$statusDownBg',
          maintenance: '$statusMaintenanceBg',
          up: '$statusUpBg',
        }[t]
      }
      borderRadius="999px"
      flexShrink="0"
      gap="4px"
      pl="10px"
      pr="12px"
      py="4px"
    >
      <Icon
        bg={
          {
            down: '$statusDownFg',
            maintenance: '$statusMaintenanceFg',
            up: '$statusUpFg',
          }[t]
        }
        name={
          (
            {
              down: 'x-circle-fill',
              maintenance: 'wrench-fill',
              up: 'check-circle-fill',
            } as const
          )[t]
        }
        size="16px"
      />
      <Text
        color={
          {
            down: '$statusDownFg',
            maintenance: '$statusMaintenanceFg',
            up: '$statusUpFg',
          }[t]
        }
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {PAGE_STATE[state].label}
      </Text>
    </Flex>
  )
}
