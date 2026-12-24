import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { FormCard } from '@/components/common/FormCard'
import { Icon } from '@/components/common/Icon'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { DownloadRow } from '@/components/pages/status-pages/[id]/static/DownloadRow'
import { EditorHeader } from '@/components/status-page-editor/EditorHeader'
import { EditorTabs } from '@/components/status-page-editor/EditorTabs'
import { UnpublishedBanner } from '@/components/status-page-editor/UnpublishedBanner'
import { loadStaticExport, openPath } from '@/lib/status-pages'

export const metadata: Metadata = { title: '정적 내보내기' }

interface StaticExportPageProps {
  params: Promise<{ id: string }>
}

/**
 * /status-pages/:id/static 상태 페이지 편집 · 정적 내보내기 (08-X1 30:13710, 08-X1-3 123:35669). Its [사용]
 * switch and 자동 올리기 come with the uploads (FR-071 9, 2단계).
 */
export default async function StaticExportPage({
  params,
}: StaticExportPageProps) {
  const id = Number((await params).id)
  const data = Number.isInteger(id) ? await loadStaticExport(id) : null
  if (!data) notFound()
  const { isPrivate, page, username } = data
  return (
    <>
      <AdminHeader live={false} title="상태 페이지 편집" username={username} />
      <VStack
        as="main"
        gap="24px"
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <EditorHeader
          path={openPath(page)}
          published={page.isPublished}
          title={page.title}
        />
        <EditorTabs current="static" id={id} />
        <VStack gap={['16px', null, '24px']} maxW="880px">
          {!page.isPublished && <UnpublishedBanner id={id} tab="static" />}
          <FormCard
            description="이 상태 페이지를 HTML 파일로 만들어 내려받습니다. 내용은 공개 화면과 같고, 만든 시각의 상태를 보여 줍니다."
            title="정적 상태 페이지"
          >
            {/* 08-X1-2 30:14168. */}
            {page.isPublished && isPrivate && (
              <Flex
                bg="$subtle"
                borderRadius="8px"
                gap="8px"
                px="16px"
                py="12px"
              >
                <Icon bg="$sub" name="lock-simple" size="16px" />
                <Text
                  color="$textDefault"
                  flex="1"
                  textWrap="pretty"
                  typography="devup24Body14Regular"
                  wordBreak="keep-all"
                >
                  비공개 상태 페이지는 정적 파일로 내보낼 수 없습니다. 공개
                  설정에서 비공개를 끄면 쓸 수 있습니다.
                </Text>
              </Flex>
            )}
            <Box bg="$borderDefault" h="1px" />
            <DownloadRow
              id={id}
              why={
                page.isPublished
                  ? isPrivate
                    ? '비공개 상태 페이지는 내려받을 수 없습니다.'
                    : undefined
                  : '게시하지 않은 상태 페이지는 내려받을 수 없습니다.'
              }
            />
          </FormCard>
        </VStack>
      </VStack>
    </>
  )
}
