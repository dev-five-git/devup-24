import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { ChannelsScreen } from '@/components/pages/channels/ChannelsScreen'
import { loadChannels } from '@/lib/channels'

export const metadata: Metadata = { title: '알림 채널' }

/** /channels 알림 채널 (SCR-07 11:14802 ~ 07-6 11:17004, 명세 11:17348). */
export default async function ChannelsPage({
  searchParams,
}: {
  searchParams?: Promise<{ new?: string }>
} = {}) {
  const query = (await searchParams) ?? {}
  const data = await loadChannels()
  return (
    <>
      <AdminHeader live={false} title="알림 채널" username={data.username} />
      <VStack as="main" gap="24px" pb="40px" pt="24px" px="32px">
        <ChannelsScreen
          channels={data.channels}
          customerId={data.customerId}
          now={data.now.toISOString()}
          preview={data.preview}
          smtp={data.smtp}
          startPicking={query.new === '1'}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
