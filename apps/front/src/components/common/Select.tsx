import { Box, Flex } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export interface SelectProps extends Omit<
  ComponentProps<'select'>,
  'color' | 'size' | 'width'
> {
  w?: string
}

/** Select (Figma 4:864). Native select; states: focus (focus-within), disabled. */
export function Select({ w = '200px', children, ...props }: SelectProps) {
  return (
    <Flex
      _focusWithin={{ border: 'solid 2px $ring' }}
      alignItems="center"
      bg="$surface"
      border="solid 1px $strong"
      borderRadius="8px"
      flexShrink="0"
      h="40px"
      maxW="100%"
      pos="relative"
      selectors={{ '&:has(select:disabled)': { bg: '$muted' } }}
      transition="160ms ease-out"
      transitionProperty="background,border"
      w={w}
    >
      <Box
        _disabled={{ color: '$disabled', cursor: 'not-allowed' }}
        appearance="none"
        as="select"
        bg="transparent"
        border="none"
        color="$title"
        cursor="pointer"
        flex="1"
        h="100%"
        minW="0"
        outline="none"
        overflow="hidden"
        pl="12px"
        pr="34px"
        textOverflow="ellipsis"
        typography="devup24Body14Regular"
        whiteSpace="nowrap"
        {...props}
      >
        {children}
      </Box>
      <Box pointerEvents="none" pos="absolute" right="10px">
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Box>
    </Flex>
  )
}
