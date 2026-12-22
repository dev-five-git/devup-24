import { Flex, Grid, Text, VStack } from '@devup-ui/react'

import { Button } from '@/components/common/Button'
import { Form } from '@/components/common/Form'
import { KINDS } from '@/components/monitor-form/kinds'
import type { MonitorKind } from '@/lib/labels'

import { KindCard } from './KindCard'

/**
 * 감시 종류 고르기 (SCR-05 11:11614): a GET form — [다음] opens /monitors/new?kind=… with the
 * picked kind. 배치 작업 sits apart under 신호를 받는 방식.
 */
export function KindPicker({
  picked = 'http',
  off = [],
  customerId,
}: {
  picked?: MonitorKind
  /** Kinds this server cannot run (Ping without an ICMP socket, 명세 11:13604). */
  off?: MonitorKind[]
  /** 전체 보기: the customer goes on to the form's address. */
  customerId?: number
}) {
  const checks = KINDS.filter((k) => k.kind !== 'heartbeat')
  const job = KINDS.filter((k) => k.kind === 'heartbeat')
  return (
    <VStack
      as={Form}
      gap="16px"
      maxW="880px"
      props={{ action: '/monitors/new' }}
    >
      {customerId && <input name="customer" type="hidden" value={customerId} />}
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
          {checks.map((item) => (
            <KindCard
              key={item.kind}
              checked={item.kind === picked}
              disabled={off.includes(item.kind)}
              item={item}
            />
          ))}
        </Grid>
        <VStack gap="12px">
          <Text color="$sub" typography="devup24Caption12SemiBold">
            신호를 받는 방식
          </Text>
          <Grid gap="12px" gridTemplateColumns={['1fr', null, '1fr 1fr']}>
            {job.map((item) => (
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
        <Button href="/" variant="ghost">
          취소
        </Button>
        <Button icon="caret-right" type="submit">
          다음
        </Button>
      </Flex>
    </VStack>
  )
}
