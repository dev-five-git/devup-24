import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { TooManyRequests } from '@/components/pages/status-wait/TooManyRequests'
import { withoutBase } from '@/lib/base-path'
import { TOO_MANY_TITLE } from '@/lib/rate-limit'
import { WAIT_FOR_HEADER, WAIT_SECONDS_HEADER } from '@/lib/visitor'

export const metadata: Metadata = { title: { absolute: TOO_MANY_TITLE } }

/**
 * What a 상태 페이지 address answers past the limit, with status 429 (lib/request-guard.ts). The
 * browser stays at that address; opened by its own, this one does not exist.
 */
export default async function StatusWaitPage() {
  const asked = await headers()
  const seconds = Number(asked.get(WAIT_SECONDS_HEADER))
  if (!seconds) notFound()
  return (
    <TooManyRequests
      path={withoutBase(asked.get(WAIT_FOR_HEADER) ?? '/')}
      seconds={seconds}
    />
  )
}
