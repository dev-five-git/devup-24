'use client'

import { Box, Center, Flex } from '@devup-ui/react'
import { useRef } from 'react'

import { Icon } from '@/components/common/Icon'

/**
 * 고객 이름으로 찾기 (03-6-5 39:35266): above a list of customers too long to look through. Its ✕
 * (03-6-6) stands for the browser's own, which differs from one to the next.
 */
export function CustomerSearch({
  words,
  onSearch,
}: {
  words: string
  onSearch: (words: string) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  function clear() {
    onSearch('')
    field.current?.focus()
  }
  return (
    <Flex
      _focusWithin={{ border: 'solid 2px $ring', px: '11px' }}
      alignItems="center"
      bg="$surface"
      border="solid 1px $strong"
      borderRadius="8px"
      flexShrink="0"
      gap="8px"
      h={['48px', null, '40px']}
      px="12px"
    >
      <Icon bg="$sub" name="magnifying-glass" size="20px" />
      <Box
        ref={field}
        _placeholder={{ color: '$sub' }}
        appearance="none"
        aria-label="고객 이름으로 찾기"
        as="input"
        bg="transparent"
        border="none"
        color="$title"
        flex="1"
        h="100%"
        minW="0"
        onChange={(event) => onSearch(event.currentTarget.value)}
        outline="none"
        p="0"
        placeholder="고객 이름으로 찾기"
        selectors={{ '&::-webkit-search-cancel-button': { display: 'none' } }}
        type="search"
        typography="devup24Body14Regular"
        value={words}
      />
      {words && (
        <Center
          _focusVisible={{ outline: '2px solid $ring' }}
          _hover={{ bg: '$muted' }}
          appearance="none"
          aria-label="찾는 이름 지우기"
          as="button"
          bg="transparent"
          border="none"
          borderRadius="4px"
          boxSize="24px"
          cursor="pointer"
          flexShrink="0"
          mr="-4px"
          onClick={clear}
          p="0"
          type="button"
        >
          <Icon bg="$sub" name="x" size="16px" />
        </Center>
      )}
    </Flex>
  )
}
