import { Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { CopyField } from '@/components/common/CopyField'
import { RemainingTime } from '@/components/common/RemainingTime'
import { AuthShell } from '@/components/layout/AuthShell'
import { SetupForm } from '@/components/pages/setup/SetupForm'
import { serverApi } from '@/lib/api'
import { msLeft } from '@/lib/lock'
import { PRIVATE_SCREEN } from '@/lib/metadata'
import { timezoneOptions } from '@/lib/timezone-options'

export const metadata: Metadata = { ...PRIVATE_SCREEN, title: '처음 설정' }

export const dynamic = 'force-dynamic'

/** SCR-01 처음 설정 (Figma 11:787); SCR-01-3 while the code form is locked (11:959). */
export default async function SetupPage() {
  const api = await serverApi()
  const { data } = await api.get('/api/setup')
  if (data && !data.needsSetup) redirect('/login')

  return (
    <AuthShell>
      {data?.lockedUntil ? (
        <>
          <VStack gap="8px">
            <Text
              as="h1"
              color="$title"
              m="0"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Heading24Bold"
              wordBreak="keep-all"
            >
              잠시 후 다시 시도해 주세요
            </Text>
            <Text
              color="$sub"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              설치 확인 코드를 5번 틀려 10분 동안 입력을 막았습니다.
            </Text>
          </VStack>
          <RemainingTime ms={msLeft(data.lockedUntil)} />
          <VStack gap="8px">
            <Text
              color="$textDefault"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              {`코드를 찾을 수 없으면 ${data.adminShell ?? '서버'}에서 아래 명령으로 새 코드를 만들 수 있습니다.`}
            </Text>
            <CopyField command={data.setupCodeCommand} />
          </VStack>
        </>
      ) : (
        <>
          <VStack gap="8px">
            <Text
              as="h1"
              color="$title"
              m="0"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Heading24Bold"
              wordBreak="keep-all"
            >
              처음 설정
            </Text>
            <Text
              color="$sub"
              overflowWrap="break-word"
              textWrap="pretty"
              typography="devup24Body14Regular"
              wordBreak="keep-all"
            >
              관리자 계정과 기본 설정을 정하면 바로 쓸 수 있습니다.
            </Text>
          </VStack>
          <SetupForm
            setupCodeCommand={data?.setupCodeCommand}
            shell={data?.adminShell}
            timezones={timezoneOptions()}
          />
        </>
      )}
    </AuthShell>
  )
}
