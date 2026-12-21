'use client'

import { Center, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

/**
 * 알림 기록을 못 불러왔을 때 (SCR-06-4 11:14498): the rest of the page stays; [다시 시도]
 * asks the server again without leaving it.
 */
export function DeliveriesFailed() {
  const router = useRouter()
  const [pending, start] = useTransition()
  function retry() {
    start(() => router.refresh())
  }
  return (
    <VStack alignItems="center" gap="16px" px="24px" py="56px" role="alert">
      <Center bg="$subtle" borderRadius="28px" boxSize="56px">
        <Icon bg="$statusDownFg" name="warning-circle" size="28px" />
      </Center>
      <VStack alignItems="center" gap="6px">
        <Text
          color="$title"
          typography="devup24Heading16SemiBold"
          wordBreak="keep-all"
        >
          알림 기록을 불러오지 못했습니다
        </Text>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          장애 정보와 확인 기록은 그대로입니다. 이 칸만 다시 불러옵니다.
        </Text>
      </VStack>
      <Button
        disabled={pending}
        icon="arrow-clockwise"
        onClick={retry}
        variant="secondary"
      >
        {pending ? '불러오는 중…' : '다시 시도'}
      </Button>
    </VStack>
  )
}
