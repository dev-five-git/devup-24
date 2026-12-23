import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AddedFocus } from '@/components/common/AddedFocus'
import { Button } from '@/components/common/Button'
import { FormCard } from '@/components/common/FormCard'
import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { ChangePassword } from '@/components/pages/settings/security/ChangePassword'
import { LoginEvents } from '@/components/pages/settings/security/LoginEvents'
import { TwoFactorCard } from '@/components/pages/settings/security/TwoFactorCard'
import { SettingsTabs } from '@/components/settings/SettingsTabs'
import { EVENTS_PAGE, loadSecurity } from '@/lib/security'

export const metadata: Metadata = { title: '보안 설정' }

/** /settings/security 보안 (SCR-13-2 31:34126, 명세 31:38933): 비밀번호, 2단계 인증, 보안 기록. */
export default async function SecurityPage({
  searchParams,
}: {
  /** more=2: two pages of 보안 기록. */
  searchParams?: Promise<{ more?: string }>
}) {
  const data = await loadSecurity((await searchParams)?.more)
  return (
    <>
      <AdminHeader live={false} title="설정" username={data.username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['8px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <SettingsTabs current="/settings/security" />
        <VStack gap={['16px', null, '24px']} maxW="880px">
          <FormCard
            action={
              <VStack w={['100%', null, 'auto']}>
                <ChangePassword />
              </VStack>
            }
            description="바꾸면 이 브라우저만 남기고 다른 로그인을 모두 끊습니다. API 키는 그대로 씁니다."
            title="비밀번호"
            wrap
          />
          {data.twoFactor && (
            <TwoFactorCard
              status={data.twoFactor}
              timezone={data.timezone}
              username={data.username}
            />
          )}
          <AddedFocus
            button={data.more !== null}
            first={EVENTS_PAGE * (data.pages - 1)}
            presses={data.pages}
          >
            <Box
              bg={['transparent', null, '$surface']}
              border={['none', null, 'solid 1px $borderDefault']}
              borderRadius="12px"
              overflow="hidden"
            >
              <Text
                as="h3"
                color="$title"
                id="login-events-title"
                m="0"
                px={['0', null, '24px']}
                py={['8px', null, '16px']}
                typography="devup24Heading16SemiBold"
              >
                보안 기록 (최근 90일)
              </Text>
              {!data.events && (
                <LoadFailed
                  description="잠시 뒤 다시 시도해 주세요."
                  title="보안 기록을 불러오지 못했습니다"
                />
              )}
              {data.events?.length === 0 && (
                <Text
                  borderTop={['none', null, 'solid 1px $borderDefault']}
                  color="$sub"
                  display="block"
                  px={['0', null, '24px']}
                  py="16px"
                  typography="devup24Body14Regular"
                  wordBreak="keep-all"
                >
                  아직 기록이 없습니다. 다음 로그인부터 남습니다.
                </Text>
              )}
              {data.events && data.events.length > 0 && (
                <LoginEvents events={data.events} timezone={data.timezone} />
              )}
            </Box>
            {data.more && (
              <Flex justifyContent="center">
                <Button
                  href={data.more}
                  icon="caret-down"
                  scroll={false}
                  variant="secondary"
                >
                  더 보기
                </Button>
              </Flex>
            )}
          </AddedFocus>
        </VStack>
      </VStack>
    </>
  )
}
