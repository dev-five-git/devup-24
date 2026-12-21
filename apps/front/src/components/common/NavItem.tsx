import { Center, Flex, Text } from '@devup-ui/react'
import Link from 'next/link'

import { Icon, type IconName } from './Icon'

export interface NavItemProps {
  href: string
  icon: IconName
  label: string
  current?: boolean
  count?: number
}

/** Nav Item (Figma 4:816). Selected = aria-current="page"; hover and focus-visible. */
export function NavItem({
  href,
  icon,
  label,
  current = false,
  count,
}: NavItemProps) {
  return (
    <Flex
      _focusVisible={{
        boxShadow: '0 0 0 2px #FFF, 0 0 0 4px #552AFF',
        outline: 'none',
      }}
      alignItems="center"
      as={Link}
      borderRadius="8px"
      color="$textDefault"
      gap="12px"
      h="40px"
      props={{ href, 'aria-current': current ? 'page' : undefined }}
      px="12px"
      selectors={{
        '&:hover:not([aria-current=page])': { bg: '$muted' },
        '&[aria-current=page]': { bg: '$primarySubtle', color: '$primary' },
      }}
      textDecoration="none"
      w="208px"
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
