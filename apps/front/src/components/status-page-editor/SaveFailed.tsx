import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 저장 실패 of 08-2 (명세 11:20658): the public page is as before; what was typed stays. */
export function SaveFailed({ message }: { message: string }) {
  return (
    <Flex
      alignItems="center"
      bg="$statusDownBg"
      border="solid 1px $statusDownFg"
      borderRadius="8px"
      gap="12px"
      px="16px"
      py="12px"
      role="alert"
    >
      <Icon bg="$statusDownFg" name="warning-circle-fill" size="20px" />
      <VStack flex="1" gap="2px">
        <Text color="$statusDownFg" typography="devup24Body14SemiBold">
          저장하지 못했습니다
        </Text>
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {`${message} 공개 화면은 이전 내용 그대로입니다.`}
        </Text>
      </VStack>
    </Flex>
  )
}
