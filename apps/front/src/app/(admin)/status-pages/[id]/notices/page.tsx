import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { Button } from '@/components/common/Button'
import { FlashToast } from '@/components/common/FlashToast'
import { LoadFailed } from '@/components/common/LoadFailed'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { NoticeTable } from '@/components/pages/status-pages/[id]/notices/NoticeTable'
import { EditorHeader } from '@/components/status-page-editor/EditorHeader'
import { EditorTabs } from '@/components/status-page-editor/EditorTabs'
import { UnpublishedBanner } from '@/components/status-page-editor/UnpublishedBanner'
import { loadNotices } from '@/lib/notices'
import { openPath } from '@/lib/status-pages'

export const metadata: Metadata = { title: '장애 공지' }

/** The moment the page was drawn: 마지막 기록 reads as today's time or a date from it. */
function loadedAt() {
  return new Date()
}

interface NoticesPageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ posted?: string; deleted?: string }>
}

/** /status-pages/:id/notices 상태 페이지 편집 · 장애 공지 (08-2 11:19865). */
export default async function NoticesPage({
  params,
  searchParams,
}: NoticesPageProps) {
  const [{ id: raw }, query] = await Promise.all([params, searchParams])
  const id = Number(raw)
  const data = Number.isInteger(id) ? await loadNotices(id) : null
  if (!data) notFound()
  const now = loadedAt()
  const active = (data.notices ?? []).filter((n) => n.resolvedAt === null)
  const past = (data.notices ?? []).filter((n) => n.resolvedAt !== null)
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
        <EditorTabs current="notices" id={id} />
        {!data.page.isPublished && <UnpublishedBanner id={id} tab="notices" />}
        {data.notices === null ? (
          <Box
            bg="$surface"
            border="solid 1px $borderDefault"
            borderRadius="12px"
          >
            <LoadFailed
              description="잠시 뒤 다시 시도해 주세요."
              title="장애 공지를 불러오지 못했습니다"
            />
          </Box>
        ) : (
          <>
            <VStack gap="12px">
              <Flex alignItems="center">
                <Text
                  as="h3"
                  color="$title"
                  flex="1"
                  m="0"
                  typography="devup24Heading16SemiBold"
                >
                  진행 중
                </Text>
                <Button
                  href={`/status-pages/${id}/notices/new`}
                  icon="plus"
                  variant="primary"
                >
                  새 공지
                </Button>
              </Flex>
              <NoticeTable
                notices={active}
                now={now}
                pageId={id}
                past={false}
                timezone={data.timezone}
              />
            </VStack>
            <VStack gap="12px">
              <Text
                as="h3"
                color="$title"
                m="0"
                typography="devup24Heading16SemiBold"
              >
                지난 공지 (최근 90일)
              </Text>
              <NoticeTable
                notices={past}
                now={now}
                pageId={id}
                past
                timezone={data.timezone}
              />
            </VStack>
          </>
        )}
      </VStack>
      {query?.posted === '1' && (
        <FlashToast
          param="posted"
          text={
            data.page.isPublished
              ? '공지를 게시했습니다'
              : '공지를 저장했습니다'
          }
        />
      )}
      {query?.deleted === '1' && (
        <FlashToast param="deleted" text="공지를 삭제했습니다" />
      )}
    </>
  )
}
