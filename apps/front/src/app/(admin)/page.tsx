import { Box, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { FlashToast } from '@/components/common/FlashToast'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { AddressNotice } from '@/components/pages/home/AddressNotice'
import { DashboardList } from '@/components/pages/home/DashboardList'
import { DeliveryBanner } from '@/components/pages/home/DeliveryBanner'
import { GettingStarted } from '@/components/pages/home/GettingStarted'
import { ListMemory } from '@/components/pages/home/ListMemory'
import { MobileStatusCounts } from '@/components/pages/home/MobileStatusCounts'
import { MonitorCards } from '@/components/pages/home/MonitorCards'
import { ProbeBanner } from '@/components/pages/home/ProbeBanner'
import { RecentEvents } from '@/components/pages/home/RecentEvents'
import { SecretsBanner } from '@/components/pages/home/SecretsBanner'
import { StatusCounts } from '@/components/pages/home/StatusCounts'
import { UpdateBanner } from '@/components/pages/home/UpdateBanner'
import { loadDashboard } from '@/lib/dashboard'
import type { MonitorFilter } from '@/lib/filter'

export const metadata: Metadata = { title: '대시보드' }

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
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '32px']}
        px={['16px', null, '32px']}
      >
        {data.warnings.probe && (
          <ProbeBanner
            now={data.servedAt}
            timezone={data.timezone}
            warning={data.warnings.probe}
          />
        )}
        {data.warnings.secrets && (
          <SecretsBanner warning={data.warnings.secrets} />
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
        {data.addressNotice && <AddressNotice />}
        <StatusCounts counts={data.counts} filter={active} />
        <Box display={['block', null, 'none']}>
          <MobileStatusCounts counts={data.counts} />
        </Box>
        {data.monitors.length === 0 ? (
          <GettingStarted customers={data.customers} />
        ) : (
          <>
            <VStack display={['none', null, 'flex']} gap="24px">
              <DashboardList
                key={JSON.stringify(active)}
                customers={data.customers}
                filter={active}
                monitors={data.monitors}
                now={data.servedAt}
                timezone={data.timezone}
              />
              <RecentEvents
                events={data.events}
                now={data.servedAt}
                owners={data.owners}
                timezone={data.timezone}
              />
            </VStack>
            <Box display={['block', null, 'none']}>
              <MonitorCards
                customers={data.customers}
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
