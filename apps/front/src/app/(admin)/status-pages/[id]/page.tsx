import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { StatusPageEditor } from '@/components/pages/status-pages/[id]/StatusPageEditor'
import { EditorHeader } from '@/components/status-page-editor/EditorHeader'
import { EditorTabs } from '@/components/status-page-editor/EditorTabs'
import { UnpublishedBanner } from '@/components/status-page-editor/UnpublishedBanner'
import { fromDetail } from '@/lib/status-page-editor'
import { loadEditor, openPath } from '@/lib/status-pages'
import { timezoneOptions } from '@/lib/timezone-options'

export const metadata: Metadata = { title: '상태 페이지 편집' }

interface EditPageProps {
  params: Promise<{ id: string }>
}

/** /status-pages/:id 상태 페이지 편집 · 내용 (08-2 11:17869, 명세 11:20658). */
export default async function EditStatusPage({ params }: EditPageProps) {
  const id = Number((await params).id)
  const data = Number.isInteger(id) ? await loadEditor(id) : null
  if (!data) notFound()
  const names = new Map(data.monitors.map((m) => [m.id, m.name]))
  return (
    <>
      <AdminHeader
        live={false}
        title="상태 페이지 편집"
        username={data.username}
      />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <EditorHeader
          path={openPath(data.page)}
          published={data.page.isPublished}
          title={data.page.title}
        />
        <EditorTabs current="content" id={id} />
        {!data.page.isPublished && <UnpublishedBanner id={id} tab="content" />}
        <StatusPageEditor
          customerId={data.page.customerId}
          id={id}
          initial={fromDetail(data.page, names, data.installZone)}
          monitors={data.monitors}
          origin={data.origin}
          preview={data.preview}
          timezones={timezoneOptions()}
        />
      </VStack>
    </>
  )
}
