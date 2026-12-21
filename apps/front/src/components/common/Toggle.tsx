import { Box } from '@devup-ui/react'
import type { ComponentProps } from 'react'

export type ToggleProps = Omit<
  ComponentProps<'input'>,
  'color' | 'size' | 'type' | 'width'
>

/** Toggle (Figma 4:879). Native checkbox; give it a label via aria-label or <label>. */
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
      _checked={{ bg: '$primary', _before: { left: '18px' } }}
      _disabled={{ cursor: 'not-allowed' }}
      _focusVisible={{
        boxShadow: '0 0 0 2px #FFF, 0 0 0 4px #552AFF',
        outline: 'none',
      }}
      appearance="none"
      as="input"
      bg="$strong"
      borderRadius="999px"
      cursor="pointer"
      flexShrink="0"
      h="20px"
      m="0"
      pos="relative"
      type="checkbox"
      w="36px"
      {...props}
    />
  )
}
