import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { RetentionCard } from '@/components/pages/settings/RetentionCard'
import { SmtpCard } from '@/components/pages/settings/SmtpCard'
import { serverApi } from '@/lib/api'
import { RETENTION_DEFAULT } from '@/lib/retention'

export const metadata: Metadata = { title: '설정' }

/**
 * /settings 설정 (명세 11:23952): 1차는 메일 서버와 확인 기록 보관 기간 두 카드만 두고, 카드마다
 * 따로 저장합니다 (API가 나뉘어 있음).
 */
export default async function SettingsPage() {
  const api = await serverApi()
  const [me, settings] = await Promise.all([
    api.get('/api/auth/me'),
    api.get('/api/settings'),
  ])
  return (
    <>
      <AdminHeader
        live={false}
        title="설정"
        username={me.data?.username ?? ''}
      />
      <VStack
        as="main"
        gap="16px"
        maxW="944px"
        pb="40px"
        pt="24px"
        px={['16px', null, '32px']}
      >
        <SmtpCard saved={settings.data?.smtp ?? null} />
        <RetentionCard
          days={settings.data?.retentionDays ?? RETENTION_DEFAULT}
        />
      </VStack>
    </>
  )
}
