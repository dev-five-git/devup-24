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
  return {
    description: page?.description ?? undefined,
    title: page ? page.title : '상태 페이지를 찾을 수 없습니다',
  }
}

/** SCR-09 공개 상태 페이지: no session; only published pages. */
export default async function PublicStatusPage({ params }: PublicPageProps) {
  const { slug } = await params
  const page = await loadPublicPage(slug)
  if (!page) notFound()
  return <PublicStatus initial={page} slug={slug} />
}
