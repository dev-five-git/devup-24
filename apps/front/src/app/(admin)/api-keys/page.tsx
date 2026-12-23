import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { IssueButton } from '@/components/pages/api-keys/IssueButton'
import { KeyTable } from '@/components/pages/api-keys/KeyTable'
import { KeyWindows } from '@/components/pages/api-keys/KeyWindows'
import { loadApiKeys } from '@/lib/api-keys-data'

export const metadata: Metadata = { title: 'API 키' }

/** /api-keys API 키 (SCR-12 31:39150 ~ 12-5, 명세 31:43252). */
export default async function ApiKeysPage() {
  const {
    current,
    customers,
    installZone,
    keys,
    servedAt,
    timezone,
    username,
  } = await loadApiKeys()
  return (
    <>
      <AdminHeader live={false} title="API 키" username={username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <KeyWindows
          customer={current}
          customers={customers}
          installZone={installZone}
          loadedAt={servedAt}
        >
          {/* 목록 머리 (명세 32:26393): under 600 the line on its own, the button full width under it. */}
          <Flex
            alignItems={['stretch', 'center']}
            flexDir={['column', 'row']}
            gap="16px"
          >
            <Text
              color={['$textDefault', '$sub']}
              flex="1"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              다른 프로그램이 Devup24를 쓰게 하는 출입증입니다. 필요한 만큼만
              권한을 주세요.
            </Text>
            <IssueButton />
          </Flex>
          {keys ? (
            <KeyTable
              customers={current ? null : customers}
              keys={keys}
              now={servedAt}
              timezone={timezone}
            />
          ) : (
            <Box
              bg="$surface"
              border="solid 1px $borderDefault"
              borderRadius="12px"
            >
              <LoadFailed
                description="잠시 뒤 다시 시도해 주세요."
                title="API 키를 불러오지 못했습니다"
              />
            </Box>
          )}
        </KeyWindows>
      </VStack>
    </>
  )
}
