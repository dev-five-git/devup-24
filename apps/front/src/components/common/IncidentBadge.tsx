import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 진행 중 / 끝남 (SCR-06 11:13639): red while the outage lasts, grey once it ended. */
export function IncidentBadge({ open }: { open: boolean }) {
  return (
    <Flex
      alignItems="center"
      bg={open ? '$statusDownBg' : '$muted'}
      borderRadius="12px"
      gap="4px"
      h="24px"
      pl="6px"
      pr="10px"
      py="2px"
      w="fit-content"
    >
      <Icon
        bg={open ? '$statusDownFg' : '$textDefault'}
        name={open ? 'x-circle-fill' : 'check-circle'}
        size="16px"
      />
      <Text
        color={open ? '$statusDownFg' : '$textDefault'}
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {open ? '진행 중' : '끝남'}
      </Text>
    </Flex>
  )
}
