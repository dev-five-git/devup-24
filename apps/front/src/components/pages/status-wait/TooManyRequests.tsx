'use client'

import { VStack } from '@devup-ui/react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/common/Button'
import { PublicMessage } from '@/components/public-status/PublicMessage'
import { PublicMessageText } from '@/components/public-status/PublicMessageText'
import { TOO_MANY_TITLE } from '@/lib/rate-limit'

const WHY = '요청이 많아 잠시 멈췄습니다.'

/**
 * 요청이 너무 많음 (09-6-3 39:40009, 09-6-4 39:40041, NFR-004): the seconds count down and the
 * same address opens again at 0. Nothing is announced as they change (no live region), so a
 * screen reader reads them once.
 *
 * The server sends this version, and the one for a browser without scripts inside <noscript>:
 * the number stands still there, so it has a link instead. With scripts nothing moves as the
 * page starts (검수 13:10).
 */
export function TooManyRequests({
  seconds,
  path,
}: {
  seconds: number
  path: string
}) {
  const [left, setLeft] = useState(seconds)

  // An effect, not a handler: nobody presses anything here. By the clock, because a browser
  // slows the timers of a tab in the background.
  useEffect(() => {
    const opensAt = Date.now() + seconds * 1000
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((opensAt - Date.now()) / 1000))
      setLeft(next)
      if (next > 0) return
      clearInterval(timer)
      window.location.reload()
    }, 1000)
    return () => clearInterval(timer)
  }, [seconds])

  return (
    <PublicMessage icon="hourglass-medium" title={TOO_MANY_TITLE}>
      <PublicMessageText id="reopens">
        {`${WHY}\n${left}초 뒤에 저절로 다시 열립니다.`}
      </PublicMessageText>
      <noscript>
        <style>{'#reopens{display:none}'}</style>
        <VStack alignItems="center" gap="16px">
          <PublicMessageText>
            {`${WHY}\n${seconds}초 뒤에 다시 열 수 있습니다.`}
          </PublicMessageText>
          <Button href={path} tall variant="secondary">
            다시 열기
          </Button>
        </VStack>
      </noscript>
    </PublicMessage>
  )
}
