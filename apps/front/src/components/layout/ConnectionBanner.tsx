'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { use } from 'react'

import { Button } from '@/components/common/Button'
import { Icon } from '@/components/common/Icon'

import { DISCONNECTED, LiveContext } from './live-context'

/**
 * 띠 (Figma 11:6292): SCR-03-7 화면과 서버 연결이 끊겼을 때. Mobile 360 (03-7-M 20:12743):
 * [지금 다시 연결] sits under the text across the banner, 44px tall.
 */
export function ConnectionBanner() {
  const live = use(LiveContext)
  if (!live || live.online) return null
  const { connecting, lastUpdate, reconnect } = live
  return (
    <Flex
      alignItems={['stretch', null, null, null, 'center']}
      bg="$subtle"
      border="solid 1px $strong"
      borderRadius="8px"
      flexDirection={['column', null, null, null, 'row']}
      gap="12px"
      px="16px"
      py={['16px', null, null, null, '12px']}
      w="100%"
    >
      <Flex
        alignItems={['flex-start', null, null, null, 'center']}
        flex="1"
        gap={['10px', null, null, null, '12px']}
      >
        <Icon bg="$sub" name="wifi-slash" size="20px" />
        <VStack flex="1" gap="2px">
          <Text
            color="$title"
            typography="devup24Body14SemiBold"
            wordBreak="keep-all"
          >
            {DISCONNECTED}
          </Text>
          <Text
            color="$textDefault"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {`마지막 갱신 ${lastUpdate} · 30초마다 저절로 다시 연결합니다.`}
          </Text>
        </VStack>
      </Flex>
      <Button
        disabled={connecting}
        icon="arrow-clockwise"
        onClick={reconnect}
        size="sm"
        touch
        variant="secondary"
      >
        {connecting ? '연결하는 중…' : '지금 다시 연결'}
      </Button>
    </Flex>
  )
}
