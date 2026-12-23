import { Box, Flex, Text, VStack } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/common/Button'
import { Notice } from '@/components/common/Notice'
import { TextLink } from '@/components/common/TextLink'
import { AdminHeader } from '@/components/layout/AdminHeader'
import { DocsNav } from '@/components/pages/api-docs/DocsNav'
import { serverApi } from '@/lib/api'
import { API_DOCS } from '@/lib/api-docs'
import { loadDocsAddress } from '@/lib/api-docs-data'

/** The file of the addresses for other tools (public/, written by apis/api/src/v1/docs.rs). */
const FILE = '/devup24-openapi.json'

/** /api-docs API 문서 (SCR-14 99:23001 ~ 14-6, 명세 99:28249): its chapters around each of them. */
export default async function ApiDocsLayout({
  children,
}: {
  children: ReactNode
}) {
  const [me, { known }] = await Promise.all([
    serverApi().then((api) => api.get('/api/auth/me')),
    loadDocsAddress(),
  ])
  return (
    <>
      <AdminHeader
        live={false}
        title="API 문서"
        username={me.data?.username ?? ''}
      />
      <VStack
        as="main"
        gap={['16px', null, '24px']}
        pb={['24px', null, '40px']}
        pt={['16px', null, '24px']}
        px={['16px', null, '32px']}
      >
        <Flex
          alignItems={['flex-start', null, 'center']}
          flexDir={['column', null, 'row']}
          gap="16px"
        >
          <Text
            color="$textDefault"
            flex="1"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            다른 프로그램에서 Devup24를 쓰는 방법입니다.
          </Text>
          <Box display={['none', null, 'block']}>
            <Button
              download
              href={FILE}
              icon="download-simple"
              variant="secondary"
            >
              OpenAPI 파일 내려받기
            </Button>
          </Box>
          <Box display={['block', null, 'none']}>
            <TextLink download href={FILE} icon="download-simple" size="touch">
              OpenAPI 파일 내려받기
            </TextLink>
          </Box>
        </Flex>
        <Flex
          flexDir={['column', null, null, null, 'row']}
          gap={['16px', null, '24px', null, '32px']}
        >
          <DocsNav
            chapters={[
              {
                entries: [
                  { href: '/api-docs', label: '시작하기' },
                  { href: '/api-docs/rules', label: '공통 규칙' },
                ],
                title: '시작',
              },
              {
                entries: API_DOCS.groups.map((g) => ({
                  count: g.ops.length,
                  href: `/api-docs/${g.id}`,
                  label: g.name,
                })),
                title: '주소 목록',
              },
              {
                entries: [
                  { href: '/api-docs/webhook', label: '웹훅으로 받는 내용' },
                ],
                title: '웹훅',
              },
            ]}
          />
          <VStack flex="1" gap={['12px', null, '16px']} minW="0">
            {!known && (
              <Notice
                action={
                  <Button
                    href="/settings#external-url"
                    size="sm"
                    stacked
                    variant="secondary"
                  >
                    설정에서 넣기
                  </Button>
                }
                title="외부 접속 주소가 비어 있어 예시에 지금 연 주소를 적었습니다"
                tone="info"
              >
                다른 컴퓨터에서 쓰려면 외부 접속 주소를 먼저 넣어 주세요.
              </Notice>
            )}
            {children}
          </VStack>
        </Flex>
      </VStack>
    </>
  )
}
