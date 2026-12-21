import { Box, Center, Flex, Text } from '@devup-ui/react'
import type { ComponentProps, ReactNode } from 'react'

import { Icon } from './Icon'

export interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'type' | 'width'
> {
  label: ReactNode
}

/** Checkbox (Figma 4:874). Native checkbox; states: checked, focus-visible, disabled. */
export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <Flex
      alignItems="center"
      as="label"
      cursor="pointer"
      gap="8px"
      h="40px"
      selectors={{ '&:has(input:disabled)': { cursor: 'not-allowed' } }}
    >
      <Center boxSize="20px" flexShrink="0" pos="relative">
        <Box
          _checked={{ bg: '$primary', border: 'none' }}
          _focusVisible={{
            boxShadow: '0 0 0 2px #FFF, 0 0 0 4px #552AFF',
            outline: 'none',
          }}
          appearance="none"
          as="input"
          bg="$surface"
          border="solid 1.5px $strong"
          borderRadius="4px"
          boxSize="20px"
          cursor="inherit"
          m="0"
          type="checkbox"
          {...props}
        />
        <Center
          inset="0"
          opacity="0"
          pointerEvents="none"
          pos="absolute"
          selectors={{ 'input:checked + &': { opacity: '1' } }}
        >
          <Icon bg="#FFF" name="check-bold" size="14px" />
        </Center>
      </Center>
      <Text
        color="$title"
        overflowWrap="break-word"
        typography="devup24Body14Regular"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {label}
      </Text>
    </Flex>
  )
}
