import { Flex, Text } from '@devup-ui/react'
import type { ComponentProps, ReactNode } from 'react'

import { withBase } from '@/lib/base-path'

import { Icon, type IconName } from './Icon'

interface CommonProps {
  children: ReactNode
  icon?: IconName
  /** Hit area: sm 24px (component), md 32px (screens), touch 44px on mobile and 32px on PC. */
  size?: 'sm' | 'md' | 'touch'
  /** start: the icon leads ("‹ 대시보드" back links); end (default): it follows. */
  iconPosition?: 'start' | 'end'
}

export type TextLinkProps = CommonProps &
  (
    | {
        href: string
        external?: boolean
        /** A file of public/ to be kept, not opened. */
        download?: boolean
      }
    | (Omit<ComponentProps<'button'>, 'children' | 'color'> & {
        href?: undefined
      })
  )

/**
 * Text Link (Figma 18:12729). Default action/link; hover and pressed
 * action/linkHover with an underline; focus-visible ring with radius 4.
 * With `href` it is a link (external opens a new tab and ends in ↗), otherwise a button.
 */
export function TextLink({
  children,
  icon,
  size = 'sm',
  iconPosition = 'end',
  ...rest
}: TextLinkProps) {
  const lead = icon && iconPosition === 'start'
  // A link to a new tab always says so with ↗ (05 검수 17:56), whatever leads it.
  const opensTab = rest.href !== undefined && rest.external === true
  const trailing: IconName | undefined =
    icon && !lead ? icon : opensTab ? 'arrow-up-right' : undefined
  const content = (
    <>
      {lead && <Icon bg="currentColor" name={icon} size="16px" />}
      <Text
        overflowWrap="break-word"
        textUnderlineOffset="4px"
        typography="devup24Body14SemiBold"
        whiteSpace="pre"
        wordBreak="keep-all"
      >
        {children}
      </Text>
      {trailing && <Icon bg="currentColor" name={trailing} size="16px" />}
    </>
  )
  if (rest.href !== undefined) {
    const { href, external, download } = rest
    return (
      <Flex
        _active={{ color: '$linkHover' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ color: '$linkHover' }}
        alignItems="center"
        as="a"
        borderRadius="4px"
        color="$link"
        cursor="pointer"
        download={download}
        gap="4px"
        href={href.startsWith('/') ? withBase(href) : href}
        minH={
          size === 'touch'
            ? ['44px', null, null, '32px']
            : size === 'md'
              ? '32px'
              : '24px'
        }
        px="2px"
        rel={external ? 'noreferrer' : undefined}
        selectors={{
          '&:active > span, &:hover > span': {
            textDecorationLine: 'underline',
          },
        }}
        target={external ? '_blank' : undefined}
        textDecoration="none"
      >
        {content}
      </Flex>
    )
  }
  const { href: _href, ...buttonProps } = rest
  return (
    <Flex
      _active={{ color: '$linkHover' }}
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      _hover={{ color: '$linkHover' }}
      alignItems="center"
      appearance="none"
      as="button"
      bg="transparent"
      border="none"
      borderRadius="4px"
      color="$link"
      cursor="pointer"
      gap="4px"
      minH={
        size === 'touch'
          ? ['44px', null, null, '32px']
          : size === 'md'
            ? '32px'
            : '24px'
      }
      px="2px"
      py="0"
      selectors={{
        '&:active > span, &:hover > span': { textDecorationLine: 'underline' },
      }}
      textDecoration="none"
      type="button"
      {...buttonProps}
    >
      {content}
    </Flex>
  )
}
