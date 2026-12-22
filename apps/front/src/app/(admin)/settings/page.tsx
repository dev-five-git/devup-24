import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { AddressCard } from '@/components/pages/settings/AddressCard'
import { RetentionCard } from '@/components/pages/settings/RetentionCard'
import { SmtpCard } from '@/components/pages/settings/SmtpCard'
import { UpdateCard } from '@/components/pages/settings/UpdateCard'
import { SettingsTabs } from '@/components/settings/SettingsTabs'
import { loadSettings } from '@/lib/settings'

export const metadata: Metadata = { title: '설정' }

/**
 * /settings 설정 (명세 11:23952, 일반 31:38945): 외부 접속 주소, 메일 서버, 확인 기록 보관 기간과
 * 새 버전 확인을 카드마다 따로 저장합니다 (API가 나뉘어 있음).
 */
export default async function SettingsPage({
  searchParams,
}: {
  /** focus=password: from [다시 넣기] of the mail server (03-D3-2). */
  searchParams?: Promise<{ focus?: string }>
} = {}) {
  const focus = (await searchParams)?.focus
  const data = await loadSettings()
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
        <SettingsTabs current="/settings" />
        <VStack gap={['16px', null, '24px']} maxW="880px">
          <AddressCard
            jobs={data.jobs}
            saved={data.externalUrl}
            timezone={data.timezone}
          />
          <SmtpCard focusPassword={focus === 'password'} saved={data.smtp} />
          <RetentionCard days={data.retentionDays} />
          {data.update && (
            <UpdateCard
              now={data.now}
              timezone={data.timezone}
              update={data.update}
            />
          )}
        </VStack>
      </VStack>
    </>
  )
}
