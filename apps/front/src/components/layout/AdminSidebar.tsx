import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'

import { CustomerSwitch } from '@/components/customers/CustomerSwitch'
import { withBase } from '@/lib/base-path'
import type { Scope } from '@/lib/customer'

import { version } from '../../../package.json'
import { SidebarNav } from './SidebarNav'

/** Admin / Sidebar (Figma 4:1026). PC only: Mobile 360 opens the same menu from AdminDrawer. */
export interface AdminSidebarProps {
  openIncidents: number
  scope: Scope
  /** A newer release is out: the version line reads "v0.1.0 · 새 버전 있음" (SCR-03-10). */
  newVersion?: boolean
}

export function AdminSidebar({
  openIncidents,
  scope,
  newVersion = false,
}: AdminSidebarProps) {
  return (
    <VStack
      as="aside"
      bg="$surface"
      borderRight="solid 1px $borderDefault"
      display={['none', null, null, 'flex']}
      flexShrink="0"
      minH="100dvh"
      pos="sticky"
      top="0"
      w="240px"
    >
      <Flex alignItems="center" pb="16px" pt="20px" px="20px">
        <Image
          alt="Devup24"
          h="32px"
          src={withBase('/brand/devup24-logo.svg')}
          w="152.8px"
        />
      </Flex>
      <CustomerSwitch current={scope.current} customers={scope.customers} />
      <SidebarNav openIncidents={openIncidents} />
      <Box flex="1" />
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
  )
}
