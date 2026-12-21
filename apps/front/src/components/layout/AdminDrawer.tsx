import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'

import { IconButton } from '@/components/common/IconButton'
import { withBase } from '@/lib/base-path'

import { version } from '../../../package.json'
import { MobileMenu } from './MobileMenu'
import { SidebarNav } from './SidebarNav'

/** 메뉴 열림 (SCR-03-M2 11:8604): the sidebar menu in a drawer on Mobile 360. */
export interface AdminDrawerProps {
  openIncidents: number
  /** A newer release is out: the version line reads "v0.1.0 · 새 버전 있음" (SCR-03-10). */
  newVersion?: boolean
}

export function AdminDrawer({
  openIncidents,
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
        <SidebarNav openIncidents={openIncidents} touch />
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
    </MobileMenu>
  )
}
