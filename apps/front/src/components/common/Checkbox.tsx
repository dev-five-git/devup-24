import { Box, Center, Flex, Text } from '@devup-ui/react'
import type { ComponentProps, ReactNode } from 'react'

import { Icon } from './Icon'

export interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'type' | 'width'
> {
  label: ReactNode
}

/** Checkbox (Figma 4:874). Native checkbox; states: checked, hover (whole label), focus-visible, disabled. */
export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <Flex
      alignItems="center"
      as="label"
      color="$title"
      cursor="pointer"
      gap="8px"
      h="40px"
      selectors={{
        '&:has(input:disabled)': { color: '$disabled', cursor: 'not-allowed' },
        '&:hover input:not(:disabled):not(:checked)': {
          border: 'solid 1.5px $primary',
        },
        '&:hover input:checked:not(:disabled)': { bg: '$primaryHover' },
      }}
    >
      <Center boxSize="20px" flexShrink="0" pos="relative">
        <Box
          _checked={{
            _disabled: { bg: '$disabled' },
            bg: '$primary',
            border: 'none',
          }}
          _disabled={{ bg: '$muted', border: 'solid 1.5px $borderDefault' }}
          _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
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
