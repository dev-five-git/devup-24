import { Flex, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 최신 상태 못 불러옴 (09-6 11:22129): the last answer stays below this line. */
export function StaleBanner({ updated }: { updated: string }) {
  return (
    <Flex
      alignItems="center"
      as="output"
      bg="$statusPendingBg"
      border="solid 1px $statusPendingFg"
      borderRadius="8px"
      gap="12px"
      px="16px"
      py="12px"
    >
      <Icon bg="$statusPendingFg" name="warning-fill" size="20px" />
      <VStack flex="1" gap="2px">
        <Text
          color="$statusPendingFg"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          최신 상태를 불러오지 못했습니다
        </Text>
        <Text
          color="$textDefault"
          overflowWrap="break-word"
          textWrap="pretty"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {`${updated} · 1분마다 다시 시도합니다. 아래는 마지막으로 받은 내용입니다.`}
        </Text>
      </VStack>
    </Flex>
  )
}
