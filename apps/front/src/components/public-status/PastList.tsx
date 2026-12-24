'use client'

import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { type CSSProperties, type ReactNode, useState } from 'react'

import { Icon } from '@/components/common/Icon'

/** The button is gone once pressed: the focus goes to the first line it brought. */
function focusFirst(added: HTMLElement | null) {
  added?.querySelector('button')?.focus({ preventScroll: true })
}

/**
 * 지난 장애 and 지난 점검 (4:2825, 09-8 66:59464): what is over, newest first, the first few of
 * them until the rest are asked for. In a 정적 상태 페이지 (`copy`) the rest is a <details> under
 * the box, which joins it once open.
 */
export function PastList({
  id,
  title,
  first,
  more,
  copy = false,
  children,
}: {
  id: string
  title: string
  /** Lines before the button. */
  first: number
  /** The button: '지난 90일 장애 모두 보기'. */
  more: string
  copy?: boolean
  /** PastRow. */
  children: ReactNode[]
}) {
  const [all, setAll] = useState(false)
  const words = (
    <>
      <Text typography="devup24Body14SemiBold" whiteSpace="pre">
        {more}
      </Text>
      {/* Opens below on the same screen: ⌄, like [확인 기록 더 보기] (04-M). */}
      <Icon bg="$link" name="caret-down" size="16px" />
    </>
  )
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
        selectors={{
          '&:has(+ details[open])': {
            borderBottom: 'none',
            borderBottomRadius: '0',
            mb: '-12px',
          },
        }}
      >
        {children.slice(0, first)}
        {/* The rest opens downward as one block; the lines already there stay put. */}
        {all && (
          <Box
            ref={focusFirst}
            as="li"
            borderTop="solid 1px $borderDefault"
            data-motion="grow"
            // The button's 44 and the 12 above it.
            style={{ '--grow-from': '56px' } as CSSProperties}
          >
            <VStack as="ul" listStyle="none" m="0" p="0">
              {children.slice(first)}
            </VStack>
          </Box>
        )}
      </VStack>
      {copy && children.length > first && (
        <details>
          <Flex
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            _hover={{ color: '$linkHover' }}
            alignItems="center"
            as="summary"
            borderRadius="4px"
            color="$link"
            cursor="pointer"
            gap="2px"
            h="44px"
            selectors={{
              '&::-webkit-details-marker': { display: 'none' },
              // Gone once pressed, as the button is.
              'details[open] > &': { display: 'none' },
            }}
            w="fit-content"
          >
            {words}
          </Flex>
          <VStack
            as="ul"
            bg="$surface"
            border="solid 1px $borderDefault"
            borderBottomRadius="16px"
            listStyle="none"
            m="0"
            overflow="hidden"
            p="0"
          >
            {children.slice(first)}
          </VStack>
        </details>
      )}
      {!copy && !all && children.length > first && (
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
          {words}
        </Flex>
      )}
    </VStack>
  )
}
