import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { CreateStatusPage } from '@/components/pages/status-pages/CreateStatusPage'
import { StatusPageTable } from '@/components/pages/status-pages/StatusPageTable'
import type { NewThing } from '@/lib/customer'
import { loadStatusPages } from '@/lib/status-pages'

export const metadata: Metadata = { title: '상태 페이지' }

/** /status-pages 상태 페이지 목록 (SCR-08 11:17361, 08-1 11:17596, 명세 11:20647). */
export default async function StatusPagesPage({
  searchParams,
}: {
  searchParams?: Promise<NewThing>
} = {}) {
  const query = (await searchParams) ?? {}
  const data = await loadStatusPages(query.customer)
  return (
    <>
      <AdminHeader live={false} title="상태 페이지" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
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
            고객과 이용자에게 보여 줄 공개 화면입니다.
          </Text>
          <CreateStatusPage
            customer={data.customer}
            customers={data.customers}
            origin={data.origin}
            start={query.new === '1'}
            wide
          />
        </Flex>
        {data.pages ? (
          <StatusPageTable
            customer={data.customer}
            customers={data.customers}
            origin={data.origin}
            pages={data.pages}
          />
        ) : (
          <Box
            bg="$surface"
            border="solid 1px $borderDefault"
            borderRadius="12px"
          >
            <LoadFailed
              description="잠시 뒤 다시 시도해 주세요."
              title="상태 페이지를 불러오지 못했습니다"
            />
          </Box>
        )}
      </VStack>
    </>
  )
}
