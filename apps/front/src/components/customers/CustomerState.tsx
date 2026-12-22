import { Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 지금 상태 of a customer (03-5 31:44046): '장애 N' in red, else 정상. */
export function CustomerState({ down }: { down: number }) {
  const bad = down > 0
  return (
    <Flex
      alignItems="center"
      bg={bad ? '$statusDownBg' : '$statusUpBg'}
      borderRadius="12px"
      flexShrink="0"
      gap="4px"
      h="24px"
      pl="6px"
      pr="10px"
      py="2px"
    >
      <Icon
        bg={bad ? '$statusDownFg' : '$statusUpFg'}
        name={bad ? 'x-circle-fill' : 'check-circle-fill'}
        size="16px"
      />
      <Text
        color={bad ? '$statusDownFg' : '$statusUpFg'}
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {bad ? `장애 ${down}` : '정상'}
      </Text>
    </Flex>
  )
}
