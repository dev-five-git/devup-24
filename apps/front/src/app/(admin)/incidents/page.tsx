import { VStack } from '@devup-ui/react'

import { IncidentFilters } from '@/components/incidents/IncidentFilters'
import { IncidentTable } from '@/components/incidents/IncidentTable'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { type IncidentFilter, loadIncidents } from '@/lib/incidents'

interface IncidentsPageProps {
  searchParams?: Promise<IncidentFilter>
}

/**
 * /incidents 장애 이력 (SCR-06 11:13639, 06-3 11:14025): every outage of the period, newest
 * first, narrowed by 기간, 감시 대상 and 상태.
 */
export default async function IncidentsPage({
  searchParams,
}: IncidentsPageProps) {
  const data = await loadIncidents((await searchParams) ?? {})
  return (
    <>
      <AdminHeader live={false} title="장애 이력" username={data.username} />
      <VStack as="main" gap="24px" pb="40px" pt="24px" px="32px">
        <IncidentFilters
          count={data.incidents.length}
          filter={data.filter}
          monitors={data.monitors}
        />
        <IncidentTable
          incidents={data.incidents}
          now={data.now}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
