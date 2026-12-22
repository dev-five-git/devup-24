import { Box, Center, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon, type IconName } from '@/components/common/Icon'

import { PublicFooter } from './PublicFooter'

/**
 * A public page with nothing to show but why (09-6-2 11:22843, 09-6-3 39:40009): no customer is
 * known here, so only the Devup24 line stays at the bottom, without a logo or 문의처.
 */
export function PublicMessage({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName
  title: string
  /** Line breaks are kept. */
  text: string
  children?: ReactNode
}) {
  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh">
      <Box flex="1" w="1px" />
      <VStack alignItems="center" as="main" gap="16px" px="16px">
        <Center bg="$muted" borderRadius="32px" boxSize="64px">
          <Icon bg="$sub" name={icon} size="32px" />
        </Center>
        <Text
          as="h1"
          color="$title"
          m="0"
          textAlign="center"
          typography="devup24StatusHeadline"
          wordBreak="keep-all"
        >
          {title}
        </Text>
        <Text
          color="$sub"
          textAlign="center"
          typography="devup24Body16Regular"
          whiteSpace="pre-line"
          wordBreak="keep-all"
        >
          {text}
        </Text>
        {children}
      </VStack>
      <Box flex="1" w="1px" />
      <PublicFooter />
    </VStack>
  )
}
