import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 비공개: opens only with its password (08-7 72:62725). */
export function PrivateBadge() {
  return (
    <Flex
      alignItems="center"
      bg="$muted"
      borderRadius="12px"
      flexShrink="0"
      gap="4px"
      h="24px"
      pl="8px"
      pr="10px"
      w="fit-content"
    >
      <Icon bg="$textDefault" name="lock-simple" size="14px" />
      <Text
        color="$textDefault"
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        비공개
      </Text>
    </Flex>
  )
}
