import { Box, Flex, Text } from '@devup-ui/react'
import Form from 'next/form'

import { AutoSubmit } from '@/components/common/AutoSubmit'
import { Select } from '@/components/common/Select'
import {
  INCIDENT_PERIODS,
  INCIDENT_STATES,
  type IncidentFilter,
} from '@/lib/incidents'

/**
 * 장애 이력 조건 (SCR-06 11:13639): 기간, 감시 대상 and 상태 as a GET form that applies on
 * change, and how many outages match.
 */
export function IncidentFilters({
  filter,
  monitors,
  owners,
  count,
}: {
  filter: Required<Omit<IncidentFilter, 'more'>>
  monitors: { id: number; name: string }[]
  /** 전체 보기: whose each one is, since two customers can both have a '홈페이지'. */
  owners: Map<number, string> | null
  count: number
}) {
  return (
    // Narrow screens: the three choices wrap under each other and the count goes below them,
    // instead of pushing the page wider (대표 02:03).
    <Flex alignItems="center" flexWrap="wrap" gap="8px">
      <AutoSubmit
        key={[filter.period, filter.monitor, filter.state].join('\n')}
      >
        <Flex
          alignItems="center"
          aria-label="장애 이력 조건"
          as={Form}
          flexWrap="wrap"
          gap="8px"
          props={{ action: '/incidents' }}
        >
          <Select aria-label="기간" defaultValue={filter.period} name="period">
            {INCIDENT_PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {`기간: ${p.label}`}
              </option>
            ))}
          </Select>
          <Select
            aria-label="감시 대상"
            defaultValue={filter.monitor}
            name="monitor"
          >
            <option value="">감시 대상: 전체</option>
            {monitors.map((m) => (
              <option key={m.id} value={m.id}>
                {`감시 대상: ${[m.name, owners?.get(m.id)].filter(Boolean).join(' · ')}`}
              </option>
            ))}
          </Select>
          <Select aria-label="상태" defaultValue={filter.state} name="state">
            <option value="">상태: 전체</option>
            {INCIDENT_STATES.map((s) => (
              <option key={s.value} value={s.value}>
                {`상태: ${s.label}`}
              </option>
            ))}
          </Select>
        </Flex>
      </AutoSubmit>
      <Box flex="1" />
      <Text
        aria-live="polite"
        color="$sub"
        typography="devup24Body14Medium"
        whiteSpace="pre"
      >
        {`모두 ${count}건`}
      </Text>
    </Flex>
  )
}
