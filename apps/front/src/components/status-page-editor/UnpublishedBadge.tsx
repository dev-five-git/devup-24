import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 게시 안 함: its address is none to everybody (08-8-2 100:42635, 08-9 100:43117). */
export function UnpublishedBadge() {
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
      <Icon bg="$textDefault" name="eye-slash" size="14px" />
      <Text
        color="$textDefault"
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        게시 안 함
      </Text>
    </Flex>
  )
}
