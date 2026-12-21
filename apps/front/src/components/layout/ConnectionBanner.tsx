'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { use } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

import { LiveContext } from './live-context'

/** 띠 (Figma 11:6292): SCR-03-7 화면과 서버 연결이 끊겼을 때. */
export function ConnectionBanner() {
  const live = use(LiveContext)
  if (!live || live.online) return null
  const { lastUpdate, reconnect } = live
  return (
    <Flex
      alignItems="center"
      bg="$subtle"
      border="solid 1px $strong"
      borderRadius="8px"
      gap="12px"
      px="16px"
      py="12px"
      role="alert"
      w="100%"
    >
      <Icon bg="$sub" name="wifi-slash" size="20px" />
      <VStack flex="1" gap="2px">
        <Text
          color="$title"
          typography="devup24Body14SemiBold"
          wordBreak="keep-all"
        >
          연결이 끊겼습니다. 다시 연결하는 중입니다.
        </Text>
        <Text
          color="$textDefault"
          typography="devup24Body14Regular"
          wordBreak="keep-all"
        >
          {`마지막 갱신 ${lastUpdate} · 30초마다 저절로 다시 연결합니다.`}
        </Text>
      </VStack>
      <Button
        icon="arrow-clockwise"
        onClick={reconnect}
        size="sm"
        variant="secondary"
      >
        지금 다시 연결
      </Button>
    </Flex>
  )
}
