import { Box, Center, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Icon } from '@/components/common/Icon'
import { Link } from '@/components/common/Link'

import { AccountMenu } from './AccountMenu'
import { BackToList } from './BackToList'
import { CurrentCustomerLine } from './CurrentCustomer'
import { LiveBadge } from './LiveBadge'
import { MenuButton } from './MenuButton'

export const HELP_URL = 'https://github.com/dev-five-git/devup-24#readme'
export const GITHUB_URL = 'https://github.com/dev-five-git/devup-24'
/** The page title: where 본문으로 건너뛰기 lands on every admin screen (app/(admin)/layout). */
export const PAGE_TITLE_ID = 'admin-title'

export interface AdminHeaderProps {
  title: string
  username: string
  /** 실시간 badge beside the title (dashboard); detail screens are drawn without it (04 4:3905). */
  live?: boolean
  /** Mobile 360 detail screens: ‹ back in place of the menu button (04-M 11:11364). */
  back?: { href: string; label: string }
  /** Mobile 360 detail screens: e.g. ⋯ in place of the account icon (04-M2). */
  mobileAction?: ReactNode
}

/** Admin / Header (Figma 4:1119): page title, live badge, language, help, GitHub, account. */
export function AdminHeader({
  title,
  username,
  live = true,
  back,
  mobileAction,
}: AdminHeaderProps) {
  return (
    <Flex
      alignItems="center"
      as="header"
      bg="$surface"
      borderBottom="solid 1px $borderDefault"
      gap={['4px', null, null, '12px']}
      h={['56px', null, null, '64px']}
      pl={['4px', null, null, '32px']}
      pr={['4px', null, null, '24px']}
    >
      <Box display={['block', null, null, 'none']}>
        {back ? (
          <BackToList>
            <Center
              _active={{ bg: '$pressed' }}
              _focusVisible={{
                outline: '2px solid $ring',
                outlineOffset: '-2px',
              }}
              _hover={{ bg: '$muted' }}
              aria-label={back.label}
              as={Link}
              borderRadius="8px"
              boxSize="44px"
              props={{ href: back.href }}
            >
              <Icon bg="$title" name="caret-left" size="24px" />
            </Center>
          </BackToList>
        ) : (
          <MenuButton />
        )}
      </Box>
      <Flex
        alignItems="center"
        flex="1"
        gap={['4px', null, null, '12px']}
        minW="0"
      >
        <VStack flex={['1', null, null, 'initial']} minW="0">
          <Text
            as="h1"
            color="$title"
            id={PAGE_TITLE_ID}
            m="0"
            outline="none"
            overflow="hidden"
            tabIndex={-1}
            textOverflow="ellipsis"
            typography="devup24PageTitle"
            whiteSpace="pre"
            wordBreak="keep-all"
          >
            {title}
          </Text>
          <CurrentCustomerLine />
        </VStack>
        {live && <LiveBadge />}
      </Flex>
      <Box display={['block', null, null, 'none']}>
        {mobileAction ?? <AccountMenu username={username} variant="icon" />}
      </Box>
      <Flex
        alignItems="center"
        borderRadius="8px"
        color="$textDefault"
        display={['none', null, null, 'flex']}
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
        display={['none', null, null, 'flex']}
        href={HELP_URL}
        rel="noreferrer"
        target="_blank"
      >
        <Icon bg="$sub" name="question" size="20px" />
      </Center>
      {/* The public repository, beside 도움말 (대표 13:16). */}
      <Center
        _active={{ bg: '$pressed' }}
        _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
        _hover={{ bg: '$muted' }}
        aria-label="GitHub 저장소"
        as="a"
        borderRadius="8px"
        boxSize="36px"
        display={['none', null, null, 'flex']}
        href={GITHUB_URL}
        rel="noreferrer"
        target="_blank"
      >
        <Icon bg="$sub" name="github-logo" size="20px" />
      </Center>
      <Box display={['none', null, null, 'block']}>
        <AccountMenu username={username} variant="chip" />
      </Box>
    </Flex>
  )
}
