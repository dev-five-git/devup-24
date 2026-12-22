import { Box, Flex, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { Button } from '@/components/common/Button'
import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { IncidentFilters } from '@/components/pages/incidents/IncidentFilters'
import { IncidentTable } from '@/components/pages/incidents/IncidentTable'
import {
  INCIDENT_PAGE,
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
  const shown = INCIDENT_PAGE * data.pages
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
        <IncidentFilters
          count={data.incidents?.length ?? 0}
          filter={data.filter}
          monitors={data.monitors}
          owners={data.owners}
        />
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
        {data.incidents && data.incidents.length > shown && (
          <Flex justifyContent="center">
            <Button
              href={incidentsHref({
                ...data.filter,
                more: String(data.pages + 1),
              })}
              icon="caret-down"
              variant="secondary"
            >
              더 보기
            </Button>
          </Flex>
        )}
      </VStack>
    </>
  )
}
