import { VStack } from '@devup-ui/react'

import {
  allTags,
  filterMonitors,
  type MonitorFilter,
} from '@/components/dashboard/filter'
import { MonitorTable } from '@/components/dashboard/MonitorTable'
import { MonitorToolbar } from '@/components/dashboard/MonitorToolbar'
import { RecentEvents } from '@/components/dashboard/RecentEvents'
import { StatusCounts } from '@/components/dashboard/StatusCounts'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { loadDashboard } from '@/lib/dashboard'

interface DashboardProps {
  searchParams?: Promise<MonitorFilter>
}

/** SCR-03 대시보드 (Figma 4:1983). */
export default async function DashboardPage({ searchParams }: DashboardProps) {
  const [data, filter] = await Promise.all([loadDashboard(), searchParams])
  const active = filter ?? {}
  return (
    <>
      <AdminHeader title="대시보드" username={data.username} />
      <VStack as="main" gap="24px" pb="40px" pt="32px" px="32px">
        <StatusCounts counts={data.counts} />
        <MonitorToolbar filter={active} tags={allTags(data.monitors)} />
        <MonitorTable rows={filterMonitors(data.monitors, active)} />
        <RecentEvents
          events={data.events}
          now={data.servedAt}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
