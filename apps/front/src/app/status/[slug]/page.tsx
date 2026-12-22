import { Center, Text, VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { Icon } from '@/components/common/Icon'
import { RemainingTime } from '@/components/common/RemainingTime'
import { SkipLink } from '@/components/common/SkipLink'
import { PasswordForm } from '@/components/pages/status/[slug]/PasswordForm'
import { PublicStatus } from '@/components/pages/status/[slug]/PublicStatus'
import { PublicFooter } from '@/components/public-status/PublicFooter'
import { PublicHeader } from '@/components/public-status/PublicHeader'
import { loadPublicPage } from '@/lib/public-page'

interface PublicPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: PublicPageProps): Promise<Metadata> {
  const { slug } = await params
  const view = await loadPublicPage(slug)
  if (!view) return { title: { absolute: '상태 페이지를 찾을 수 없습니다' } }
  const { door, page } = view
  const { logoAlt, logoUrl, title } = door ?? page
  // Its visitors know the service, not Devup24: its own name and logo, in the tab and when shared.
  return {
    description: door
      ? '비밀번호를 아는 분만 볼 수 있는 상태 페이지입니다.'
      : (page.description ?? '지금 상태와 지난 장애를 알려 드립니다.'),
    openGraph: {
      images: logoUrl ? [{ alt: logoAlt ?? title, url: logoUrl }] : [],
      siteName: title,
      type: 'website',
    },
    // 비공개 페이지는 검색 엔진에 노출하지 않습니다 (FR-036).
    robots:
      door || page.isPrivate ? { follow: false, index: false } : undefined,
    title: { absolute: title },
    // A logo is small and near square; the large card would cut it.
    twitter: { card: 'summary' },
  }
}

/** 09-5-3 72:63051 and 09-5-4 72:63103: whose wrong passwords they were. */
const BLOCKED = {
  address: {
    after:
      '같은 인터넷을 쓰는 다른 사람이 틀렸을 수도 있습니다. 시간이 지나면 저절로 풀립니다.',
    why: '지금 접속한 곳(IP)에서 10분 안에 10번 틀려 10분 동안 막았습니다.',
  },
  page: {
    after: '시간이 지나면 저절로 풀립니다.',
    why: '틀린 비밀번호가 짧은 시간에 너무 많이 들어와 1분 동안 받지 않습니다.',
  },
}

/**
 * SCR-09 공개 상태 페이지: no session; only published pages. A 비공개 one asks for its password
 * first (09-5 31:47863).
 */
export default async function PublicStatusPage({ params }: PublicPageProps) {
  const { slug } = await params
  const view = await loadPublicPage(slug)
  if (!view) notFound()
  const { door, page } = view
  const { footer, logoAlt, logoUrl, poweredBy, title } = door ?? page
  const blocked = door?.block && BLOCKED[door.block.kind]
  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh" pos="relative">
      <SkipLink target="main" />
      <PublicHeader
        logoAlt={logoAlt}
        logoUrl={logoUrl}
        named={Boolean(door)}
        title={title}
      />
      {door ? (
        <VStack
          alignItems="center"
          as="main"
          flex="1"
          id="main"
          outline="none"
          pb={['96px', null, '200px']}
          pt={['48px', null, '120px']}
          px="16px"
          tabIndex={-1}
          w="100%"
        >
          <VStack
            bg="$surface"
            border="solid 1px $borderDefault"
            borderRadius="16px"
            gap="20px"
            maxW="420px"
            p={['24px', null, '32px']}
            w="100%"
          >
            <Center bg="$subtle" borderRadius="24px" boxSize="48px">
              <Icon bg="$sub" name="lock-simple" size="24px" />
            </Center>
            <VStack gap="8px">
              <Text
                as="h1"
                color="$title"
                m="0"
                typography="devup24Heading20SemiBold"
                wordBreak="keep-all"
              >
                {blocked
                  ? '잠시 비밀번호를 넣을 수 없습니다'
                  : '비밀번호를 넣어 주세요'}
              </Text>
              <Text
                color="$sub"
                textWrap="pretty"
                typography="devup24Body14Regular"
                wordBreak="keep-all"
              >
                {blocked
                  ? blocked.why
                  : '이 상태 페이지는 비밀번호를 아는 분만 볼 수 있습니다.'}
              </Text>
            </VStack>
            {door.block && blocked ? (
              <>
                <RemainingTime ms={door.block.seconds * 1000} />
                <Text
                  color="$sub"
                  textWrap="pretty"
                  typography="devup24Caption12Regular"
                  wordBreak="keep-all"
                >
                  {blocked.after}
                </Text>
              </>
            ) : (
              <PasswordForm slug={slug} />
            )}
          </VStack>
        </VStack>
      ) : (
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
          <PublicStatus initial={page} slug={slug} />
        </VStack>
      )}
      <PublicFooter footer={footer} poweredBy={poweredBy} />
    </VStack>
  )
}
