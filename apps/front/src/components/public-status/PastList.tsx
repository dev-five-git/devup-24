'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { type ReactNode, useState } from 'react'

import { Icon } from '@/components/common/Icon'

/**
 * 지난 장애 and 지난 점검 (4:2825, 09-8 66:59464): what is over, newest first, the first few of
 * them until the rest are asked for.
 */
export function PastList({
  id,
  title,
  first,
  more,
  children,
}: {
  id: string
  title: string
  /** Lines before the button. */
  first: number
  /** The button: '지난 90일 장애 모두 보기'. */
  more: string
  /** PastRow. */
  children: ReactNode[]
}) {
  const [all, setAll] = useState(false)
  return (
    <VStack aria-labelledby={id} as="section" gap="12px">
      <Text
        as="h2"
        color="$title"
        id={id}
        m="0"
        typography="devup24Heading16SemiBold"
        whiteSpace="pre"
      >
        {title}
      </Text>
      <VStack
        as="ul"
        bg="$surface"
        border="solid 1px $borderDefault"
        borderRadius="16px"
        listStyle="none"
        m="0"
        overflow="hidden"
        p="0"
      >
        {all ? children : children.slice(0, first)}
      </VStack>
      {!all && children.length > first && (
        <Flex
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
          _hover={{ color: '$linkHover' }}
          alignItems="center"
          alignSelf="flex-start"
          appearance="none"
          as="button"
          bg="transparent"
          border="none"
          borderRadius="4px"
          color="$link"
          cursor="pointer"
          gap="2px"
          h="44px"
          onClick={() => setAll(true)}
          p="0"
          type="button"
        >
          <Text typography="devup24Body14SemiBold" whiteSpace="pre">
            {more}
          </Text>
          {/* Opens below on the same screen: ⌄, like [확인 기록 더 보기] (04-M). */}
          <Icon bg="$link" name="caret-down" size="16px" />
        </Flex>
      )}
    </VStack>
  )
}
