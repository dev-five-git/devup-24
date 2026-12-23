import { Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { TextLink } from '@/components/common/TextLink'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { NewNoticeForm } from '@/components/pages/status-pages/[id]/notices/new/NewNoticeForm'
import { UnpublishedBanner } from '@/components/status-page-editor/UnpublishedBanner'
import { incidentStart, loadNotices } from '@/lib/notices'

export const metadata: Metadata = { title: '새 장애 공지' }

interface NewNoticePageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ incident?: string }>
}

/** /status-pages/:id/notices/new 새 장애 공지 (08-4 11:20143); ?incident= from 04-2·06-2. */
export default async function NewNoticePage({
  params,
  searchParams,
}: NewNoticePageProps) {
  const [{ id: raw }, query] = await Promise.all([params, searchParams])
  const id = Number(raw)
  const data = Number.isInteger(id) ? await loadNotices(id) : null
  if (!data) notFound()
  const incidentId = Number(query?.incident) || null
  const start = await incidentStart(incidentId, data.services)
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
        <VStack gap="8px">
          <Flex alignItems="center" h="32px">
            <TextLink
              href={`/status-pages/${id}/notices`}
              icon="caret-left"
              iconPosition="start"
              size="md"
            >
              장애 공지
            </TextLink>
          </Flex>
          <Text as="h2" color="$title" m="0" typography="devup24Heading24Bold">
            새 장애 공지
          </Text>
        </VStack>
        {!data.page.isPublished && <UnpublishedBanner id={id} tab="notices" />}
        <NewNoticeForm
          incidentId={start ? incidentId : null}
          pageId={id}
          services={data.services}
          start={start}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
