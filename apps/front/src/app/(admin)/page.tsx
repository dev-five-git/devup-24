import { Box, VStack } from '@devup-ui/react'

import { FlashToast } from '@/components/common/FlashToast'
import { DeliveryBanner } from '@/components/dashboard/DeliveryBanner'
import {
  allTags,
  filterMonitors,
  type MonitorFilter,
} from '@/components/dashboard/filter'
import { GettingStarted } from '@/components/dashboard/GettingStarted'
import { MobileStatusCounts } from '@/components/dashboard/MobileStatusCounts'
import { MonitorCards } from '@/components/dashboard/MonitorCards'
import { MonitorTable } from '@/components/dashboard/MonitorTable'
import { MonitorToolbar } from '@/components/dashboard/MonitorToolbar'
import { ProbeBanner } from '@/components/dashboard/ProbeBanner'
import { RecentEvents } from '@/components/dashboard/RecentEvents'
import { SelectionScope } from '@/components/dashboard/SelectionScope'
import { StatusCounts } from '@/components/dashboard/StatusCounts'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { ListMemory } from '@/components/layout/ListMemory'
import { UpdateBanner } from '@/components/layout/UpdateBanner'
import { loadDashboard } from '@/lib/dashboard'

import { bulkAction } from './bulk'

interface DashboardProps {
  /** deleted=1: back from 04-6 감시 대상 삭제. */
  searchParams?: Promise<MonitorFilter & { deleted?: string }>
}

/**
 * SCR-03 대시보드 (Figma 4:1983). Mobile 360 (11:8097) shows the four-card summary and monitor
 * cards; search, filters, selection and 최근 이벤트 are PC only (명세 11:11591).
 */
export default async function DashboardPage({ searchParams }: DashboardProps) {
  const [data, filter] = await Promise.all([loadDashboard(), searchParams])
  const { deleted, ...active } = filter ?? {}
  return (
    <>
      <AdminHeader title="대시보드" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, null, null, '24px']}
        pb={['24px', null, null, null, '40px']}
        pt={['16px', null, null, null, '32px']}
        px={['16px', null, null, null, '32px']}
      >
        {data.warnings.probe && (
          <ProbeBanner
            now={data.servedAt}
            timezone={data.timezone}
            warning={data.warnings.probe}
          />
        )}
        {data.warnings.delivery && (
          <DeliveryBanner
            now={data.servedAt}
            timezone={data.timezone}
            warning={data.warnings.delivery}
          />
        )}
        <ConnectionBanner />
        <UpdateBanner update={data.update} />
        <StatusCounts counts={data.counts} filter={active} />
        <Box display={['block', null, null, null, 'none']}>
          <MobileStatusCounts counts={data.counts} />
        </Box>
        {data.monitors.length === 0 ? (
          <GettingStarted />
        ) : (
          <>
            <VStack display={['none', null, null, null, 'flex']} gap="24px">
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
            </VStack>
            <Box display={['block', null, null, null, 'none']}>
              <MonitorCards
                now={data.servedAt}
                rows={data.monitors}
                timezone={data.timezone}
              />
            </Box>
          </>
        )}
      </VStack>
      {deleted === '1' && <FlashToast param="deleted" text="삭제했습니다" />}
      <ListMemory />
    </>
  )
}
