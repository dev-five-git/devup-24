import { Flex, Text, VStack } from '@devup-ui/react'

import type { MonitorStatus } from '@/components/common/StatusBadge'
import { type Customer, nameOf } from '@/lib/customer'

import { MonitorCard } from './MonitorCard'
import type { MonitorRow } from './MonitorTable'

/** 명세 11:11591: 장애 → 확인 멈춤 → 확인 중 → 점검 중 → 정상; 일시 정지 sits where 점검 중 would. */
const ORDER: Record<MonitorStatus, number> = {
  down: 0,
  maintenance: 3,
  paused: 3,
  pending: 2,
  unchecked: 1,
  up: 4,
}

export function byStatus(rows: MonitorRow[]): MonitorRow[] {
  return rows.toSorted((a, b) => ORDER[a.status] - ORDER[b.status])
}

export interface MonitorCardsProps {
  rows: MonitorRow[]
  timezone: string
  now: Date
  /** 전체 보기: each card says whose it is. */
  customers: Customer[] | null
}

/** 감시 대상 of Mobile 360 (11:8139, 11:8142): cards instead of the table, worst first. */
export function MonitorCards({
  rows,
  timezone,
  now,
  customers,
}: MonitorCardsProps) {
  return (
    <VStack aria-labelledby="monitor-cards-title" as="section" gap="16px">
      <Flex alignItems="center" gap="6px" pt="8px">
        <Text
          as="h2"
          color="$title"
          id="monitor-cards-title"
          m="0"
          typography="devup24Heading16SemiBold"
          whiteSpace="pre"
        >
          감시 대상
        </Text>
        <Text color="$sub" typography="devup24Body14Medium" whiteSpace="pre">
          {rows.length}
        </Text>
      </Flex>
      <VStack as="ul" gap="8px" listStyle="none" m="0" p="0">
        {byStatus(rows).map((m) => (
          <VStack key={m.id} as="li">
            <MonitorCard
              customer={customers ? nameOf(customers, m.customerId) : undefined}
              monitor={m}
              now={now}
              timezone={timezone}
            />
          </VStack>
        ))}
      </VStack>
    </VStack>
  )
}
