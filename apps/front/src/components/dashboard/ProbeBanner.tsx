import { Banner } from '@/components/common/Banner'
import { eventTime } from '@/lib/timezone'

import { ProbeDetails } from './ProbeDetails'

export interface ProbeWarning {
  since: string
  failed: number
  total: number
  monitors: { id: number; name: string; failedAt: string; reason: string }[]
}

export interface ProbeBannerProps {
  warning: ProbeWarning
  timezone: string
  now: Date
}

/** 감시 서버의 인터넷 연결을 확인해 주세요 (SCR-03-8, Figma 11:7094). */
export function ProbeBanner({ warning, timezone, now }: ProbeBannerProps) {
  const rows = warning.monitors.map((m) => ({
    ...m,
    failedAt: eventTime(m.failedAt, timezone, now),
  }))
  return (
    <Banner
      action={<ProbeDetails rows={rows} />}
      icon="warning-circle-fill"
      title="감시 서버의 인터넷 연결을 확인해 주세요"
      tone="danger"
    >
      {`${eventTime(warning.since, timezone, now)}부터 외부 대상 ${warning.total}개 중 ${warning.failed}개가 함께 실패했습니다. 대상마다 장애 알림을 보내지 않고 이 경고만 보냈습니다.`}
    </Banner>
  )
}
