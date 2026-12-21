import { Center } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Icon, type IconName } from './Icon'

export interface IconButtonProps extends Omit<
  ComponentProps<'button'>,
  'color' | 'children'
> {
  icon: IconName
  /** Accessible name; the button shows only the icon. */
  label: string
  iconColor?: string
  /** sm: 32px from the PC breakpoint (✕ of a banner, 03-10), still 44px on mobile. */
  size?: 'md' | 'sm'
}

/**
 * 44px icon-only button of Mobile 360 (메뉴 열기 11:8099, 메뉴 닫기 in 11:8604).
 * States follow Button / Ghost (Figma 4:696 hover, 16:12621 pressed): hover, pressed, focus-visible.
 */
export function IconButton({
  icon,
  label,
  iconColor = '$title',
  size = 'md',
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <Center
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      appearance="none"
      aria-label={label}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      boxSize={size === 'sm' ? ['44px', null, null, null, '32px'] : '44px'}
      cursor="pointer"
      flexShrink="0"
      p="0"
      props={{ type }}
      selectors={{
        '&:active': { bg: '$pressed' },
        '&:hover:not(:active)': { bg: '$muted' },
      }}
      {...props}
    >
      <Icon bg={iconColor} name={icon} size={size === 'sm' ? '20px' : '24px'} />
    </Center>
  )
}
