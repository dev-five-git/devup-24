import { VStack } from '@devup-ui/react'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { MonitorForm } from '@/components/monitor-form/MonitorForm'
import { serverApi } from '@/lib/api'
import { valuesOf } from '@/lib/monitor-form'
import { loadFormData } from '@/lib/monitor-form-data'

interface EditMonitorPageProps {
  params: Promise<{ id: string }>
}

/**
 * /monitors/:id/edit 감시 대상 수정 (05-7 11:23071, 명세 11:23384): the add form filled with the
 * saved monitor. The kind cannot change; 취소 and 저장 return to 감시 상세.
 */
export default async function EditMonitorPage({
  params,
}: EditMonitorPageProps) {
  const id = Number((await params).id)
  const api = await serverApi()
  const detail = await api.get('/api/monitors/{id}', { params: { id } })
  const m = detail.data
  if (!m) notFound()
  const data = await loadFormData(m.customerId)
  const back = `/monitors/${id}`
  return (
    <>
      <AdminHeader
        live={false}
        title="감시 대상 수정"
        username={data.username}
      />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <FormHeader
          back={{ href: back, label: '감시 상세' }}
          kind={m.kind}
          title={`${m.name} 수정`}
        />
        <MonitorForm
          cancelHref={back}
          channels={data.channels}
          countFrom={
            m.lastSignal
              ? { at: m.lastSignal.at, label: '마지막 신호' }
              : { at: m.createdAt, label: '감시 시작' }
          }
          customerId={m.customerId}
          id={id}
          initial={{
            errors: {},
            message: null,
            peek: null,
            test: null,
            values: valuesOf(m),
            version: 0,
          }}
          tagSuggestions={data.tags}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
