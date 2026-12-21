import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'

import { version } from '../../../package.json'
import { SidebarNav } from './SidebarNav'

/** Admin / Sidebar (Figma 4:1026). PC only: Mobile 360 opens the same menu from AdminDrawer. */
export function AdminSidebar({ openIncidents }: { openIncidents: number }) {
  return (
    <VStack
      as="aside"
      bg="$surface"
      borderRight="solid 1px $borderDefault"
      display={['none', null, null, null, 'flex']}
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
          src="/brand/devup24-logo.svg"
          w="152.8px"
        />
      </Flex>
      <SidebarNav openIncidents={openIncidents} />
      <Box flex="1" />
      <Flex px="20px" py="16px">
        <Text
          color="$sub"
          typography="devup24Caption12Regular"
          whiteSpace="pre"
        >
          {`v${version}`}
        </Text>
      </Flex>
    </VStack>
  )
}
