import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { MonitorForm } from '@/components/monitor-form/MonitorForm'
import { getMonitor } from '@/lib/monitor'
import { lostErrors, valuesOf } from '@/lib/monitor-form'
import { loadFormData } from '@/lib/monitor-form-data'

export async function generateMetadata({
  params,
}: EditMonitorPageProps): Promise<Metadata> {
  const { data } = await getMonitor(Number((await params).id))
  return { title: data ? `${data.name} 수정` : '감시 대상 수정' }
}

interface EditMonitorPageProps {
  params: Promise<{ id: string }>
  /** focus=secret: from [다시 넣기] (03-D3-2) or [토큰 다시 넣기] (04-8). */
  searchParams?: Promise<{ focus?: string }>
}

/**
 * /monitors/:id/edit 감시 대상 수정 (05-7 11:23071, 명세 11:23384): the add form filled with the
 * saved monitor. The kind cannot change; 취소 and 저장 return to 감시 상세.
 */
export default async function EditMonitorPage({
  params,
  searchParams,
}: EditMonitorPageProps) {
  const id = Number((await params).id)
  const focus = (await searchParams)?.focus
  const detail = await getMonitor(id)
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
            errors: lostErrors(m),
            message: null,
            peek: null,
            test: null,
            values: valuesOf(m),
            version: 0,
          }}
          tagSuggestions={data.tags}
          timezone={data.timezone}
          toFirstError={focus === 'secret'}
        />
      </VStack>
    </>
  )
}
