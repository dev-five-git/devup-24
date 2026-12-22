import { Box, Center, Flex, Text } from '@devup-ui/react'
import type { ComponentProps, ReactNode } from 'react'

import { Icon } from './Icon'
import { VisuallyHidden } from './VisuallyHidden'

export interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'type' | 'width'
> {
  label: ReactNode
  /**
   * Table rows: the label is read by screen readers but not shown (SCR-03-9 선택 칸), and the
   * whole kept cell around it is pressed and hovered as the checkbox (명세 42:42658).
   */
  hideLabel?: boolean
}

/**
 * Checkbox (Figma 4:874). Native checkbox; states: checked, indeterminate (11:3828),
 * hover (whole label), focus-visible, disabled. A long label wraps beside the box, which stays on
 * its first line (07-3-M).
 */
export function Checkbox({
  label,
  hideLabel = false,
  ...props
}: CheckboxProps) {
  const box = (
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
        selectors={{ '&:indeterminate': { bg: '$primary', border: 'none' } }}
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
      <Center
        inset="0"
        opacity="0"
        pointerEvents="none"
        pos="absolute"
        selectors={{ 'input:indeterminate ~ &': { opacity: '1' } }}
      >
        <Box bg="#FFF" borderRadius="1px" h="2px" w="10px" />
      </Center>
    </Center>
  )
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
        '&:hover input:checked:not(:disabled)': { bg: '$primaryHover' },
      }}
    >
      {hideLabel ? (
        <>
          {box}
          <VisuallyHidden>{label}</VisuallyHidden>
          {/* Part of the label, over all of its positioned cell (TableScroll keeps it in place). */}
          <Box aria-hidden inset="0" pos="absolute" />
        </>
      ) : (
        <Flex alignItems="flex-start" gap="8px" minW="0">
          {box}
          <Text
            minW="0"
            overflowWrap="break-word"
            textWrap="pretty"
            typography="devup24Body14Regular"
            whiteSpace="pre-wrap"
            wordBreak="keep-all"
          >
            {label}
          </Text>
        </Flex>
      )}
    </Flex>
  )
}
