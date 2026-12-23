import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { BackupCard } from '@/components/pages/settings/data/BackupCard'
import { RetentionCard } from '@/components/pages/settings/data/RetentionCard'
import { SettingsTabs } from '@/components/settings/SettingsTabs'
import { cleanupLines } from '@/lib/cleanup'
import { loadDataSettings } from '@/lib/data-settings'

export const metadata: Metadata = { title: '데이터 설정' }

/** /settings/data 설정 · 데이터 (SCR-13-4 31:37753, 360 96:36221). */
export default async function DataSettingsPage() {
  const { data, now, timezone, username } = await loadDataSettings()
  return (
    <>
      <AdminHeader live={false} title="설정" username={username} />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['8px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <SettingsTabs current="/settings/data" />
        <VStack gap={['16px', null, '24px']} maxW="880px">
          <RetentionCard
            checkDays={data.checkDays}
            lines={cleanupLines(data, timezone, now)}
            summaryDays={data.summaryDays}
          />
          <BackupCard postgres={data.postgres} />
        </VStack>
      </VStack>
    </>
  )
}
