import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from '@/components/common/Icon'
import { withBase } from '@/lib/base-path'

import { version } from '../../../package.json'

/**
 * Card page of /setup and /login (SCR-01, SCR-02 PC 1440 / Mobile 360):
 * logo card on the canvas, version and language in the footer.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <VStack
      alignItems="center"
      bg="$canvas"
      minH="100dvh"
      pt={['32px', null, null, null, 'initial']}
      px={['16px', null, null, null, 'initial']}
    >
      <Box display={['none', null, null, null, 'block']} flex="1" w="1px" />
      <VStack
        as="main"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="16px"
        gap="24px"
        p={['24px', null, null, null, '40px']}
        w={['100%', null, null, null, '440px']}
      >
        <Image
          alignSelf="flex-start"
          alt="Devup24"
          h="32px"
          src={withBase('/brand/devup24-logo.svg')}
          w="152.8px"
        />
        {children}
      </VStack>
      <Box display={[null, null, null, null, 'none']} flex="1" w="1px" />
      <Box display={['none', null, null, null, 'block']} flex="1" w="1px" />
      <Flex
        alignItems="center"
        as="footer"
        h="64px"
        px={[null, null, null, null, '32px']}
        w="100%"
      >
        <Text
          color="$sub"
          overflowWrap="break-word"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          {`v${version} · 오픈소스`}
        </Text>
        <Box flex="1" h="1px" />
        <Flex
          alignItems="center"
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          color="$textDefault"
          gap="6px"
          h={['44px', null, null, null, '36px']}
          px="12px"
        >
          <Icon bg="$sub" name="translate" size="16px" />
          <Text typography="devup24Body14Medium" whiteSpace="pre">
            한국어
          </Text>
          <Icon bg="$sub" name="caret-down" size="16px" />
        </Flex>
      </Flex>
    </VStack>
  )
}
