import type { Metadata } from 'next'

import { PublicNotFound } from '@/components/pages/status/[slug]/PublicNotFound'

export const metadata: Metadata = {
  title: { absolute: '상태 페이지를 찾을 수 없습니다' },
}

/** 없는 주소 (09-6-2 11:22843). */
export default function NotFound() {
  return <PublicNotFound />
}
