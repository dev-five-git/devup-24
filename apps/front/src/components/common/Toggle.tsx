import { Box } from '@devup-ui/react'
import type { ComponentProps } from 'react'

export type ToggleProps = Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'type' | 'width'
>

/** Toggle (Figma 4:879). Native checkbox; states: on, hover, focus-visible, disabled. Label it with aria-label or <label>. */
export function Toggle(props: ToggleProps) {
  return (
    <Box
      _before={{
        bg: '#FFF',
        borderRadius: '50%',
        boxSize: '16px',
        content: '""',
        left: '2px',
        pos: 'absolute',
        top: '2px',
      }}
      _checked={{
        _before: { left: '18px' },
        _disabled: { bg: '$disabled' },
        bg: '$primary',
      }}
      _disabled={{ bg: '$borderDefault', cursor: 'not-allowed' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      appearance="none"
      as="input"
      bg="$strong"
      borderRadius="999px"
      cursor="pointer"
      flexShrink="0"
      h="20px"
      m="0"
      pos="relative"
      selectors={{
        '&:hover:not(:disabled)': { bg: '$sub' },
        '&:checked:hover:not(:disabled)': { bg: '$primaryHover' },
      }}
      type="checkbox"
      w="36px"
      {...props}
    />
  )
}
