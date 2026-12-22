import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'

import { Icon } from '@/components/common/Icon'
import { IconButton } from '@/components/common/IconButton'
import { CustomerSheet } from '@/components/customers/CustomerSheet'
import { CustomerSwitch } from '@/components/customers/CustomerSwitch'
import { withBase } from '@/lib/base-path'
import type { Scope } from '@/lib/customer'

import { version } from '../../../package.json'
import { GITHUB_URL } from './AdminHeader'
import { MobileMenu } from './MobileMenu'
import { SidebarNav } from './SidebarNav'

/** 메뉴 열림 (SCR-03-M2 11:8604): the sidebar menu in a drawer on Mobile 360. */
export interface AdminDrawerProps {
  openIncidents: number
  scope: Scope
  /** A newer release is out: the version line reads "v0.1.0 · 새 버전 있음" (SCR-03-10). */
  newVersion?: boolean
}

export function AdminDrawer({
  openIncidents,
  scope,
  newVersion = false,
}: AdminDrawerProps) {
  return (
    <MobileMenu>
      <VStack h="100%">
        <Flex alignItems="center" h="56px" pl="16px" pr="4px" py="6px">
          <Image
            alt="Devup24"
            h="28px"
            src={withBase('/brand/devup24-logo.svg')}
            w="133.7px"
          />
          <Box flex="1" />
          <form method="dialog">
            <IconButton icon="x" label="메뉴 닫기" type="submit" />
          </form>
        </Flex>
        <Box display={['block', null, 'none']}>
          <CustomerSheet current={scope.current} customers={scope.customers} />
        </Box>
        <Box display={['none', null, 'block']}>
          <CustomerSwitch
            current={scope.current}
            customers={scope.customers}
            inMenu
          />
        </Box>
        <SidebarNav openIncidents={openIncidents} touch />
        <Box flex="1" />
        {/* Below 1024 the header has no room for it; as tall and wide as a menu item (44:44577). */}
        <Box px="16px">
          <Flex
            _active={{ bg: '$pressed' }}
            _focusVisible={{ outline: '2px solid $ring', outlineOffset: '2px' }}
            _hover={{ bg: '$muted' }}
            alignItems="center"
            aria-label="GitHub 저장소"
            as="a"
            borderRadius="8px"
            color="$textDefault"
            gap="12px"
            h="44px"
            href={GITHUB_URL}
            px="12px"
            rel="noreferrer"
            target="_blank"
            textDecoration="none"
          >
            <Icon bg="$sub" name="github-logo" size="20px" />
            <Text flex="1" typography="devup24Body14Medium" whiteSpace="pre">
              GitHub
            </Text>
            <Icon bg="$sub" name="arrow-up-right" size="16px" />
          </Flex>
        </Box>
        <Flex px="20px" py="16px">
          <Text
            color="$sub"
            typography="devup24Caption12Regular"
            whiteSpace="pre"
          >
            {newVersion ? `v${version} · 새 버전 있음` : `v${version}`}
          </Text>
        </Flex>
      </VStack>
    </MobileMenu>
  )
}
