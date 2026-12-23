import { VStack } from '@devup-ui/react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { Button } from '@/components/common/Button'
import { ReopenCountdown } from '@/components/pages/status-wait/ReopenCountdown'
import { PublicMessage } from '@/components/public-status/PublicMessage'
import { PublicMessageText } from '@/components/public-status/PublicMessageText'
import { withoutBase } from '@/lib/base-path'
import { saysPoweredBy } from '@/lib/powered-by'
import { TOO_MANY_TITLE, TOO_MANY_WHY } from '@/lib/rate-limit'
import { WAIT_FOR_HEADER, WAIT_SECONDS_HEADER } from '@/lib/visitor-headers'

export const metadata: Metadata = { title: { absolute: TOO_MANY_TITLE } }

/**
 * 요청이 너무 많음 (09-6-3 39:40009, 09-6-4 39:40041, NFR-004): what a 상태 페이지 address
 * answers past the limit, with status 429 (lib/request-guard.ts). The browser stays at that
 * address; opened by its own, this one does not exist.
 *
 * The server sends the counting version and, inside <noscript>, the one for a browser without
 * scripts: the number stands still there, so it has a link instead. With scripts nothing moves
 * as the page starts (검수 13:10).
 */
export default async function StatusWaitPage() {
  const asked = await headers()
  const seconds = Number(asked.get(WAIT_SECONDS_HEADER))
  if (!seconds) notFound()
  return (
    <PublicMessage
      icon="hourglass-medium"
      poweredBy={await saysPoweredBy()}
      title={TOO_MANY_TITLE}
    >
      <ReopenCountdown seconds={seconds} />
      <noscript>
        <style>{'#reopens{display:none}'}</style>
        <VStack alignItems="center" gap="16px">
          <PublicMessageText>
            {`${TOO_MANY_WHY}\n${seconds}초 뒤에 다시 열 수 있습니다.`}
          </PublicMessageText>
          <Button
            href={withoutBase(asked.get(WAIT_FOR_HEADER) ?? '/')}
            tall
            variant="secondary"
          >
            다시 열기
          </Button>
        </VStack>
      </noscript>
    </PublicMessage>
  )
}
