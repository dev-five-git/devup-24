import { Center, Flex, Text } from '@devup-ui/react'

import { Link } from '@/components/common/Link'

import { Icon, type IconName } from './Icon'

export interface NavItemProps {
  href: string
  icon: IconName
  label: string
  current?: boolean
  count?: number
  /** 44px tall and as wide as the menu (drawer of Mobile 360, 11:8604). */
  touch?: boolean
}

/** Nav Item (Figma 4:816). Selected = aria-current="page"; hover and focus-visible. */
export function NavItem({
  href,
  icon,
  label,
  current = false,
  count,
  touch = false,
}: NavItemProps) {
  return (
    <Flex
      _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
      alignItems="center"
      as={Link}
      borderRadius="8px"
      color="$textDefault"
      gap="12px"
      h={touch ? '44px' : '40px'}
      props={{ href, 'aria-current': current ? 'page' : undefined }}
      px="12px"
      selectors={{
        '&:hover:not([aria-current=page]):not(:active)': { bg: '$muted' },
        '&:active:not([aria-current=page])': { bg: '$pressed' },
        '&[aria-current=page]': { bg: '$primarySubtle', color: '$primary' },
      }}
      textDecoration="none"
      w={touch ? '100%' : '208px'}
    >
      <Icon bg={current ? '$primary' : '$sub'} name={icon} size="20px" />
      <Text
        flex="1"
        overflowWrap="break-word"
        textWrap="pretty"
        typography={current ? 'devup24Body14SemiBold' : 'devup24Body14Medium'}
        wordBreak="keep-all"
      >
        {label}
      </Text>
      {count !== undefined && (
        <Center bg="$danger" borderRadius="999px" px="8px" py="2px">
          <Text
            color="#FFF"
            typography="devup24Caption12SemiBold"
            whiteSpace="pre"
          >
            {count}
          </Text>
        </Center>
      )}
    </Flex>
  )
}
