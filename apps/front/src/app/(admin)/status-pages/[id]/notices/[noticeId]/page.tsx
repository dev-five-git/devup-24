import { Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { TextLink } from '@/components/common/TextLink'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { NoticeStateBadge } from '@/components/notices/NoticeStateBadge'
import { EditNoticeTitle } from '@/components/pages/status-pages/[id]/notices/[noticeId]/EditNoticeTitle'
import { NoticeEditor } from '@/components/pages/status-pages/[id]/notices/[noticeId]/NoticeEditor'
import { UnpublishedBanner } from '@/components/status-page-editor/UnpublishedBanner'
import { loadNotices } from '@/lib/notices'

export const metadata: Metadata = { title: '장애 공지' }

interface NoticePageProps {
  params: Promise<{ id: string; noticeId: string }>
}

/** /status-pages/:id/notices/:noticeId 공지 (08-5 11:20377): 기록, 새 기록, 공지 삭제. */
export default async function NoticePage({ params }: NoticePageProps) {
  const { id: raw, noticeId: rawNotice } = await params
  const id = Number(raw)
  const noticeId = Number(rawNotice)
  const data = Number.isInteger(id) ? await loadNotices(id) : null
  const notice = data?.notices?.find((n) => n.id === noticeId)
  if (!data || !notice) notFound()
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
          {/* On a phone the button goes under a title it has no room beside. */}
          <Flex
            alignItems="center"
            columnGap="12px"
            flexWrap={['wrap', 'nowrap']}
            rowGap="4px"
          >
            <Text
              as="h2"
              color="$title"
              m="0"
              typography="devup24Heading24Bold"
            >
              {notice.title}
            </Text>
            <NoticeStateBadge state={notice.state} tone="current" />
            {/* Opening it reads the current title and services; no key, so its toast stays. */}
            <EditNoticeTitle
              notice={notice}
              pageId={id}
              services={data.services}
            />
          </Flex>
        </VStack>
        {!data.page.isPublished && <UnpublishedBanner id={id} tab="notices" />}
        {/* No key: the toast of a 기록 added stays while the list grows. */}
        <NoticeEditor
          notice={notice}
          pageId={id}
          published={data.page.isPublished}
          services={data.services}
          timezone={data.timezone}
        />
      </VStack>
    </>
  )
}
