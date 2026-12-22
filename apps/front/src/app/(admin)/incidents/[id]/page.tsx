import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { IncidentChecks } from '@/components/pages/incidents/[id]/IncidentChecks'
import { IncidentDeliveries } from '@/components/pages/incidents/[id]/IncidentDeliveries'
import { IncidentHeading } from '@/components/pages/incidents/[id]/IncidentHeading'
import { IncidentNote } from '@/components/pages/incidents/[id]/IncidentNote'
import { getIncident, loadIncident } from '@/lib/incident'
import { closerOf, incidentLength } from '@/lib/incident-text'

export async function generateMetadata({
  params,
}: IncidentPageProps): Promise<Metadata> {
  const { data } = await getIncident(Number((await params).id))
  return { title: data ? `${data.incident.monitorName} 장애` : '장애 상세' }
}

interface IncidentPageProps {
  params: Promise<{ id: string }>
}

/**
 * /incidents/:id 장애 상세 (SCR-06-2 11:14187, 06-4 11:14498): when and why, the checks that
 * opened and closed it, the alerts sent, and the team's 메모.
 */
export default async function IncidentPage({ params }: IncidentPageProps) {
  const id = Number((await params).id)
  const data = Number.isInteger(id) && id > 0 ? await loadIncident(id) : null
  if (!data) notFound()
  const { incident, checks, statusPageId, notice } = data.detail
  const closer = closerOf(incident)
  return (
    <>
      <AdminHeader live={false} title="장애 상세" username={data.username} />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <IncidentHeading
          incident={incident}
          notice={notice}
          now={data.now}
          statusPageId={statusPageId}
          timezone={data.timezone}
        />
        <IncidentChecks
          checks={checks}
          closed={
            closer && incident.resolvedAt
              ? { at: incident.resolvedAt, by: closer }
              : null
          }
          startedAt={incident.startedAt}
          timezone={data.timezone}
        />
        <IncidentDeliveries
          deliveries={data.deliveries}
          length={incidentLength(incident, data.now)}
          monitorName={incident.monitorName}
          startedAt={incident.startedAt}
          timezone={data.timezone}
        />
        <IncidentNote id={incident.id} note={incident.note ?? ''} />
      </VStack>
    </>
  )
}
