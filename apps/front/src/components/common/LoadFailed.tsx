'use client'

import { Center, Text, VStack } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { Button } from './Button'
import { Icon } from './Icon'

/**
 * 불러오기 실패 블록 (SCR-06-4 11:14498): what could not be loaded and [다시 시도], which asks
 * the server again without leaving the page; the rest of the page stays.
 */
export function LoadFailed({
  title,
  description,
}: {
  title: string
  description: string
}) {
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
          {title}
        </Text>
        <Text
          color="$sub"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {description}
        </Text>
      </VStack>
      <Button
        aria-busy={pending}
        disabled={pending}
        icon="arrow-clockwise"
        onClick={retry}
        tall="touch"
        variant="secondary"
      >
        {pending ? '불러오는 중…' : '다시 시도'}
      </Button>
    </VStack>
  )
}
