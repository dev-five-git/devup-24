import { Center, Flex, Text } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'

import { LiveBadge } from './LiveBadge'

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
      gap="12px"
      h="64px"
      pl="32px"
      pr="24px"
    >
      <Flex alignItems="center" flex="1" gap="12px" minW="0">
        <Text
          as="h1"
          color="$title"
          m="0"
          overflowWrap="break-word"
          typography="devup24Heading20SemiBold"
          whiteSpace="pre"
          wordBreak="keep-all"
        >
          {title}
        </Text>
        <LiveBadge />
      </Flex>
      <Flex
        alignItems="center"
        borderRadius="8px"
        color="$textDefault"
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
