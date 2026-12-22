import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { AddCustomer } from '@/components/pages/customers/AddCustomer'
import { CustomerTable } from '@/components/pages/customers/CustomerTable'
import { CustomerWindows } from '@/components/pages/customers/CustomerWindows'
import { serverApi } from '@/lib/api'
import { timezoneOptions } from '@/lib/timezone-options'

export const metadata: Metadata = { title: '고객 관리' }

/** /customers 고객 관리 (SCR-11 31:41922 ~ 11-3 31:42806, 명세 31:43240). */
export default async function CustomersPage() {
  const api = await serverApi()
  const [me, settings, customers] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
    api.get('/api/customers'),
  ])
  const installZone = settings.data?.timezone ?? 'Asia/Seoul'
  return (
    <>
      <AdminHeader
        live={false}
        title="고객 관리"
        username={me.data?.username ?? ''}
      />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <CustomerWindows
          installZone={installZone}
          timezones={timezoneOptions()}
        >
          {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
          <Flex
            alignItems={['stretch', 'center']}
            flexDir={['column', 'row']}
            gap={['12px', '16px']}
          >
            <Text
              color="$sub"
              flex="1"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              유지관리 고객마다 감시 대상·알림 채널·상태 페이지를 나눠
              관리합니다.
            </Text>
            <AddCustomer />
          </Flex>
          {customers.data ? (
            <CustomerTable
              customers={customers.data}
              installZone={installZone}
            />
          ) : (
            <Box
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
            >
              <LoadFailed
                description="잠시 뒤 다시 시도해 주세요."
                title="고객을 불러오지 못했습니다"
              />
            </Box>
          )}
        </CustomerWindows>
      </VStack>
    </>
  )
}
