import { Flex, Grid, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { Button } from '@/components/common/Button'
import { Form } from '@/components/common/Form'
import { AskCustomer } from '@/components/customers/AskCustomer'
import { ChosenCustomer } from '@/components/customers/ChosenCustomer'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { FormHeader } from '@/components/monitor-form/FormHeader'
import { isKind, KINDS } from '@/components/monitor-form/kinds'
import { MonitorForm } from '@/components/monitor-form/MonitorForm'
import { KindCard } from '@/components/pages/monitors/new/KindCard'
import { serverApi } from '@/lib/api'
import { loadScope, newFor } from '@/lib/customer-data'
import { getMonitor } from '@/lib/monitor'
import { blankValues, copyValues } from '@/lib/monitor-form'
import { loadFormData } from '@/lib/monitor-form-data'

export const metadata: Metadata = { title: '감시 대상 추가' }

interface NewMonitorPageProps {
  searchParams?: Promise<{
    kind?: string
    change?: string
    customer?: string
    copy?: string
  }>
}

/**
 * /monitors/new 감시 대상 추가 (명세 11:13604): first 감시 종류 고르기 (SCR-05 11:11614), then the
 * kind's form (05-2 ~ 05-5-3). [바꾸기] comes back here with the kind picked. In 전체 보기 the
 * customer comes before both and stands on top (05-C1 39:38019, 05-C2). ?copy= is [복제]: the form
 * filled in from that monitor, for its customer, whoever is chosen (49:48414).
 */
export default async function NewMonitorPage({
  searchParams,
}: NewMonitorPageProps) {
  const [query, scope] = await Promise.all([searchParams, loadScope()])
  const from = Number(query?.copy)
  const original =
    Number.isInteger(from) && from > 0 ? (await getMonitor(from)).data : null
  const { customer, customers } = newFor(
    scope,
    original ? String(original.customerId) : query?.customer,
  )
  if (!customer) {
    const me = await (await serverApi()).get('/api/auth/me')
    return (
      <>
        <AdminHeader
          live={false}
          title="감시 대상 추가"
          username={me.data?.username ?? ''}
        />
        <AskCustomer
          back="/"
          customers={scope.customers}
          href={
            isKind(query?.kind)
              ? `/monitors/new?kind=${query.kind}`
              : '/monitors/new'
          }
        />
      </>
    )
  }
  const data = await loadFormData(customer.id)
  const whose = customers ? customer.id : undefined
  const asked = original?.kind ?? (isKind(query?.kind) ? query.kind : undefined)
  // Ping where this server cannot send it goes back to the picker, Ping greyed out.
  const kind = asked === 'ping' && data.pingOff ? undefined : asked
  const change = isKind(query?.change) ? query.change : 'http'
  const picked = data.pingOff && change === 'ping' ? 'http' : change
  return (
    <>
      <AdminHeader
        live={false}
        title="감시 대상 추가"
        username={data.username}
      />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        {whose && (
          <ChosenCustomer
            name={customer.name}
            note="알림 채널과 태그는 이 고객 것만 나옵니다."
          />
        )}
        <FormHeader
          back={{ href: '/', label: '대시보드' }}
          changeable
          customerId={whose}
          kind={kind}
          title="감시 대상 추가"
        />
        {kind ? (
          <MonitorForm
            cancelHref="/"
            channels={data.channels}
            customerId={customer.id}
            initial={{
              errors: {},
              message: null,
              peek: null,
              test: null,
              values: original
                ? copyValues(original)
                : blankValues(kind, data.defaultChannelIds),
              version: 0,
            }}
            tagSuggestions={data.tags}
            timezone={data.timezone}
          />
        ) : (
          // 감시 종류 고르기 (SCR-05 11:11614): a GET form, so [다음] opens /monitors/new?kind=…
          // with the picked kind (and the customer, in 전체 보기). 배치 작업 sits apart.
          <VStack
            as={Form}
            gap="16px"
            maxW="880px"
            props={{ action: '/monitors/new' }}
          >
            {whose && <input name="customer" type="hidden" value={whose} />}
            <VStack
              as="fieldset"
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
              gap="20px"
              m="0"
              minW="0"
              p="24px"
            >
              <Text
                as="legend"
                color="$title"
                float="left"
                p="0"
                typography="devup24Heading16SemiBold"
              >
                무엇을 감시할까요?
              </Text>
              {/* One card a row on a phone: two squeezed the text into a column of syllables (대표 02:01). */}
              <Grid gap="12px" gridTemplateColumns={['1fr', null, '1fr 1fr']}>
                {KINDS.filter((k) => k.kind !== 'heartbeat').map((item) => (
                  <KindCard
                    key={item.kind}
                    checked={item.kind === picked}
                    disabled={data.pingOff && item.kind === 'ping'}
                    item={item}
                  />
                ))}
              </Grid>
              <VStack gap="12px">
                <Text color="$sub" typography="devup24Caption12SemiBold">
                  신호를 받는 방식
                </Text>
                <Grid gap="12px" gridTemplateColumns={['1fr', null, '1fr 1fr']}>
                  {KINDS.filter((k) => k.kind === 'heartbeat').map((item) => (
                    <KindCard
                      key={item.kind}
                      checked={item.kind === picked}
                      item={item}
                    />
                  ))}
                </Grid>
              </VStack>
            </VStack>
            <Flex gap="12px" justifyContent="flex-end">
              <Button href="/" touch variant="ghost">
                취소
              </Button>
              <Button icon="caret-right" touch type="submit">
                다음
              </Button>
            </Flex>
          </VStack>
        )}
      </VStack>
    </>
  )
}
