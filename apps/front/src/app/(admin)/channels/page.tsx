import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { AddChannel } from '@/components/pages/channels/AddChannel'
import { ChannelTable } from '@/components/pages/channels/ChannelTable'
import { ChannelWindows } from '@/components/pages/channels/ChannelWindows'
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
        <ChannelWindows
          customer={data.customer}
          customers={data.customers}
          editing={data.editing}
          preview={data.preview}
          smtp={data.smtp}
          startPicking={query.new === '1'}
        >
          {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
          <Flex
            alignItems={['stretch', 'center']}
            flexDir={['column', 'row']}
            gap={['12px', '8px']}
          >
            <Text
              color="$textDefault"
              flex="1"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              장애가 나면 알림을 받을 곳입니다.
            </Text>
            <AddChannel />
          </Flex>
          {data.channels ? (
            <ChannelTable
              channels={data.channels}
              customers={data.customers}
              now={data.now}
              timezone={data.timezone}
            />
          ) : (
            <Box
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
            >
              <LoadFailed
                description="잠시 뒤 다시 시도해 주세요."
                title="알림 채널을 불러오지 못했습니다"
              />
            </Box>
          )}
        </ChannelWindows>
      </VStack>
    </>
  )
}
