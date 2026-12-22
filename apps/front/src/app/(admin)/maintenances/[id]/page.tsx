import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { MaintenanceForm } from '@/components/maintenance-form/MaintenanceForm'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { loadMaintenance } from '@/lib/maintenance-form-data'

export const metadata: Metadata = { title: '점검 일정 수정' }

/** /maintenances/:id 점검 일정 수정 (SCR-10-8 66:61707): the form filled in. */
export default async function EditMaintenancePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const id = Number((await params).id)
  const data = Number.isInteger(id) ? await loadMaintenance(id) : null
  if (!data) notFound()
  return (
    <>
      <AdminHeader
        live={false}
        title="점검 일정 수정"
        username={data.username}
      />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <FormHeader
          back={{ href: '/maintenances', label: '점검 일정' }}
          title="점검 일정 수정"
        />
        <MaintenanceForm
          customerId={data.saved.customerId}
          id={id}
          initial={data.initial}
          now={data.now}
          pages={data.pages}
          plan={data.plan}
          runningUntil={data.saved.runningUntil}
          targets={data.targets}
          timezones={data.timezones}
        />
      </VStack>
    </>
  )
}
