import { Box, Center, Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { VisuallyHidden } from '@/components/common/VisuallyHidden'

import { LiveBadge } from './LiveBadge'
import { MenuButton } from './MenuButton'

export const HELP_URL = 'https://github.com/dev-five-git/devup-24#readme'

export interface AdminHeaderProps {
  title: string
  username: string
}

/** Admin / Header (Figma 4:1119): page title, live badge, language, help, account. */
export function AdminHeader({ title, username }: AdminHeaderProps) {
  return (
    <Flex
      alignItems="center"
      as="header"
      bg="$surface"
      borderBottom="solid 1px $borderDefault"
      gap={['4px', null, null, null, '12px']}
      h={['56px', null, null, null, '64px']}
      pl={['4px', null, null, null, '32px']}
      pr={['4px', null, null, null, '24px']}
    >
      <Box display={['block', null, null, null, 'none']}>
        <MenuButton />
      </Box>
      <Flex
        alignItems="center"
        flex="1"
        gap={['4px', null, null, null, '12px']}
        minW="0"
      >
        <Text
          as="h1"
          color="$title"
          flex={['1', null, null, null, 'initial']}
          m="0"
          minW="0"
          overflow="hidden"
          textOverflow="ellipsis"
          typography="devup24PageTitle"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          {title}
        </Text>
        <LiveBadge />
      </Flex>
      <Center
        boxSize="44px"
        display={['flex', null, null, null, 'none']}
        flexShrink="0"
      >
        <Icon bg="$textDefault" name="user-circle" size="24px" />
        <VisuallyHidden>{`계정 ${username}`}</VisuallyHidden>
      </Center>
      <Flex
        alignItems="center"
        borderRadius="8px"
        color="$textDefault"
        display={['none', null, null, null, 'flex']}
        gap="6px"
        h="36px"
        px="12px"
      >
        <Icon bg="$sub" name="translate" size="16px" />
        <Text typography="devup24Body14Medium" whiteSpace="pre">
          한국어
        </Text>
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Flex>
      <Center
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ bg: '$muted' }}
        aria-label="도움말"
        as="a"
        borderRadius="8px"
        boxSize="36px"
        display={['none', null, null, null, 'flex']}
        href={HELP_URL}
        rel="noreferrer"
        target="_blank"
      >
        <Icon bg="$sub" name="question" size="20px" />
      </Center>
      <Flex
        alignItems="center"
        border="solid 1px $borderDefault"
        borderRadius="8px"
        display={['none', null, null, null, 'flex']}
        gap="8px"
        h="36px"
        pl="8px"
        pr="12px"
      >
        <Icon bg="$sub" name="user-circle" size="20px" />
        <Text color="$title" typography="devup24Body14Medium" whiteSpace="pre">
          {username}
        </Text>
        <Icon bg="$sub" name="caret-down" size="16px" />
      </Flex>
    </Flex>
  )
}
