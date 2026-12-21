import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { eventTime } from '@/lib/timezone'

export interface DeliveryWarning {
  count: number
  channelName: string
  otherChannels: number
  alertAt: string
}

export interface DeliveryBannerProps {
  warning: DeliveryWarning
  timezone: string
  now: Date
}

/**
 * 알림 N건을 보내지 못했습니다 (SCR-03-8, Figma 11:7081): alerts that failed three times.
 * It clears itself once the channel delivers again, so it has no ✕ (명세 11:11591).
 */
export function DeliveryBanner({
  warning,
  timezone,
  now,
}: DeliveryBannerProps) {
  const others =
    warning.otherChannels > 0 ? ` 외 ${warning.otherChannels}곳` : ''
  return (
    <Banner
      action={
        <Button href="/channels" size="sm" touch variant="secondary">
          알림 채널 확인
        </Button>
      }
      icon="warning-fill"
      title={`알림 ${warning.count}건을 보내지 못했습니다`}
      tone="warning"
    >
      {`${warning.channelName}${others} · ${eventTime(warning.alertAt, timezone, now)} · 1분 뒤, 5분 뒤 다시 보냈지만 모두 실패했습니다.`}
    </Banner>
  )
}
