'use client'

import { Box, Flex, Text } from '@devup-ui/react'
import { use } from 'react'

import { LiveContext } from './live-context'

/** 실시간 표시 (Header 4:1122): 실시간 while connected, 연결 끊김 (11:5524) otherwise. */
export function LiveBadge() {
  const online = use(LiveContext)?.online ?? true
  return (
    <Flex
      alignItems="center"
      bg={online ? '$statusUpBg' : '$muted'}
      borderRadius="999px"
      gap="6px"
      px="10px"
      py="4px"
    >
      <Box
        bg={online ? '$statusUpBar' : '$sub'}
        borderRadius="50%"
        boxSize="8px"
      />
      <Text
        color={online ? '$statusUpFg' : '$sub'}
        typography="devup24Caption12SemiBold"
        whiteSpace="pre"
      >
        {online ? '실시간' : '연결 끊김'}
      </Text>
    </Flex>
  )
}
