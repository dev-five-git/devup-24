import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { ExportCard } from '@/components/pages/settings/config/ExportCard'
import { ImportCard } from '@/components/pages/settings/config/ImportCard'
import { SettingsTabs } from '@/components/settings/SettingsTabs'
import { loadConfigPage } from '@/lib/config-data'

export const metadata: Metadata = { title: '설정 파일' }

/** /settings/config 설정 파일 (SCR-13-5 31:38307, 명세 31:38965): 내보내기, 가져오기. */
export default async function ConfigFilePage() {
  const { current, customers, secrets, username, withPrivate } =
    await loadConfigPage()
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
        <SettingsTabs current="/settings/config" />
        <VStack gap={['16px', null, '24px']} maxW="880px">
          <ExportCard
            customer={current}
            customers={customers}
            withPrivate={withPrivate}
          />
          <ImportCard
            customer={current}
            customers={customers}
            secrets={secrets}
          />
        </VStack>
      </VStack>
    </>
  )
}
