import { Box, Flex, Text } from '@devup-ui/react'

import { Select } from '@/components/common/Select'
import { AutoSubmit } from '@/components/dashboard/AutoSubmit'
import { withBase } from '@/lib/base-path'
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
  count,
}: {
  filter: Required<Omit<IncidentFilter, 'more'>>
  monitors: { id: number; name: string }[]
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
          action={withBase('/incidents')}
          alignItems="center"
          aria-label="장애 이력 조건"
          as="form"
          flexWrap="wrap"
          gap="8px"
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
                {`감시 대상: ${m.name}`}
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
