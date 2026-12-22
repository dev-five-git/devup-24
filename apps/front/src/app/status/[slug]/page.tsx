import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { SkipLink } from '@/components/common/SkipLink'
import { PublicStatus } from '@/components/pages/status/[slug]/PublicStatus'
import { PublicFooter } from '@/components/public-status/PublicFooter'
import { PublicHeader } from '@/components/public-status/PublicHeader'
import { loadPublicPage } from '@/lib/public-status'

interface PublicPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: PublicPageProps): Promise<Metadata> {
  const { slug } = await params
  const page = await loadPublicPage(slug)
  if (!page) return { title: { absolute: '상태 페이지를 찾을 수 없습니다' } }
  // Its visitors know the service, not Devup24: its own name and logo, in the tab and when shared.
  return {
    description: page.description ?? '지금 상태와 지난 장애를 알려 드립니다.',
    openGraph: {
      images: page.logoUrl
        ? [{ alt: page.logoAlt ?? page.title, url: page.logoUrl }]
        : [],
      siteName: page.title,
      type: 'website',
    },
    title: { absolute: page.title },
    // A logo is small and near square; the large card would cut it.
    twitter: { card: 'summary' },
  }
}

/** SCR-09 공개 상태 페이지: no session; only published pages. */
export default async function PublicStatusPage({ params }: PublicPageProps) {
  const { slug } = await params
  const page = await loadPublicPage(slug)
  if (!page) notFound()
  return (
    <VStack alignItems="center" bg="$canvas" minH="100dvh" pos="relative">
      <SkipLink target="main" />
      <PublicHeader
        logoAlt={page.logoAlt}
        logoUrl={page.logoUrl}
        title={page.title}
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
        <PublicStatus initial={page} slug={slug} />
      </VStack>
      <PublicFooter footer={page.footer} />
    </VStack>
  )
}
