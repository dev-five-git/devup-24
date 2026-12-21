import { Box, Flex, Text, VStack } from '@devup-ui/react'
import { notFound } from 'next/navigation'

import { timezoneOptions } from '@/app/setup/timezones'
import { Button } from '@/components/common/Button'
import { TextLink } from '@/components/common/TextLink'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { EditorTabs } from '@/components/status-page-editor/EditorTabs'
import { StatusPageEditor } from '@/components/status-page-editor/StatusPageEditor'
import { fromDetail } from '@/lib/status-page-editor'
import { loadEditor } from '@/lib/status-pages'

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
      <VStack as="main" gap="24px" pb="40px" pt="24px" px="32px">
        <VStack gap="8px">
          <Flex alignItems="center" h="32px">
            <TextLink
              href="/status-pages"
              icon="caret-left"
              iconPosition="start"
              size="md"
            >
              상태 페이지
            </TextLink>
          </Flex>
          <Flex alignItems="center" gap="12px">
            <Text
              as="h2"
              color="$title"
              m="0"
              typography="devup24Heading24Bold"
            >
              {data.page.title}
            </Text>
            <Box flex="1" />
            <Button
              external
              href={data.page.path}
              icon="arrow-up-right"
              variant="secondary"
            >
              공개 화면 열기
            </Button>
          </Flex>
        </VStack>
        <EditorTabs current="content" id={id} />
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
