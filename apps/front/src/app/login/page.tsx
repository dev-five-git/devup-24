import { Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { initialLoginState } from '@/actions/login-state'
import { Icon } from '@/components/common/Icon'
import { Notice } from '@/components/common/Notice'
import { RemainingTime } from '@/components/common/RemainingTime'
import { AuthShell } from '@/components/layout/AuthShell'
import { AuthTitle } from '@/components/layout/AuthTitle'
import { CommandHelp } from '@/components/login/CommandHelp'
import { LoginForm } from '@/components/pages/login/LoginForm'
import { serverApi } from '@/lib/api'
import { lockMinutesLeft } from '@/lib/lock'
import { PRIVATE_SCREEN } from '@/lib/metadata'

export const metadata: Metadata = { ...PRIVATE_SCREEN, title: '로그인' }

export const dynamic = 'force-dynamic'

const RESET_PASSWORD_DOC =
  'https://github.com/dev-five-git/devup-24#비밀번호-다시-정하기'

interface LoginPageProps {
  searchParams?: Promise<{
    /** The account is locked (SCR-02-3) or the address blocked (02-3-2) until then. */
    lockedUntil?: string
    blockedUntil?: string
    /** Five minutes passed before the number came (02-12-3). */
    over?: string
    username?: string
  }>
}

/**
 * SCR-02 로그인 (Figma 11:1006 PC 1440, 11:1062 Mobile 360), 02-3 while the account is locked
 * (11:1186) and 02-3-2 while the address is blocked (49:48427).
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const api = await serverApi()
  const [setup, me, query = {}] = await Promise.all([
    api.get('/api/setup'),
    api.get('/api/auth/me'),
    searchParams,
  ])
  if (setup.data?.needsSetup) redirect('/setup')
  if (me.data) redirect('/')
  const { over, username } = query
  const lockedMinutes = lockMinutesLeft(query.lockedUntil)
  const blockedMinutes = lockMinutesLeft(query.blockedUntil)
  const reset = {
    command: setup.data?.resetPasswordCommand ?? 'devup24 reset-password',
    doc: { href: RESET_PASSWORD_DOC, label: '설치 문서: 비밀번호 다시 정하기' },
    text: `${setup.data?.adminShell ?? '서버'}에서 아래 명령을 실행하면 새 임시 비밀번호가 나옵니다. 이 계정의 로그인은 모두 끊깁니다.`,
    title: '비밀번호를 잊었나요?',
  }
  if (lockedMinutes || blockedMinutes)
    return (
      <AuthShell>
        {lockedMinutes ? (
          <AuthTitle title="로그인이 잠겼습니다">
            비밀번호를 5번 틀려 15분 동안 로그인을 막았습니다.
          </AuthTitle>
        ) : (
          <AuthTitle title="잠시 로그인할 수 없습니다">
            지금 접속한 곳(IP)에서 10분 안에 20번 틀려 10분 동안 로그인을
            막았습니다.
          </AuthTitle>
        )}
        <RemainingTime minutes={lockedMinutes ?? blockedMinutes ?? 1} />
        <Flex bg="$subtle" borderRadius="8px" gap="8px" px="16px" py="12px">
          <Icon bg="$sub" name="info" size="16px" />
          <VStack alignItems="flex-start" flex="1" gap="4px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {lockedMinutes
                ? '급하면 서버에서 비밀번호를 다시 정해 바로 로그인할 수 있습니다.'
                : '같은 인터넷을 쓰는 다른 사람이 틀렸을 수도 있습니다. 시간이 지나면 저절로 풀립니다.'}
            </Text>
            {lockedMinutes && (
              <CommandHelp
                {...reset}
                icon="caret-right"
                label="방법 보기"
                size="md"
                username={username}
              />
            )}
          </VStack>
        </Flex>
      </AuthShell>
    )
  return (
    <AuthShell>
      <AuthTitle title="로그인" />
      {over && (
        <Notice title="시간이 지나 처음부터 다시 로그인해 주세요" tone="info">
          비밀번호를 맞힌 뒤 5분 안에 인증 번호를 넣어야 합니다.
        </Notice>
      )}
      <LoginForm
        initialState={{
          values: { ...initialLoginState.values, username: username ?? '' },
        }}
      />
      <Flex justifyContent="center">
        <CommandHelp
          {...reset}
          label="비밀번호를 잊었나요?"
          size="touch"
          usernameInputId="username"
        />
      </Flex>
    </AuthShell>
  )
}
