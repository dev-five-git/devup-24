import { Box, Flex, Text } from '@devup-ui/react'
import type { ComponentProps } from 'react'

/** Radio (D2 Radio): the whole 40 line is pressed; chosen, a purple ring with a dot. */
export function Radio({
  label,
  ...props
}: Omit<ComponentProps<'input'>, 'color' | 'size' | 'type' | 'width'> & {
  label: string
}) {
  return (
    <Flex
      alignItems="center"
      as="label"
      color="$title"
      cursor="pointer"
      gap="8px"
      minH="40px"
      selectors={{
        '&:has(input:disabled)': { color: '$disabled', cursor: 'not-allowed' },
        '&:hover input:not(:disabled):not(:checked)': {
          border: 'solid 1.5px $primary',
        },
      }}
    >
      <Box
        _checked={{
          bg: '$primary',
          border: 'solid 2px $primary',
          boxShadow: 'inset 0 0 0 3px var(--surface)',
        }}
        _disabled={{ bg: '$muted', border: 'solid 1.5px $borderDefault' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        appearance="none"
        as="input"
        bg="$surface"
        border="solid 1.5px $strong"
        borderRadius="50%"
        boxSize="20px"
        cursor="inherit"
        flexShrink="0"
        m="0"
        type="radio"
        {...props}
      />
      <Text typography="devup24Body14Regular" whiteSpace="pre">
        {label}
      </Text>
    </Flex>
  )
}
