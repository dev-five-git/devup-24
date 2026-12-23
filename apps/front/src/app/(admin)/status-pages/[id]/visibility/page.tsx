import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AdminHeader } from '@/components/layout/AdminHeader'
import { VisibilityForm } from '@/components/pages/status-pages/[id]/visibility/VisibilityForm'
import { EditorHeader } from '@/components/status-page-editor/EditorHeader'
import { EditorTabs } from '@/components/status-page-editor/EditorTabs'
import { loadVisibility, openPath } from '@/lib/status-pages'

export const metadata: Metadata = { title: '공개 설정' }

/** The moment the page was drawn: a look of today reads as its time alone. */
function drawnAt() {
  return new Date()
}

interface VisibilityPageProps {
  params: Promise<{ id: string }>
  /** password: from [다시 넣기] (13-5-9); publish: from [공개 설정 열기] (08-8-4). */
  searchParams?: Promise<{ focus?: string }>
}

/** /status-pages/:id/visibility 상태 페이지 편집 · 공개 설정 (08-6 31:46399). */
export default async function VisibilityPage({
  params,
  searchParams,
}: VisibilityPageProps) {
  const id = Number((await params).id)
  const focus = (await searchParams)?.focus
  const data = Number.isInteger(id) ? await loadVisibility(id) : null
  if (!data) notFound()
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
        <EditorTabs current="visibility" id={id} />
        <VisibilityForm
          address={data.address}
          focus={focus}
          id={id}
          initial={data.visibility}
          loadedAt={drawnAt()}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
