import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { ChannelsScreen } from '@/components/pages/channels/ChannelsScreen'
import { loadChannels } from '@/lib/channels'
import type { NewThing } from '@/lib/customer'

export const metadata: Metadata = { title: '알림 채널' }

/** /channels 알림 채널 (SCR-07 11:14802 ~ 07-6 11:17004, 명세 11:17348). */
export default async function ChannelsPage({
  searchParams,
}: {
  /** edit=3: that channel's window at once, from [다시 넣기] (03-D3-2). */
  searchParams?: Promise<NewThing & { edit?: string }>
} = {}) {
  const query = (await searchParams) ?? {}
  const data = await loadChannels(query.customer, query.edit)
  return (
    <>
      <AdminHeader live={false} title="알림 채널" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <ChannelsScreen
          channels={data.channels}
          customer={data.customer}
          customers={data.customers}
          editing={data.editing}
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
