import { Center, Text } from '@devup-ui/react'
import type { ComponentProps } from 'react'

import { Link } from '@/components/common/Link'
import { withBase } from '@/lib/base-path'

import { Icon, type IconName } from './Icon'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

export interface ButtonProps extends Omit<ComponentProps<'button'>, 'color'> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  /** Icon colour when the drawn state differs from the variant (e.g. Copy Field "복사됨"). */
  iconColor?: string
  /**
   * Mobile touch size up to the PC breakpoint: md is 48px (SCR-02 Mobile 360); sm takes the md look
   * at 44px (03-7-M 20:12743) and its drawn sm size on PC.
   */
  touch?: boolean
  /**
   * With touch and sm, a ghost one that starts a line under 600: 8 at its sides there, which the
   * place it is in takes back with a margin, so that its icon stands at the line's end (11:20674).
   */
  snug?: boolean
  /**
   * A list's main button (목록 머리, 명세 32:26393) or one at the foot of a window (07-3-M): under
   * 600 the full width and 48 high; with touch it stays 48 up to the PC breakpoint.
   */
  wide?: boolean
  /** With ghost: drawn as secondary under 600, where it shares a line with the main button (07-3-M). */
  boxed?: boolean
  /**
   * A field's own button, or one in a box of a card, which goes under it below 768: 48 high there,
   * sm with the md look.
   */
  stacked?: boolean
  /**
   * 44 high on every width, for a lone link on a public page (09-6-4); 'phone': under 768 only, the
   * look staying as it is (14-M's [복사]); 'touch': up to the PC breakpoint, a small one in a window
   * (명세 139:10665).
   */
  tall?: boolean | 'phone' | 'touch'
  /** Renders a link that looks like the button (navigation, not an action). */
  href?: string
  /** With href: false keeps the page where it is ([더 보기]). */
  scroll?: boolean
  /** With href: another site, opened in a new tab (put arrow-up-right as the icon). */
  external?: boolean
  /** With href: a file of public/ to be kept, not opened. */
  download?: boolean
  /** Secondary in red text and icon, for destructive actions (SCR-04 [삭제]). */
  tone?: 'danger'
}

/** Button (Figma 4:788). States: hover, pressed (:active), focus-visible, disabled. With href it is a link. */
export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconColor,
  touch = false,
  snug = false,
  wide = false,
  boxed = false,
  stacked = false,
  tall = false,
  href,
  scroll,
  external = false,
  download = false,
  tone,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const touchSm = touch && size === 'sm'
  const stackedSm = stacked && size === 'sm'
  const link = external
    ? { href, rel: 'noreferrer', target: '_blank' }
    : download && href
      ? { download: true, href: withBase(href) }
      : { href, scroll }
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
      as={href ? (download ? 'a' : Link) : 'button'}
      bg={
        {
          primary: '$primary',
          secondary: '$surface',
          ghost: 'transparent',
          danger: '$dangerBg',
        }[variant]
      }
      border={
        boxed
          ? ['solid 1px $strong', 'none']
          : variant === 'secondary'
            ? 'solid 1px $strong'
            : 'none'
      }
      borderRadius="8px"
      color={
        boxed
          ? ['$title', '$textDefault']
          : tone === 'danger'
            ? '$danger'
            : {
                primary: '#FFF',
                secondary: '$title',
                ghost: '$textDefault',
                danger: '#FFF',
              }[variant]
      }
      cursor="pointer"
      gap={
        touchSm
          ? ['8px', null, null, '6px']
          : stackedSm
            ? ['8px', null, '6px']
            : { md: '8px', sm: '6px' }[size]
      }
      h={
        tall === 'phone'
          ? ['44px', null, '32px']
          : tall === 'touch'
            ? ['44px', null, null, size === 'md' ? '40px' : '32px']
            : tall
              ? '44px'
              : wide
                ? touch
                  ? ['48px', null, null, '40px']
                  : ['48px', '40px']
                : stacked
                  ? size === 'md'
                    ? ['48px', null, '40px']
                    : ['48px', null, '32px']
                  : touch
                    ? size === 'md'
                      ? ['48px', null, null, '40px']
                      : ['44px', null, null, '32px']
                    : { md: '40px', sm: '32px' }[size]
      }
      props={href ? link : { type }}
      px={
        snug
          ? ['8px', '20px', null, '16px']
          : touchSm
            ? ['20px', null, null, '16px']
            : stackedSm
              ? ['20px', null, '16px']
              : { md: '20px', sm: '16px' }[size]
      }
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
                (tone === 'danger'
                  ? '$danger'
                  : variant === 'primary' || variant === 'danger'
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
          touchSm || stackedSm
            ? 'devup24ButtonTouchSm'
            : size === 'md'
              ? 'devup24Body14SemiBold'
              : 'devup24Caption12SemiBold'
        }
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {children}
      </Text>
    </Center>
  )
}
