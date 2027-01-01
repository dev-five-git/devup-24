'use client'

import { use } from 'react'

import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'

import { DISCONNECTED, LiveContext } from './live-context'

/**
 * 띠 (Figma 11:6292): SCR-03-7 화면과 서버 연결이 끊겼을 때. Mobile 360 (03-7-M 20:12743):
 * [지금 다시 연결] sits under the text across the banner, 44px tall.
 */
export function ConnectionBanner() {
  const live = use(LiveContext)
  if (!live || live.online) return null
  const { connecting, lastUpdate, reconnect } = live
  return (
    <Banner
      action={
        <Button
          aria-busy={connecting}
          disabled={connecting}
          icon="arrow-clockwise"
          onClick={reconnect}
          size="sm"
          touch
          variant="secondary"
        >
          {connecting ? '연결하는 중…' : '지금 다시 연결'}
        </Button>
      }
      icon="wifi-slash"
      title={DISCONNECTED}
      tone="neutral"
    >
      {`마지막 갱신 ${lastUpdate} · 30초마다 저절로 다시 연결합니다.`}
    </Banner>
  )
}
