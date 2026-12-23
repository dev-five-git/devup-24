import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AddedFocus } from '@/components/common/AddedFocus'
import { AutoSubmit } from '@/components/common/AutoSubmit'
import { Button } from '@/components/common/Button'
import { Form } from '@/components/common/Form'
import { LoadFailed } from '@/components/common/LoadFailed'
import { Select } from '@/components/common/Select'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { IncidentTable } from '@/components/pages/incidents/IncidentTable'
import {
  INCIDENT_PAGE,
  INCIDENT_PERIODS,
  INCIDENT_STATES,
  type IncidentFilter,
  incidentsHref,
  loadIncidents,
} from '@/lib/incidents'

export const metadata: Metadata = { title: '장애 이력' }

interface IncidentsPageProps {
  searchParams?: Promise<IncidentFilter>
}

/**
 * /incidents 장애 이력 (SCR-06 11:13639, 06-3 11:14025): every outage of the period, newest
 * first (ongoing ones on top whatever the period), narrowed by 기간, 감시 대상 and 상태; 50
 * rows at a time with [더 보기], and a failure block with [다시 시도] (명세 11:14783).
 */
export default async function IncidentsPage({
  searchParams,
}: IncidentsPageProps) {
  const data = await loadIncidents((await searchParams) ?? {})
  const { filter } = data
  const shown = INCIDENT_PAGE * data.pages
  const button = (data.incidents?.length ?? 0) > shown
  return (
    <>
      <AdminHeader live={false} title="장애 이력" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        {/* 조건 (11:13639): a GET form that applies on change, and how many match. Under 768 two a
            row, 상태 beside the count (명세 49:50520); from there on one line that wraps instead
            of pushing the page wider (대표 02:03). */}
        <Box
          alignItems="center"
          display={['grid', null, 'flex']}
          flexWrap="wrap"
          gap="8px"
          gridTemplateColumns="minmax(0, 1fr) minmax(0, 1fr)"
        >
          <AutoSubmit
            values={{
              monitor: String(filter.monitor ?? ''),
              period: filter.period ?? '',
              state: filter.state ?? '',
            }}
          >
            <Box
              alignItems="center"
              aria-label="장애 이력 조건"
              as={Form}
              // The grid's cells are the choices, not the form.
              display={['contents', null, 'flex']}
              flexWrap="wrap"
              gap="8px"
              props={{ action: '/incidents' }}
            >
              <Box minW="0" w={['100%', null, '200px']}>
                <Select
                  aria-label="기간"
                  defaultValue={filter.period}
                  name="period"
                  tall
                  w="100%"
                >
                  {INCIDENT_PERIODS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {`기간: ${p.label}`}
                    </option>
                  ))}
                </Select>
              </Box>
              <Box minW="0" w={['100%', null, '200px']}>
                <Select
                  aria-label="감시 대상"
                  defaultValue={filter.monitor}
                  name="monitor"
                  tall
                  w="100%"
                >
                  <option value="">감시 대상: 전체</option>
                  {data.monitors.map((m) => (
                    <option key={m.id} value={m.id}>
                      {`감시 대상: ${[m.name, data.owners?.get(m.id)].filter(Boolean).join(' · ')}`}
                    </option>
                  ))}
                </Select>
              </Box>
              <Box minW="0" w={['100%', null, '200px']}>
                <Select
                  aria-label="상태"
                  defaultValue={filter.state}
                  name="state"
                  tall
                  w="100%"
                >
                  <option value="">상태: 전체</option>
                  {INCIDENT_STATES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {`상태: ${s.label}`}
                    </option>
                  ))}
                </Select>
              </Box>
            </Box>
          </AutoSubmit>
          <Box display={['none', null, 'block']} flex="1" />
          <Text
            aria-live="polite"
            color="$sub"
            textAlign="right"
            typography="devup24Body14Medium"
            whiteSpace="pre"
          >
            {`모두 ${data.incidents?.length ?? 0}건`}
          </Text>
        </Box>
        <AddedFocus
          button={button}
          first={shown - INCIDENT_PAGE}
          presses={data.pages}
        >
          {data.incidents ? (
            <IncidentTable
              incidents={data.incidents.slice(0, shown)}
              now={data.now}
              owners={data.owners}
              timezone={data.timezone}
            />
          ) : (
            <Box
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
            >
              <LoadFailed
                description="잠시 뒤 다시 시도해 주세요. 고른 조건은 그대로 둡니다."
                title="장애 이력을 불러오지 못했습니다"
              />
            </Box>
          )}
          {button && (
            <Flex justifyContent="center">
              <Button
                href={incidentsHref({
                  ...filter,
                  more: String(data.pages + 1),
                })}
                icon="caret-down"
                scroll={false}
                variant="secondary"
              >
                더 보기
              </Button>
            </Flex>
          )}
        </AddedFocus>
      </VStack>
    </>
  )
}
