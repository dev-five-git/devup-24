import { VStack } from '@devup-ui/react'

import {
  allTags,
  filterMonitors,
  type MonitorFilter,
} from '@/components/dashboard/filter'
import { GettingStarted } from '@/components/dashboard/GettingStarted'
import { MonitorTable } from '@/components/dashboard/MonitorTable'
import { MonitorToolbar } from '@/components/dashboard/MonitorToolbar'
import { RecentEvents } from '@/components/dashboard/RecentEvents'
import { SelectionScope } from '@/components/dashboard/SelectionScope'
import { StatusCounts } from '@/components/dashboard/StatusCounts'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { loadDashboard } from '@/lib/dashboard'

import { bulkAction } from './bulk'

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
        <ConnectionBanner />
        <StatusCounts counts={data.counts} />
        {data.monitors.length === 0 ? (
          <GettingStarted />
        ) : (
          <>
            <MonitorToolbar filter={active} tags={allTags(data.monitors)} />
            <SelectionScope action={bulkAction}>
              <MonitorTable
                now={data.servedAt}
                rows={filterMonitors(data.monitors, active)}
                timezone={data.timezone}
              />
            </SelectionScope>
            <RecentEvents
              events={data.events}
              now={data.servedAt}
              timezone={data.timezone}
            />
          </>
        )}
      </VStack>
    </>
  )
}
