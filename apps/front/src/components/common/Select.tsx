import { Box, Flex } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Icon } from './Icon'

export interface SelectProps extends Omit<
  ComponentProps<'select'>,
  'color' | 'size' | 'width'
> {
  w?: string
  /** Error: a red 2px border that stays while focused (D2 Text Field 설명, 05-6). */
  invalid?: boolean
  /** 44 under 768, where a finger picks it. */
  tall?: boolean
  /** Nothing is chosen yet: what it asks for is as light as a placeholder (12-2-2). */
  empty?: boolean
}

/** Select (Figma 4:864). Native select; states: focus (focus-within), disabled, error. */
export function Select({
  w = '200px',
  invalid = false,
  tall = false,
  empty = false,
  children,
  ...props
}: SelectProps) {
  return (
    <Flex
      _focusWithin={{
        border: invalid ? 'solid 2px $statusDownFg' : 'solid 2px $ring',
      }}
      alignItems="center"
      bg="$surface"
      border={invalid ? 'solid 2px $statusDownFg' : 'solid 1px $strong'}
      borderRadius="8px"
      flexShrink="0"
      h={tall ? ['44px', null, '40px'] : '40px'}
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
        aria-invalid={invalid ? true : undefined}
        as="select"
        bg="transparent"
        border="none"
        color={empty ? '$sub' : '$title'}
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
