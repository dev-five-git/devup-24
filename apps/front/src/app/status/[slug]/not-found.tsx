import type { Metadata } from 'next'

import { PublicMessage } from '@/components/public-status/PublicMessage'
import { PublicMessageText } from '@/components/public-status/PublicMessageText'
import { saysPoweredBy } from '@/lib/powered-by'

export const metadata: Metadata = {
  title: { absolute: '상태 페이지를 찾을 수 없습니다' },
}

/** 없는 주소 (09-6-2 11:22843). */
export default async function NotFound() {
  return (
    <PublicMessage
      icon="magnifying-glass"
      poweredBy={await saysPoweredBy()}
      title="상태 페이지를 찾을 수 없습니다"
    >
      <PublicMessageText>주소를 다시 확인해 주세요.</PublicMessageText>
    </PublicMessage>
  )
}
