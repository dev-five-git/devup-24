import { Center, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

/** A card of 시작하기, with the number of its step (14 99:23186), or of 공통 규칙 (14-2 99:41615). */
export function DocCard({
  id,
  title,
  step,
  children,
}: {
  /** For a # link to it. */
  id?: string
  title: string
  step?: number
  children: ReactNode
}) {
  return (
    <VStack
      as="section"
      bg="$surface"
      border="solid 1px $borderDefault"
      borderRadius="12px"
      gap="16px"
      id={id}
      p={['16px', null, '24px']}
      scrollMarginTop="16px"
    >
      <Flex alignItems="center" gap="10px">
        {step && (
          <Center
            aria-hidden
            bg="$primarySubtle"
            borderRadius="14px"
            boxSize="28px"
            flexShrink="0"
          >
            <Text color="$primary" typography="devup24Body14SemiBold">
              {step}
            </Text>
          </Center>
        )}
        <Text
          as="h3"
          color="$title"
          m="0"
          typography="devup24Heading16SemiBold"
          wordBreak="keep-all"
        >
          {title}
        </Text>
      </Flex>
      {children}
    </VStack>
  )
}
