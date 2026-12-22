import { Center, Text } from '@devup-ui/react'

import { Icon, type IconName } from './Icon'

/**
 * A small ghost Button that cannot be pressed for a reason the screen gives: greyed out and does
 * nothing, but unlike a disabled one the keyboard gets to it and a screen reader reads why
 * (검수 14:36).
 */
export function OffButton({
  icon,
  label,
  why,
  children,
}: {
  icon: IconName
  /** With the row's name, e.g. '가나다 복지관 삭제'. */
  label: string
  /** The id of the text that says why. */
  why: string
  children: string
}) {
  return (
    <Center
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      appearance="none"
      aria-describedby={why}
      aria-disabled
      aria-label={label}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      color="$disabled"
      cursor="not-allowed"
      gap="6px"
      h="32px"
      props={{ type: 'button' }}
      px="16px"
      py="0"
    >
      <Icon bg="$disabled" name={icon} size="16px" />
      <Text typography="devup24Caption12SemiBold" whiteSpace="pre">
        {children}
      </Text>
    </Center>
  )
}
