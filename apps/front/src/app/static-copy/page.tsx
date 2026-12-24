import { Flex, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { Icon } from '@/components/common/Icon'
import { SkipLink } from '@/components/common/SkipLink'
import { PublicFooter } from '@/components/public-status/PublicFooter'
import { PublicHeader } from '@/components/public-status/PublicHeader'
import { PublicStatusView } from '@/components/public-status/PublicStatusView'
import { clock, isoDate } from '@/lib/format'
import { heldPage } from '@/lib/static-copies'
import { COPY_HEADER } from '@/lib/visitor-headers'

async function askedPage() {
  return heldPage((await headers()).get(COPY_HEADER))
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await askedPage()
  if (!page) return { title: '없는 주소' }
  // Nothing of the layout's: its picture and name are Devup24's, at this server's address.
  return {
    applicationName: null,
    description: page.description ?? '지금 상태와 지난 장애를 알려 드립니다.',
    metadataBase: null,
    openGraph: { siteName: page.title, type: 'website' },
    title: { absolute: page.title },
    twitter: { card: 'summary' },
  }
}

/**
 * The 정적 상태 페이지 of a zip (09-X5 124:38842, 124:39585), which lib/static-file.ts asks for and makes
 * a file of. It opens for nobody else.
 */
export default async function StaticCopyPage() {
  const page = await askedPage()
  if (!page) notFound()
  const { footer, logoAlt, logoUrl, poweredBy, timezone, title, updatedAt } =
    page
  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh" pos="relative">
      <SkipLink target="main" />
      <PublicHeader
        language={false}
        logoAlt={logoAlt}
        logoUrl={logoUrl}
        title={title}
      />
      <VStack
        as="main"
        flex="1"
        gap={['24px', null, '32px']}
        id="main"
        maxW="912px"
        outline="none"
        pb={['32px', null, '56px']}
        pt={['20px', null, '48px']}
        px="16px"
        tabIndex={-1}
        w="100%"
      >
        {/* Over 전체 상태: an old outage is not read as one of now (FR-071 2). */}
        <Flex
          bg="$surface"
          border="solid 1px $borderDefault"
          borderRadius="8px"
          gap="8px"
          px="16px"
          py="12px"
        >
          <Icon bg="$sub" name="info" size="16px" />
          <Text
            color="$textDefault"
            flex="1"
            typography="devup24Body14Regular"
            wordBreak="keep-all"
          >
            {`${isoDate(updatedAt, timezone)} ${clock(updatedAt, timezone)}에 만든 사본입니다. 저절로 바뀌지 않습니다.`}
          </Text>
        </Flex>
        <PublicStatusView copy page={page} />
      </VStack>
      <PublicFooter footer={footer} poweredBy={poweredBy} />
    </VStack>
  )
}
