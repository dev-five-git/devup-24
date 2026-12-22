import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { PublicStatus } from '@/components/pages/status/[slug]/PublicStatus'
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
  return <PublicStatus initial={page} slug={slug} />
}
