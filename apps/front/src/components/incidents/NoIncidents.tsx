import { Center, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

/** 고른 기간에 장애가 없을 때 (SCR-06-3 11:14025): good news, so the mark is green (명세 11:14783). */
export function NoIncidents() {
  return (
    <VStack alignItems="center" gap="16px" px="24px" py="56px">
      <Center bg="$subtle" borderRadius="28px" boxSize="56px">
        <Icon bg="$statusUpFg" name="check-circle" size="28px" />
      </Center>
      <VStack alignItems="center" gap="6px">
        <Text
          color="$title"
          typography="devup24Heading16SemiBold"
          wordBreak="keep-all"
        >
          이 기간에는 장애가 없었습니다
        </Text>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          기간을 늘리거나 다른 조건을 골라 보세요.
        </Text>
      </VStack>
    </VStack>
  )
}
