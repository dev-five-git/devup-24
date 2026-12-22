import { Flex, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

import { SkipLink } from '@/components/common/SkipLink'
import { AdminDrawer } from '@/components/layout/AdminDrawer'
import { PAGE_TITLE_ID } from '@/components/layout/AdminHeader'
import { AdminSidebar } from '@/components/layout/AdminSidebar'
import { CurrentCustomer } from '@/components/layout/CurrentCustomer'
import { LiveStatus } from '@/components/layout/LiveStatus'
import { serverApi } from '@/lib/api'
import { ofCustomer, scopeName } from '@/lib/customer'
import { loadScope } from '@/lib/customer-data'
import { PRIVATE_SCREEN } from '@/lib/metadata'

export const metadata: Metadata = PRIVATE_SCREEN

export const dynamic = 'force-dynamic'

/** Signed-in admin screens: sidebar (PC) or menu drawer (Mobile 360) and the page column. */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const api = await serverApi()
  const me = await api.get('/api/auth/me')
  if (!me.data) {
    const setup = await api.get('/api/setup')
    redirect(setup.data?.needsSetup ? '/setup' : '/login')
  }
  const scope = await loadScope()
  const [open, settings, update] = await Promise.all([
    api.get('/api/incidents', {
      query: { ...ofCustomer(scope.current), state: 'open' },
    }),
    api.get('/api/settings'),
    api.get('/api/system/update'),
  ])
  const openIncidents = open.data?.length ?? 0
  const newVersion = update.data?.available ?? false
  return (
    <LiveStatus
      timezone={
        scope.current?.timezone ?? settings.data?.timezone ?? 'Asia/Seoul'
      }
    >
      {/* First Tab on every admin screen: past the sidebar to the page title. */}
      <SkipLink target={PAGE_TITLE_ID} />
      <Flex bg="$canvas" minH="100dvh">
        <AdminSidebar
          newVersion={newVersion}
          openIncidents={openIncidents}
          scope={scope}
        />
        <AdminDrawer
          newVersion={newVersion}
          openIncidents={openIncidents}
          scope={scope}
        />
        <VStack flex="1" minW="0">
          <CurrentCustomer name={scopeName(scope)}>{children}</CurrentCustomer>
        </VStack>
      </Flex>
    </LiveStatus>
  )
}
