import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { MaintenanceForm } from '@/components/maintenance-form/MaintenanceForm'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { AskCustomer } from '@/components/pages/monitors/new/AskCustomer'
import { serverApi } from '@/lib/api'
import { loadScope, newFor } from '@/lib/customer-data'
import { loadNewMaintenance } from '@/lib/maintenance-form-data'

export const metadata: Metadata = { title: '점검 일정 추가' }

/**
 * /maintenances/new 점검 일정 추가 (SCR-10-2 31:40967, 명세 31:43274). In 전체 보기 the customer
 * comes first and stands on top (10-2-3 39:38556).
 */
export default async function NewMaintenancePage({
  searchParams,
}: {
  searchParams?: Promise<{ customer?: string }>
}) {
  const [query, scope] = await Promise.all([searchParams, loadScope()])
  const { customer, customers } = newFor(scope, query?.customer)
  if (!customer) {
    const me = await (await serverApi()).get('/api/auth/me')
    return (
      <>
        <AdminHeader
          live={false}
          title="점검 일정 추가"
          username={me.data?.username ?? ''}
        />
        <AskCustomer
          back="/maintenances"
          customers={scope.customers}
          href="/maintenances/new"
        />
      </>
    )
  }
  const data = await loadNewMaintenance(customer.id)
  return (
    <>
      <AdminHeader
        live={false}
        title="점검 일정 추가"
        username={data.username}
      />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        {customers && (
          <ChosenCustomer
            name={customer.name}
            note="감시 대상과 상태 페이지는 이 고객 것만 나옵니다."
          />
        )}
        <FormHeader
          back={{ href: '/maintenances', label: '점검 일정' }}
          title="점검 일정 추가"
        />
        <MaintenanceForm
          customerId={customer.id}
          initial={data.initial}
          now={data.now}
          pages={data.pages}
          targets={data.targets}
          timezones={data.timezones}
        />
      </VStack>
    </>
  )
}
