import { Center, Text } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'color'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
}

/** Button (Figma 4:788). States: hover, focus-visible, disabled. */
export function Button({
  variant = 'primary',
  size = 'md',
  icon,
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
        boxShadow: '0 0 0 2px #FFF, 0 0 0 4px #552AFF',
        outline: 'none',
      }}
      appearance="none"
      as="button"
      bg={
        {
          primary: '$primary',
          secondary: '$surface',
          ghost: 'transparent',
          danger: '$danger',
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
      h={{ md: '40px', sm: '32px' }[size]}
      px={{ md: '20px', sm: '16px' }[size]}
      py="0"
      selectors={{
        '&:hover:not(:disabled)': {
          bg: {
            primary: '$primaryHover',
            secondary: '$subtle',
            ghost: '$muted',
            danger: '$danger',
          }[variant],
        },
      }}
      type={type}
      {...props}
    >
      {icon && (
        <Icon
          bg={
            props.disabled
              ? '$disabled'
              : variant === 'primary' || variant === 'danger'
                ? '#FFF'
                : '$sub'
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
