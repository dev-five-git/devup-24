import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { isKind } from '@/components/monitor-form/kinds'
import { MonitorForm } from '@/components/monitor-form/MonitorForm'
import { KindPicker } from '@/components/pages/monitors/new/KindPicker'
import { blankValues } from '@/lib/monitor-form'
import { loadFormData } from '@/lib/monitor-form-data'

export const metadata: Metadata = { title: '감시 대상 추가' }

interface NewMonitorPageProps {
  searchParams?: Promise<{ kind?: string; change?: string }>
}

/**
 * /monitors/new 감시 대상 추가 (명세 11:13604): first 감시 종류 고르기 (SCR-05 11:11614), then the
 * kind's form (05-2 ~ 05-5-3). [바꾸기] comes back here with the kind picked.
 */
export default async function NewMonitorPage({
  searchParams,
}: NewMonitorPageProps) {
  const [query, data] = await Promise.all([searchParams, loadFormData()])
  const asked = isKind(query?.kind) ? query.kind : undefined
  // Ping where this server cannot send it goes back to the picker, Ping greyed out.
  const kind = asked === 'ping' && data.pingOff ? undefined : asked
  const change = isKind(query?.change) ? query.change : 'http'
  return (
    <>
      <AdminHeader
        live={false}
        title="감시 대상 추가"
        username={data.username}
      />
      <VStack as="main" gap="24px" pb="40px" pt="24px" px="32px">
        <FormHeader
          back={{ href: '/', label: '대시보드' }}
          changeable
          kind={kind}
          title="감시 대상 추가"
        />
        {kind ? (
          <MonitorForm
            cancelHref="/"
            channels={data.channels}
            customerId={data.customerId}
            initial={{
              errors: {},
              message: null,
              peek: null,
              test: null,
              values: blankValues(kind, data.defaultChannelIds),
              version: 0,
            }}
            tagSuggestions={data.tags}
            timezone={data.timezone}
          />
        ) : (
          <KindPicker
            off={data.pingOff ? ['ping'] : []}
            picked={data.pingOff && change === 'ping' ? 'http' : change}
          />
        )}
      </VStack>
    </>
  )
}
