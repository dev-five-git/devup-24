'use client'

import { Text, VStack } from '@devup-ui/react'
import { useEffect, useRef, useState } from 'react'

import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { clock } from '@/components/monitor/format'
import {
  changeText,
  groupServices,
  type PublicPage,
  publicPath,
} from '@/lib/public-status'
import { gmtLabel, offsetMinutes } from '@/lib/timezone'

import { NoticeCard } from './NoticeCard'
import { OverallBanner } from './OverallBanner'
import { PastNotices } from './PastNotices'
import { PublicFooter } from './PublicFooter'
import { PublicHeader } from './PublicHeader'
import { ServiceGroup } from './ServiceGroup'
import { SkipLink } from './SkipLink'
import { StaleBanner } from './StaleBanner'

/** How often the page asks again (09-6: "1분마다 다시 시도합니다"). */
export const REFRESH_MS = 60_000

/**
 * SCR-09 공개 상태 페이지 (4:2825, 09-M 4:3571, 명세 11:22858). It refreshes every minute
 * without moving focus or the reading place; a changed service is said once in a toast
 * (09-4), and a failed refresh keeps the last answer under a line saying so (09-6).
 */
export function PublicStatus({
  initial,
  slug,
}: {
  initial: PublicPage
  slug: string
}) {
  const [page, setPage] = useState(initial)
  const [stale, setStale] = useState(false)
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null)
  const current = useRef(initial)

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          publicPath(slug, current.current.offsetMinutes),
          {
            cache: 'no-store',
          },
        )
        if (!res.ok) throw new Error(String(res.status))
        const next = (await res.json()) as PublicPage
        const text = changeText(current.current.monitors, next.monitors)
        current.current = next
        setPage(next)
        setStale(false)
        if (text) setToast({ key: Date.now(), text })
      } catch {
        setStale(true)
      }
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [slug])

  const tz = page.timezone
  const updatedAt = new Date(page.updatedAt)
  const updated = `마지막 갱신 ${clock(page.updatedAt, tz)} (${gmtLabel(offsetMinutes(tz, updatedAt))})`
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
        {stale && <StaleBanner updated={updated} />}
        <OverallBanner state={page.overall} updated={updated} />
        {page.activeNotices.length > 0 && (
          <VStack aria-labelledby="active-notices" as="section" gap="12px">
            <Text
              as="h2"
              color="$title"
              id="active-notices"
              m="0"
              typography="devup24Heading16SemiBold"
            >
              진행 중인 장애
            </Text>
            {page.activeNotices.map((n) => (
              <NoticeCard key={n.id} notice={n} now={updatedAt} timeZone={tz} />
            ))}
          </VStack>
        )}
        {page.monitors.length > 0 && (
          <VStack gap="16px">
            {groupServices(page.monitors).map((g, i) => (
              <ServiceGroup
                key={`${g.name ?? ''}-${i}`}
                name={g.name}
                services={g.services}
                timeZone={tz}
              />
            ))}
          </VStack>
        )}
        {page.pastNotices.length > 0 && (
          <PastNotices
            notices={page.pastNotices}
            now={updatedAt}
            timeZone={tz}
          />
        )}
      </VStack>
      <PublicFooter footer={page.footer} />
      <ToastRegion>
        {toast && <Toast key={toast.key} text={toast.text} tone="success" />}
      </ToastRegion>
    </VStack>
  )
}
