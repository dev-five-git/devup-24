import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { CustomersScreen } from '@/components/pages/customers/CustomersScreen'
import { serverApi } from '@/lib/api'
import { timezoneOptions } from '@/lib/timezone-options'

export const metadata: Metadata = { title: '고객 관리' }

/** /customers 고객 관리 (SCR-11 31:41922 ~ 11-3 31:42806, 명세 31:43240). */
export default async function CustomersPage() {
  const api = await serverApi()
  const [me, settings, customers] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/customers'),
  ])
  return (
    <>
      <AdminHeader
        live={false}
        title="고객 관리"
        username={me.data?.username ?? ''}
      />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <CustomersScreen
          customers={customers.data ?? null}
          installZone={settings.data?.timezone ?? 'Asia/Seoul'}
          timezones={timezoneOptions()}
        />
      </VStack>
    </>
  )
}
