import { Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthShell } from '@/components/layout/AuthShell'
import { SetupForm } from '@/components/pages/setup/SetupForm'
import { SetupLocked } from '@/components/pages/setup/SetupLocked'
import { serverApi } from '@/lib/api'
import { remainingMinutes } from '@/lib/lock'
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
        <SetupLocked
          command={data.setupCodeCommand}
          minutes={remainingMinutes(data.lockedUntil)}
          shell={data.adminShell}
        />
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
