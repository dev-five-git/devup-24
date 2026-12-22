'use client'

import { useEffect, useRef, useState } from 'react'

import { Toast } from '@/components/common/Toast'
import { ToastRegion } from '@/components/common/ToastRegion'
import { PublicStatusView } from '@/components/public-status/PublicStatusView'
import { withBase } from '@/lib/base-path'
import { changeText, type PublicPage, publicPath } from '@/lib/public-status'

/** How often the page asks again (09-6: "1분마다 다시 시도합니다"). */
export const REFRESH_MS = 60_000

/**
 * What changes on a 공개 상태 페이지 while it is open (명세 11:22858). It refreshes every minute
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
          withBase(publicPath(slug, current.current.offsetMinutes)),
          {
            cache: 'no-store',
          },
        )
        // Its password was changed, or it was made 비공개, while the page was open: the server asks.
        if (res.status === 401) return window.location.reload()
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

  return (
    <>
      <PublicStatusView page={page} stale={stale} />
      <ToastRegion>
        {toast && <Toast key={toast.key} text={toast.text} tone="success" />}
      </ToastRegion>
    </>
  )
}
