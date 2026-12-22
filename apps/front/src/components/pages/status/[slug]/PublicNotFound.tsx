import { Box, Center, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { PublicFooter } from '@/components/public-status/PublicFooter'

/**
 * 없는 주소 (09-6-2 11:22843): no customer is known here, so only the Devup24 line stays
 * at the bottom, without a logo or 문의처.
 */
export function PublicNotFound() {
  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh">
      <Box flex="1" w="1px" />
      <VStack alignItems="center" as="main" gap="16px" px="16px">
        <Center bg="$muted" borderRadius="32px" boxSize="64px">
          <Icon bg="$sub" name="magnifying-glass" size="32px" />
        </Center>
        <Text
          as="h1"
          color="$title"
          m="0"
          textAlign="center"
          typography="devup24StatusHeadline"
          wordBreak="keep-all"
        >
          상태 페이지를 찾을 수 없습니다
        </Text>
        <Text
          color="$sub"
          textAlign="center"
          typography="devup24Body16Regular"
          wordBreak="keep-all"
        >
          주소를 다시 확인해 주세요.
        </Text>
      </VStack>
      <Box flex="1" w="1px" />
      <PublicFooter />
    </VStack>
  )
}
