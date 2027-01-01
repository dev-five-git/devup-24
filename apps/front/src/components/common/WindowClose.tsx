import { Center } from '@devup-ui/react'

import { Icon } from './Icon'

/** ✕ of a window. Dim while something is sent: nothing closes the window then. */
export function WindowClose({
  disabled = false,
  onClick,
  sheet = false,
  touch = false,
}: {
  disabled?: boolean
  onClick: () => void
  /** A sheet under 768 has a handle in its place. */
  sheet?: boolean
  /** 44px up to the PC breakpoint. */
  touch?: boolean
}) {
  return (
    <Center
      _active={{ bg: '$pressed' }}
      _disabled={{ bg: 'transparent', cursor: 'not-allowed' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      _hover={{ bg: '$muted' }}
      appearance="none"
      aria-label="닫기"
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      boxSize={touch ? ['44px', null, null, '36px'] : '36px'}
      cursor="pointer"
      disabled={disabled}
      display={sheet ? ['none', null, 'flex'] : undefined}
      flexShrink="0"
      onClick={onClick}
      p="0"
      type="button"
    >
      <Icon bg={disabled ? '$disabled' : '$sub'} name="x" size="20px" />
    </Center>
  )
}
