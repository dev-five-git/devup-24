import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { abandonLogin } from '@/actions/login'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'
import { AuthShell } from '@/components/layout/AuthShell'
import { AuthTitle } from '@/components/layout/AuthTitle'
import { CommandHelp } from '@/components/login/CommandHelp'
import { SecondStepForm } from '@/components/pages/login/2fa/SecondStepForm'
import { serverApi } from '@/lib/api'
import { msLeft } from '@/lib/lock'
import { PRIVATE_SCREEN } from '@/lib/metadata'

export const metadata: Metadata = { ...PRIVATE_SCREEN, title: '2단계 인증' }

export const dynamic = 'force-dynamic'

/**
 * SCR-02-12 2단계 인증 (31:33848) after a right password, 02-13 with a recovery code (?recovery=1,
 * 31:34020), which is all that is left once secret.key was changed (02-13-2, 60:57384).
 */
export default async function SecondStepPage({
  searchParams,
}: {
  searchParams?: Promise<{ recovery?: string }>
}) {
  const api = await serverApi()
  const [login, setup, query] = await Promise.all([
    api.get('/api/auth/login/two-factor'),
    api.get('/api/setup'),
    searchParams,
  ])
  if (!login.data) redirect('/login?over=1')
  const { expiresAt, secretLost, username } = login.data
  const recovery = secretLost || Boolean(query?.recovery)
  return (
    <AuthShell>
      {recovery ? (
        <AuthTitle title="복구 코드로 로그인">
          2단계 인증을 켤 때 받은 복구 코드 10개 중 하나를 넣어 주세요.
        </AuthTitle>
      ) : (
        <AuthTitle title="2단계 인증">
          인증 앱에 보이는 6자리 번호를 넣어 주세요.
        </AuthTitle>
      )}
      {secretLost && (
        <Notice title="지금은 인증 번호를 확인할 수 없습니다" tone="warning">
          서버의 열쇠 파일이 바뀌었습니다. 로그인한 뒤 2단계 인증을 껐다가 다시
          켜 주세요.
        </Notice>
      )}
      <SecondStepForm
        leftMs={msLeft(expiresAt)}
        recovery={recovery}
        username={username}
      />
      <VStack alignItems="center">
        {!recovery && (
          <TextLink href="/login/2fa?recovery=1" size="touch">
            복구 코드로 로그인
          </TextLink>
        )}
        {recovery && !secretLost && (
          <TextLink href="/login/2fa" size="touch">
            인증 번호로 돌아가기
          </TextLink>
        )}
        {recovery && (
          <CommandHelp
            command={
              setup.data?.disableTwoFactorCommand ?? 'devup24 disable-2fa'
            }
            label="복구 코드도 없나요?"
            size="touch"
            text={`${setup.data?.adminShell ?? '서버'}에서 아래 명령을 실행하면 이 계정의 2단계 인증이 꺼집니다. 그다음에는 비밀번호만으로 로그인할 수 있습니다.`}
            title="복구 코드도 없나요?"
            username={username}
          />
        )}
        {(!recovery || secretLost) && (
          <form action={abandonLogin}>
            <TextLink size="touch" type="submit">
              다른 계정으로 로그인
            </TextLink>
          </form>
        )}
      </VStack>
    </AuthShell>
  )
}
