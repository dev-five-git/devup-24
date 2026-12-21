import { Center, Text } from '@devup-ui/react'
import Link from 'next/link'
import type { ComponentProps } from 'react'

import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'color'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  /** Icon colour when the drawn state differs from the variant (e.g. Copy Field "복사됨"). */
  iconColor?: string
  /** At least 44px tall on mobile (48px md, 44px sm), the drawn height from the PC breakpoint (SCR-02 Mobile 360). */
  touch?: boolean
  /** Renders a link that looks like the button (navigation, not an action). */
  href?: string
}

/** Button (Figma 4:788). States: hover, pressed (:active), focus-visible, disabled. With href it is a link. */
export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconColor,
  touch = false,
  href,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <Center
      _disabled={{
        bg: {
          primary: '$muted',
          secondary: '$muted',
          ghost: 'transparent',
          danger: '$muted',
        }[variant],
        border: 'none',
        color: '$disabled',
        cursor: 'not-allowed',
      }}
      _focusVisible={{
        bg: variant === 'ghost' ? '$surface' : undefined,
        outline: '2px solid $ring',
        outlineOffset: '2px',
      }}
      appearance="none"
      as={href ? Link : 'button'}
      bg={
        {
          primary: '$primary',
          secondary: '$surface',
          ghost: 'transparent',
          danger: '$dangerBg',
        }[variant]
      }
      border={variant === 'secondary' ? 'solid 1px $strong' : 'none'}
      borderRadius="8px"
      color={
        {
          primary: '#FFF',
          secondary: '$title',
          ghost: '$textDefault',
          danger: '#FFF',
        }[variant]
      }
      cursor="pointer"
      gap={{ md: '8px', sm: '6px' }[size]}
      h={
        touch
          ? size === 'md'
            ? ['48px', null, null, null, '40px']
            : ['44px', null, null, null, '32px']
          : { md: '40px', sm: '32px' }[size]
      }
      props={href ? { href } : { type }}
      px={{ md: '20px', sm: '16px' }[size]}
      py="0"
      selectors={{
        '&:hover:not(:disabled):not(:active)': {
          bg: {
            primary: '$primaryHover',
            secondary: '$subtle',
            ghost: '$muted',
            danger: '$dangerBgHover',
          }[variant],
        },
        '&:active:not(:disabled)': {
          bg: {
            primary: '$primaryPressed',
            secondary: '$muted',
            ghost: '$pressed',
            danger: '$dangerBgPressed',
          }[variant],
        },
      }}
      textDecoration={href ? 'none' : undefined}
      {...props}
    >
      {icon && (
        <Icon
          bg={
            props.disabled
              ? '$disabled'
              : (iconColor ??
                (variant === 'primary' || variant === 'danger'
                  ? '#FFF'
                  : '$sub'))
          }
          name={icon}
          size="16px"
        />
      )}
      <Text
        overflowWrap="break-word"
        typography={
          size === 'md' ? 'devup24Body14SemiBold' : 'devup24Caption12SemiBold'
        }
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {children}
      </Text>
    </Center>
  )
}
