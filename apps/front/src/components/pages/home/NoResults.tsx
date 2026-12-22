import { Center, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

/** 결과 없음 (Figma 11:3768): no monitor matches the search or filters. */
export function NoResults() {
  return (
    <VStack alignItems="center" gap="16px" px="24px" py="56px" w="100%">
      <Center bg="$subtle" borderRadius="28px" boxSize="56px">
        <Icon bg="$sub" name="magnifying-glass" size="28px" />
      </Center>
      <VStack alignItems="center" gap="6px">
        <Text
          color="$title"
          typography="devup24Heading16SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          조건에 맞는 감시 대상이 없습니다
        </Text>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          검색어를 바꾸거나 필터를 지워 보세요.
        </Text>
      </VStack>
      <Button href="/" variant="secondary">
        필터 지우기
      </Button>
    </VStack>
  )
}
